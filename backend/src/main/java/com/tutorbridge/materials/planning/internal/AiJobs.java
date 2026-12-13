package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.materials.access.api.MaterialAccess;
import com.tutorbridge.platform.api.*;
import jakarta.validation.constraints.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

@Service
public class AiJobs {
    public record Input(@NotNull UUID contextId,UUID basePlanVersionId,@Min(1) Long basePlanRevision) {}
    public record Job(UUID id,UUID classId,String state,Instant createdAt,Instant deadlineAt,UUID resultPlanVersionId,String failureCode) {}
    public record Availability(boolean enabled,String reasonCode,int classDayRemaining,int tutorDayRemaining,String policyVersion) {}
    record Row(Job view,UUID context,UUID tutor,String policy,UUID base,Long revision,long token,Instant lease) {}
    record Policy(String version,boolean enabled,String provider,String model,Long cap,int classLimit,int tutorLimit,
            int globalRunning,int tutorRunning,int queue,int timeout) {}
    final JdbcClient jdbc;
    final PreparationContexts contexts;
    final TransactionOperations tx;
    final CommandReceipts receipts;
    final Outbox outbox;
    final Clock clock;
    final IdGenerator ids;
    final AiAccounting accounting;
    final long maxCost;
    public AiJobs(JdbcClient jdbc,PreparationContexts contexts,TransactionOperations tx,CommandReceipts receipts,
            Outbox outbox,Clock clock,IdGenerator ids,AiAccounting accounting,
            @Value("${tutorbridge.ai.max-attempt-cost-vnd:3000}") long maxCost) {
        if(maxCost<1) throw new IllegalArgumentException("Positive AI attempt cost required");
        this.jdbc=jdbc; this.contexts=contexts; this.tx=tx; this.receipts=receipts; this.outbox=outbox;
        this.clock=clock; this.ids=ids; this.accounting=accounting; this.maxCost=maxCost;
    }
    public Availability availability(Actor actor,UUID classId) {
        return tx.execute(s->{
            var c=contexts.tutor(actor,classId,true); var p=policy(true);
            int cr=Math.max(0,p.classLimit()-used("CLASS_DAY",classId));
            int tr=Math.max(0,p.tutorLimit()-used("TUTOR_DAY",actor.accountId()));
            String reason=!Set.of("WAITING","ACTIVE").contains(c.status())?"CLASS_NOT_ACTIVE":
                    !p.enabled() || p.cap()==null?"AI_DISABLED":cr==0 || tr==0?"AI_QUOTA_EXHAUSTED":
                    !budget(p)?"AI_BUDGET_EXHAUSTED":queued()>=p.queue()?"AI_QUEUE_FULL":null;
            return new Availability(reason==null,reason,cr,tr,p.version());
        });
    }
    public Receipted<Job> create(Actor actor,UUID classId,IdempotencyKey key,Input input) {
        return tx.execute(s->{
            contexts.tutor(actor,classId,true);
            var c=contexts.find(input.contextId(),classId); var session=contexts.session(actor,classId,c.sessionId());
            contexts.check(actor,c,MaterialAccess.Capability.USE_AI); contexts.goal(c);
            contexts.current(c,session);
            var p=policy(true);
            var receipt=receipts.begin(actor.accountId(),"CREATE_AI_JOB",key.value(),Map.of("classId",classId,"input",input));
            if(receipt.replay()) return new Receipted<>(visible(actor,find(receipt.resultId(),false)),receipt.id());
            if((input.basePlanVersionId()==null)!=(input.basePlanRevision()==null)) throw PreparationContexts.invalid();
            checkBase(c,input.basePlanVersionId(),input.basePlanRevision());
            if(c.sources().isEmpty()) throw PreparationContexts.invalid();
            if(!p.enabled() || p.cap()==null) throw PreparationContexts.conflict("AI_DISABLED");
            if(queued()>=p.queue()) throw limit("AI_QUEUE_FULL");
            if(!budget(p)) throw limit("AI_BUDGET_EXHAUSTED");
            count("CLASS_DAY",classId,p.classLimit()); count("TUTOR_DAY",actor.accountId(),p.tutorLimit());
            UUID id=ids.generateId(); Instant now=now();
            jdbc.sql("""
                insert into ai_jobs(id,class_id,context_id,tutor_id,policy_version,state,base_plan_version_id,base_plan_revision,created_at,deadline_at)
                values (?,?,?,?,?,'QUEUED',?,?,?,?)
                """).params(id,classId,c.id(),actor.accountId(),p.version(),input.basePlanVersionId(),input.basePlanRevision(),at(now),at(now.plusSeconds(p.timeout()))).update();
            outbox.publish("AI_JOB",id,"AI_JOB_QUEUED",Map.of("classId",classId),"ai-queued:"+id);
            receipts.succeed(receipt.id(),"AI_JOB",id);
            return new Receipted<>(find(id,false).view(),receipt.id());
        });
    }
    public Job get(Actor actor,UUID id) {
        return tx.execute(s->{var row=find(id,false); contexts.tutor(actor,row.view().classId(),true); return visible(actor,row);});
    }
    public Page<Job> list(Actor actor,UUID classId,UUID contextId,String cursor,Integer limit) {
        return tx.execute(s->{
            contexts.tutor(actor,classId,true); int size=Page.limit(limit); var after=Cursor.decode(cursor);
            var rows=jdbc.sql("""
                select * from ai_jobs where class_id=:class and tutor_id=:actor
                  and (cast(:context as uuid) is null or context_id=cast(:context as uuid))
                  and (cast(:at as timestamptz) is null or (created_at,id)<(cast(:at as timestamptz),cast(:id as uuid)))
                order by created_at desc,id desc limit :limit
                """).param("class",classId).param("actor",actor.accountId()).param("context",contextId)
                .param("at",after==null?null:at(after.at())).param("id",after==null?null:after.id()).param("limit",size+1)
                .query((rs,n)->map(rs)).list();
            var views=rows.stream().map(r->visible(actor,r)).toList();
            return Page.of(views,size,j->new Cursor(j.createdAt(),j.id()));
        });
    }
    public Receipted<Job> cancel(Actor actor,UUID id,IdempotencyKey key,String reason) {
        return tx.execute(s->{
            var seen=find(id,false); contexts.tutor(actor,seen.view().classId(),true);
            if(!seen.tutor().equals(actor.accountId())) throw PreparationContexts.missing();
            policy(true); var row=find(id,true);
            var receipt=receipts.begin(actor.accountId(),"CANCEL_AI_JOB",key.value(),Map.of("id",id,"reason",reason));
            if(!receipt.replay()) {
                if(Set.of("QUEUED","RUNNING").contains(row.view().state())) finish(row,"CANCELLED",null);
                receipts.succeed(receipt.id(),"AI_JOB",id);
            }
            return new Receipted<>(find(id,false).view(),receipt.id());
        });
    }
    Job visible(Actor actor,Row row) {
        if(!row.tutor().equals(actor.accountId())) throw PreparationContexts.missing();
        if(row.view().resultPlanVersionId()!=null) {
            var c=contexts.find(row.context(),row.view().classId());
            var session=contexts.session(actor,c.classId(),c.sessionId());
            contexts.check(actor,c,MaterialAccess.Capability.USE_AI); contexts.goal(c); contexts.current(c,session);
            checkBase(c,row.base(),row.revision());
        }
        return row.view();
    }
    void checkBase(PreparationContexts.Context c,UUID base,Long revision) {
        if(base==null) return;
        boolean valid=jdbc.sql("""
            select exists(select 1 from plan_versions v join lesson_plans p on p.id=v.plan_id
            where v.id=? and v.class_id=? and p.session_id=? and v.revision=? and v.status='DRAFT' and not v.source_affected)
            """).params(base,c.classId(),c.sessionId(),revision).query(Boolean.class).single();
        if(!valid) throw WritePrecondition.stale();
    }
    Policy policy(boolean lock) {
        String version=jdbc.sql("select policy_version from ai_policy_head where singleton"+(lock?" for update":"")).query(String.class).single();
        return jdbc.sql("select * from ai_policies where version=?").param(version).query((rs,n)->new Policy(version,
                rs.getBoolean("enabled"),rs.getString("provider"),rs.getString("model"),rs.getObject("money_cap_vnd",Long.class),
                rs.getInt("class_day_limit"),rs.getInt("tutor_day_limit"),rs.getInt("global_running_limit"),rs.getInt("tutor_running_limit"),
                rs.getInt("queue_limit"),rs.getInt("timeout_seconds"))).single();
    }
    boolean budget(Policy p) {
        if(p.cap()==null) return false;
        long held=jdbc.sql("select reserved_vnd+spent_vnd from budget_ledgers where policy_version=?").param(p.version()).query(Long.class).single();
        long waiting=jdbc.sql("select count(*) from ai_jobs where policy_version=? and state='QUEUED'").param(p.version()).query(Long.class).single();
        return held<=p.cap()-maxCost && waiting<=(p.cap()-held-maxCost)/maxCost;
    }
    int queued() { return jdbc.sql("select count(*) from ai_jobs where state='QUEUED'").query(Integer.class).single(); }
    int used(String scope,UUID id) { return jdbc.sql("select used from quota_counters where scope=? and subject_id=? and local_date=?")
            .params(scope,id,day()).query(Integer.class).optional().orElse(0); }
    private void count(String scope,UUID id,int limit) {
        jdbc.sql("insert into quota_counters(scope,subject_id,local_date,used) values (?,?,?,0) on conflict do nothing").params(scope,id,day()).update();
        if(jdbc.sql("update quota_counters set used=used+1 where scope=? and subject_id=? and local_date=? and used<?")
                .params(scope,id,day(),limit).update()!=1) throw limit("AI_QUOTA_EXHAUSTED");
    }
    Row find(UUID id,boolean lock) { return jdbc.sql("select * from ai_jobs where id=?"+(lock?" for update":"")).param(id)
            .query((rs,n)->map(rs)).optional().orElseThrow(PreparationContexts::missing); }
    private Row map(ResultSet rs) throws SQLException {
        return new Row(new Job(rs.getObject("id",UUID.class),rs.getObject("class_id",UUID.class),rs.getString("state"),
                rs.getTimestamp("created_at").toInstant(),rs.getTimestamp("deadline_at").toInstant(),rs.getObject("result_plan_version_id",UUID.class),rs.getString("failure_code")),
                rs.getObject("context_id",UUID.class),rs.getObject("tutor_id",UUID.class),rs.getString("policy_version"),rs.getObject("base_plan_version_id",UUID.class),
                rs.getObject("base_plan_revision",Long.class),rs.getLong("fencing_token"),rs.getTimestamp("lease_until")==null?null:rs.getTimestamp("lease_until").toInstant());
    }
    void finish(Row row,String state,String code) {
        accounting.settle(row.view().id(),row.token(),null,null,false);
        jdbc.sql("update ai_jobs set state=?,failure_code=?,lease_until=null where id=?").params(state,code,row.view().id()).update();
        outbox.publish("AI_JOB",row.view().id(),"AI_JOB_ENDED",Map.of("state",state),"ai-ended:"+row.view().id());
    }
    Actor actor(Row row) { return new Actor(row.tutor(),Actor.Role.TUTOR,row.view().id()); }
    Instant now() { return clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS); }
    LocalDate day() { return now().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate(); }
    static OffsetDateTime at(Instant time) { return time.atOffset(ZoneOffset.UTC); }
    private static ApiException limit(String code) { return new ApiException(HttpStatus.TOO_MANY_REQUESTS,code,"AI đã hết hạn mức hoặc hàng đợi đang đầy."); }
}
