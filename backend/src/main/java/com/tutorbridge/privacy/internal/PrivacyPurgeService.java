package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.IdentityPurgeErasure;
import com.tutorbridge.materials.source.api.SourcePurgeErasure;
import com.tutorbridge.materials.planning.api.PlanningErasure;
import com.tutorbridge.learning.api.LearningErasure;
import com.tutorbridge.platform.api.*;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** One leased store per request; failed stores retry three times without reversing any tombstone. */
@Service
public class PrivacyPurgeService {
    record Work(UUID request,String scope,UUID subject,String store,int attempt,boolean held) {}
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final SourcePurgeErasure sources;
    private final IdentityPurgeErasure identity;
    private final PlanningErasure planning;
    private final com.tutorbridge.materials.worker.api.WorkerErasure worker;
    private final com.tutorbridge.classes.api.ClassesErasure classes;
    private final LearningErasure learning;
    private final PrivacyCreationService creation;
    private final Notifications notifications;
    private final Clock clock;
    private final ErasureRestoreGate gate;
    private final AuditEvents audit;
    private final boolean holdLapsePurge;
    private final com.tutorbridge.identity.api.AdminCapabilities capabilities;
    public PrivacyPurgeService(JdbcClient jdbc,TransactionTemplate tx,SourcePurgeErasure sources,
            IdentityPurgeErasure identity,PlanningErasure planning,LearningErasure learning,
            PrivacyCreationService creation,Notifications notifications,Clock clock,ErasureRestoreGate gate,
            com.tutorbridge.materials.worker.api.WorkerErasure worker,com.tutorbridge.classes.api.ClassesErasure classes,AuditEvents audit,
            @org.springframework.beans.factory.annotation.Value("${tutorbridge.privacy.hold-lapse-purge:true}") boolean holdLapsePurge,
            com.tutorbridge.identity.api.AdminCapabilities capabilities) {
        this.jdbc=jdbc; this.tx=tx; this.sources=sources; this.identity=identity; this.planning=planning;
        this.learning=learning; this.creation=creation; this.notifications=notifications; this.clock=clock; this.gate=gate; this.worker=worker; this.classes=classes; this.audit=audit;
        this.holdLapsePurge=holdLapsePurge; this.capabilities=capabilities;
    }
    public int sweep() {
        if (!gate.ready()) return 0;
        String previous=TraceContext.current();
        if (previous==null) org.slf4j.MDC.put(TraceContext.MDC_KEY,UUID.randomUUID().toString());
        try {
            creation.resume();
            tx.executeWithoutResult(s -> expireLeasesAndHolds());
            int done=0;
            for (int n=0;n<20;n++) {
                Work work=tx.execute(s -> claim());
                if (work==null) break;
                try {
                    String evidence=purge(work);
                    tx.executeWithoutResult(s -> complete(work,evidence,null));
                    done++;
                } catch (Exception e) {
                    tx.executeWithoutResult(s -> complete(work,null,"STORE_PURGE_FAILED"));
                }
            }
            tx.executeWithoutResult(s -> closeReady());
            return done;
        } finally { if (previous==null) org.slf4j.MDC.remove(TraceContext.MDC_KEY); }
    }
    private Work claim() {
        Instant now=clock.instant();
        var id=jdbc.sql("""
                select r.id from privacy_requests r where r.state in ('BLOCKED_PENDING_PURGE','PURGING','PARTIAL_FAILURE')
                and r.scope in ('ACCOUNT','MATERIAL_VERSION')
                and exists(select 1 from privacy_creation_intents i where i.id=r.id and i.completed_at is not null)
                and not exists(select 1 from privacy_store_tasks t where t.request_id=r.id and t.state='RUNNING' and t.lease_until>:now)
                and exists(select 1 from privacy_store_tasks t where t.request_id=r.id and
                  (t.state='PENDING' or t.state in ('FAILED','RUNNING') and t.attempts<3
                    and coalesce(t.retry_at,t.lease_until,:now)<=:now)
                  and (t.store not in ('SEGMENTS','RETRIEVAL_INDEX') or exists(select 1 from privacy_store_tasks d
                    where d.request_id=r.id and d.store='DERIVATIVES' and d.state='SUCCEEDED'))
                  and (t.store<>'RETRIEVAL_INDEX' or exists(select 1 from privacy_store_tasks d
                    where d.request_id=r.id and d.store='SEGMENTS' and d.state='SUCCEEDED')))
                order by r.requested_at,r.id limit 1 for update of r skip locked
                """).param("now",Timestamp.from(now)).query(UUID.class).optional();
        if (id.isEmpty()) return null;
        var row=jdbc.sql("""
                select r.scope,r.subject_id,t.store,t.attempts from privacy_store_tasks t join privacy_requests r on r.id=t.request_id
                where r.id=:id and (t.state='PENDING' or t.state in ('FAILED','RUNNING') and t.attempts<3
                  and coalesce(t.retry_at,t.lease_until,:now)<=:now)
                and (t.store not in ('SEGMENTS','RETRIEVAL_INDEX') or exists(select 1 from privacy_store_tasks d
                  where d.request_id=r.id and d.store='DERIVATIVES' and d.state='SUCCEEDED'))
                and (t.store<>'RETRIEVAL_INDEX' or exists(select 1 from privacy_store_tasks d
                  where d.request_id=r.id and d.store='SEGMENTS' and d.state='SUCCEEDED'))
                order by case t.store when 'DERIVATIVES' then 0 when 'OBJECTS_AND_VERSIONS' then 1 when 'DB_CONTENT' then 2
                  when 'SEGMENTS' then 3 when 'RETRIEVAL_INDEX' then 4 else 5 end limit 1 for update of t
                """).param("id",id.get()).param("now",Timestamp.from(now)).query((rs,n) ->
                        new Work(id.get(),rs.getString(1),rs.getObject(2,UUID.class),rs.getString(3),rs.getInt(4)+1,
                                retained(id.get()))).single();
        jdbc.sql("update privacy_requests set state='PURGING',revision=revision+1 where id=?").param(row.request()).update();
        jdbc.sql("""
                update privacy_store_tasks set state='RUNNING',attempts=?,lease_until=?,retry_at=null,last_error_code=null
                where request_id=? and store=?
                """).params(row.attempt(),Timestamp.from(now.plusSeconds(120)),row.request(),row.store()).update();
        return row;
    }
    private boolean retained(UUID id) {
        // An expired decision remains a deletion barrier while the operational flag is off.
        return jdbc.sql("""
                select exists(select 1 from privacy_minimal_holds h where h.request_id=:id and h.released_at is null)
                  and exists(select 1 from privacy_request_classes c where c.request_id=:id)
                """).param("id",id).query(Boolean.class).single();
    }
    private void expireLeasesAndHolds() {
        Instant now=clock.instant();
        var ids=jdbc.sql("""
                select r.id from privacy_requests r where
                  exists(select 1 from privacy_store_tasks t where t.request_id=r.id and t.state='RUNNING' and t.lease_until<=:now)
                  or exists(select 1 from privacy_minimal_holds h where h.request_id=r.id and h.released_at is null
                    and ((h.review_reminded_at is null and h.review_at<=:remind) or (:lapse and h.review_at<=:now)))
                order by case when
                  exists(select 1 from privacy_store_tasks t where t.request_id=r.id and t.state='RUNNING' and t.lease_until<=:now)
                  or (:lapse and exists(select 1 from privacy_minimal_holds h where h.request_id=r.id
                    and h.released_at is null and h.review_at<=:now)) then 0 else 1 end,
                  r.requested_at,r.id limit 20 for update of r skip locked
                """).param("now",Timestamp.from(now)).param("remind",Timestamp.from(now.plusSeconds(3L*86400)))
                .param("lapse",holdLapsePurge).query(UUID.class).list();
        for (var id:ids) {
            int count=jdbc.sql("""
                    update privacy_store_tasks set state='FAILED',last_error_code='LEASE_EXPIRED',retry_at=?,lease_until=null
                    where request_id=? and state='RUNNING' and lease_until<=?
                    """).params(Timestamp.from(now),id,Timestamp.from(now)).update();
            if (count>0) {
                jdbc.sql("update privacy_requests set state='PARTIAL_FAILURE',revision=revision+1 where id=?").param(id).update();
                notify(id,"privacy.partial-failure","lease-expired");
                audit.record(null,null,"PRIVACY_LEASE_EXPIRED","PRIVACY_REQUEST",id,"RETRY_REQUIRED");
            }
            if (jdbc.sql("select exists(select 1 from privacy_store_tasks where request_id=? and state='RUNNING')")
                    .param(id).query(Boolean.class).single()) continue;
            var holds=jdbc.sql("""
                    select id,approved_by,review_at,review_reminded_at from privacy_minimal_holds
                    where request_id=? and released_at is null order by id limit 10 for update
                    """).param(id).query((rs,n) -> new Object[]{rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),
                            rs.getTimestamp(3).toInstant(),rs.getTimestamp(4)}).list();
            boolean released=false;
            for (var h:holds) {
                UUID hold=(UUID)h[0], operator=(UUID)h[1]; Instant review=(Instant)h[2];
                if (h[3]==null && !review.isAfter(now.plusSeconds(3L*86400))) {
                    if (capabilities.has(operator,"PRIVACY")) {
                        notifications.deliver(operator,hold,"privacy.hold-review-due","PRIVACY_REQUEST",id,hold.toString());
                    } else {
                        audit.record(null,null,"PRIVACY_HOLD_REVIEW_UNDELIVERABLE","PRIVACY_REQUEST",id,"NO_RECIPIENT");
                    }
                    jdbc.sql("update privacy_minimal_holds set review_reminded_at=? where id=?")
                            .params(Timestamp.from(now),hold).update();
                }
                if (holdLapsePurge && !review.isAfter(now)) {
                    jdbc.sql("update privacy_minimal_holds set released_at=? where id=?").params(Timestamp.from(now),hold).update();
                    audit.record(null,null,"PRIVACY_MINIMAL_HOLD_LAPSED","PRIVACY_REQUEST",id,"EXPIRED");
                    notify(id,"privacy.hold-lapsed",hold.toString());
                    released=true;
                }
            }
            if (released && !retained(id)) {
                // CLOSED may still contain retained records. Resume just that store after expiry.
                int reset=jdbc.sql("""
                        update privacy_store_tasks set state='PENDING',attempts=0,evidence_ref=null,completed_at=null,
                          lease_until=null,retry_at=null,last_error_code=null
                        where request_id=? and store='DB_CONTENT' and state='HELD_MINIMAL'
                        """).param(id).update();
                if (reset>0) jdbc.sql("""
                        update privacy_requests r set state=case when exists(
                          select 1 from privacy_store_tasks t where t.request_id=r.id and t.state='FAILED')
                          then 'PARTIAL_FAILURE' else 'PURGING' end,
                          closed_at=null,revision=revision+1 where id=?
                        """).param(id).update();
            }
        }
    }
    private String purge(Work w) throws java.io.IOException {
        if (w.store().equals("DERIVATIVES")) return planning.purge(w.request());
        UUID after=null; int count=0;
        for (;;) {
            var query=jdbc.sql("""
                    select source_version_id from privacy_request_sources where request_id=:request
                    and (cast(:after as uuid) is null or source_version_id>:after) order by source_version_id limit 200
                    """).param("request",w.request()).param("after",after);
            var page=query.query(UUID.class).list();
            for (var id:page) {
                sources.purge(id,w.store());
                if (w.store().equals("CACHE")) worker.cancelExtraction(id);
                count++;
            }
            if (page.size()<200) break;
            after=page.getLast();
        }
        if (w.scope().equals("ACCOUNT")) {
            identity.purge(w.subject(),w.store());
            if (w.store().equals("DB_CONTENT")) {
                tx.executeWithoutResult(transaction -> {
                    jdbc.sql("select id from privacy_requests where id=? for update").param(w.request()).query(UUID.class).single();
                    if (!jdbc.sql("""
                            select exists(select 1 from privacy_store_tasks where request_id=? and store='DB_CONTENT'
                              and state='RUNNING' and attempts=? and lease_until>statement_timestamp())
                            """).params(w.request(),w.attempt()).query(Boolean.class).single() || retained(w.request())!=w.held())
                        throw new IllegalStateException("Erasure lease or retention decision changed");
                    classes.purgePersonalData(w.request());
                    UUID classAfter=null;
                    for (;;) {
                        var page=jdbc.sql("""
                                select class_id from privacy_request_classes where request_id=:request
                                and (cast(:after as uuid) is null or class_id>:after) order by class_id limit 200
                                """).param("request",w.request()).param("after",classAfter).query(UUID.class).list();
                        if (!w.held()) for (var id:page) learning.purgeClass(id);
                        if (page.size()<200) break;
                        classAfter=page.getLast();
                    }
                    jdbc.sql("""
                            update support_cases set description='[erased]' where reporter_id=:subject
                            and (not :held or class_id is null or not exists(select 1 from privacy_request_classes c
                              where c.request_id=:request and c.class_id=support_cases.class_id))
                            """).param("subject",w.subject()).param("held",w.held()).param("request",w.request()).update();
                    jdbc.sql("""
                            update support_messages set body='[erased]' where author_id=:subject
                            and (not :held or not exists(select 1 from support_cases c join privacy_request_classes pc
                              on pc.class_id=c.class_id where c.id=support_messages.case_id and pc.request_id=:request))
                            """).param("subject",w.subject()).param("held",w.held()).param("request",w.request()).update();
                });
            }
        }
        return "verified:"+w.store()+":sources="+count+(w.held() && w.store().equals("DB_CONTENT") ? ":class-records-retained" : "");
    }
    private void complete(Work w,String evidence,String error) {
        jdbc.sql("select id from privacy_requests where id=? for update").param(w.request()).query(UUID.class).single();
        Instant now=clock.instant();
        String resultState=error==null ? (w.held() && w.store().equals("DB_CONTENT") ? "HELD_MINIMAL" : "SUCCEEDED") : "FAILED";
        int updated=jdbc.sql("""
                update privacy_store_tasks set state=:state,evidence_ref=:proof,last_error_code=:error,
                completed_at=:completed,lease_until=null,retry_at=:retry
                where request_id=:id and store=:store and state='RUNNING' and attempts=:attempt and lease_until>:now
                """).param("state",resultState).param("proof",evidence).param("error",error)
                .param("completed",error==null ? Timestamp.from(now) : null)
                .param("retry",error==null ? null : Timestamp.from(now.plusSeconds(60L*w.attempt())))
                .param("id",w.request()).param("store",w.store()).param("attempt",w.attempt()).param("now",Timestamp.from(now)).update();
        if (updated==0) return; // A stale lease cannot acknowledge a later worker's result.
        audit.record(null,null,"PRIVACY_STORE_PROCESSED","PRIVACY_REQUEST",w.request(),w.store()+":"+resultState);
        if (error!=null) {
            jdbc.sql("update privacy_requests set state='PARTIAL_FAILURE',revision=revision+1 where id=?").param(w.request()).update();
            notify(w.request(),"privacy.partial-failure",Integer.toString(w.attempt())+":"+w.store());
        } else if (jdbc.sql("select count(*) from privacy_store_tasks where request_id=? and state in ('SUCCEEDED','HELD_MINIMAL')")
                .param(w.request()).query(Integer.class).single()==6 && validCompletionHold(w.request(),now)) {
            jdbc.sql("""
                    update privacy_requests set state='ACTIVE_STORES_PURGED',backup_expires_at=?,revision=revision+1 where id=?
                    """).params(Timestamp.from(now.plusSeconds(7L*86400)),w.request()).update();
            jdbc.sql("update deletion_ledger set completed_at=? where id=(select deletion_ledger_id from privacy_requests where id=?)")
                    .params(Timestamp.from(now),w.request()).update();
            notify(w.request(),"privacy.active-stores-purged","active");
        } else if (jdbc.sql("select exists(select 1 from privacy_store_tasks where request_id=? and state='FAILED')")
                .param(w.request()).query(Boolean.class).single()) {
            jdbc.sql("update privacy_requests set state='PARTIAL_FAILURE',revision=revision+1 where id=?").param(w.request()).update();
        }
    }
    private boolean validCompletionHold(UUID id,Instant now) {
        return jdbc.sql("""
                select not exists(select 1 from privacy_store_tasks where request_id=:id and state='HELD_MINIMAL')
                  or exists(select 1 from privacy_minimal_holds where request_id=:id and released_at is null
                    and review_at>:now and review_at>statement_timestamp() and notified_at is not null)
                """).param("id",id).param("now",Timestamp.from(now)).query(Boolean.class).single();
    }
    private void closeReady() {
        Instant now=clock.instant();
        var ids=jdbc.sql("""
                select r.id from privacy_requests r where r.state='ACTIVE_STORES_PURGED' and r.backup_expires_at<=:now
                and r.backup_expires_at<=statement_timestamp()
                and exists(select 1 from privacy_ledger_exports e where e.deletion_ledger_id=r.deletion_ledger_id and e.state='CONFIRMED')
                and (select count(*) from privacy_store_tasks t where t.request_id=r.id)=6
                and not exists(select 1 from privacy_store_tasks t where t.request_id=r.id and
                  (t.state not in ('SUCCEEDED','HELD_MINIMAL') or t.completed_at is null or t.evidence_ref is null or length(trim(t.evidence_ref))=0))
                and (not exists(select 1 from privacy_store_tasks t where t.request_id=r.id and t.state='HELD_MINIMAL')
                  or exists(select 1 from privacy_minimal_holds h where h.request_id=r.id and h.released_at is null
                    and h.review_at>:now and h.notified_at is not null))
                order by r.requested_at,r.id limit 20 for update of r skip locked
                """).param("now",Timestamp.from(now)).query(UUID.class).list();
        for (var id:ids) {
            // The completion guard compares DB time; avoid host/container clock skew at commit.
            jdbc.sql("update privacy_requests set state='CLOSED',closed_at=statement_timestamp(),revision=revision+1 where id=?")
                    .param(id).update();
            notify(id,"privacy.closed","closed");
            audit.record(null,null,"PRIVACY_REQUEST_CLOSED","PRIVACY_REQUEST",id,"CLOSED");
        }
    }
    private void notify(UUID id,String type,String phase) {
        var event=UUID.nameUUIDFromBytes((id+":"+type+":"+phase).getBytes(java.nio.charset.StandardCharsets.UTF_8));
        UUID owner=jdbc.sql("select requester_id from privacy_requests where id=?").param(id).query(UUID.class).single();
        // Notification table no longer has an outbox FK (V6); direct delivery is the K2 workflow.
        notifications.deliver(owner,event,type,"PRIVACY_REQUEST",id,phase);
    }
}
