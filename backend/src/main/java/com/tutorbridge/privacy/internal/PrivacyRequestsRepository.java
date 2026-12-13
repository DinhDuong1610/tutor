package com.tutorbridge.privacy.internal;

import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.Page;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/** Reports only persisted progress; evidence and storage paths never enter the public DTO. */
@Repository
public class PrivacyRequestsRepository {
    public record Store(String store, String state, String lastErrorCode) {}
    public record Hold(UUID id, UUID requestId, String minimalScope, String reason, Instant reviewAt, Instant notifiedAt, Instant releasedAt) {}
    public record Request(UUID id, UUID requesterId, String scope, UUID subjectId, String state,
            Instant requestedAt, Instant blockedAt, Instant activeDueAt, Instant backupExpiryAt,
            long revision, List<Store> stores, List<Hold> holds) {}
    record Head(UUID id, UUID requesterId, String scope, UUID subjectId, String state,
            Instant requestedAt, Instant blockedAt, Instant activeDueAt, Instant backupExpiryAt, long revision) {}
    private record Task(UUID requestId, Store progress) {}
    private final JdbcClient jdbc;
    PrivacyRequestsRepository(JdbcClient jdbc) { this.jdbc=jdbc; }

    Optional<Head> find(UUID id) {
        return jdbc.sql("select * from privacy_requests where id=?").param(id)
                .query(PrivacyRequestsRepository::head).optional();
    }

    Optional<Head> lock(UUID id) {
        return jdbc.sql("select * from privacy_requests where id=? for update").param(id)
                .query(PrivacyRequestsRepository::head).optional();
    }

    Optional<Hold> hold(UUID id) {
        return jdbc.sql("select * from privacy_minimal_holds where id=?").param(id).query((rs,n) ->
                new Hold(id,rs.getObject("request_id",UUID.class),rs.getString("minimal_scope"),rs.getString("reason"),
                        rs.getTimestamp("review_at").toInstant(),rs.getTimestamp("notified_at").toInstant(),rs.getTimestamp("released_at")==null ? null : rs.getTimestamp("released_at").toInstant())).optional();
    }

    boolean hasClasses(UUID id) {
        return jdbc.sql("select exists(select 1 from privacy_request_classes where request_id=?)")
                .param(id).query(Boolean.class).single();
    }
    boolean contentPurged(UUID id) {
        return jdbc.sql("select exists(select 1 from privacy_store_tasks where request_id=? and store='DB_CONTENT' and state='SUCCEEDED')")
                .param(id).query(Boolean.class).single();
    }
    boolean contentHeld(UUID id) {
        return jdbc.sql("select exists(select 1 from privacy_store_tasks where request_id=? and store='DB_CONTENT' and state='HELD_MINIMAL')")
                .param(id).query(Boolean.class).single();
    }
    int totalHolds(UUID id) {
        return jdbc.sql("select count(*) from privacy_minimal_holds where request_id=?")
                .param(id).query(Integer.class).single();
    }
    boolean hasRunningStore(UUID id) {
        return jdbc.sql("select exists(select 1 from privacy_store_tasks where request_id=? and state='RUNNING')")
                .param(id).query(Boolean.class).single();
    }

    void addHold(UUID id, UUID requestId, UUID operator, String scope, String reason, Instant review, Instant now) {
        // A new decision supersedes previous decisions without losing their audit history.
        jdbc.sql("update privacy_minimal_holds set released_at=? where request_id=? and released_at is null")
                .params(now.atOffset(ZoneOffset.UTC),requestId).update();
        jdbc.sql("""
                insert into privacy_minimal_holds(id,request_id,approved_by,minimal_scope,reason,created_at,review_at,notified_at)
                values (?,?,?,?,?,?,?,?)
                """).params(id,requestId,operator,scope,reason,now.atOffset(ZoneOffset.UTC),review.atOffset(ZoneOffset.UTC),
                        now.atOffset(ZoneOffset.UTC)).update();
        jdbc.sql("update privacy_requests set revision=revision+1 where id=?").param(requestId).update();
        // Reconcile retained evidence for a new decision during an unfinished purge.
        jdbc.sql("""
                update privacy_store_tasks set state='PENDING',attempts=0,evidence_ref=null,completed_at=null
                where request_id=? and store='DB_CONTENT' and state='HELD_MINIMAL'
                  and exists(select 1 from privacy_requests r where r.id=request_id and r.state in ('PURGING','PARTIAL_FAILURE'))
                """).param(requestId).update();
    }

    void releaseHold(UUID request, UUID hold, Instant now, String reason) {
        jdbc.sql("update privacy_minimal_holds set released_at=?,release_reason=? where id=? and request_id=?")
                .params(now.atOffset(ZoneOffset.UTC),reason,hold,request).update();
        int reset=jdbc.sql("""
                update privacy_store_tasks set state='PENDING',attempts=0,evidence_ref=null,completed_at=null,
                  lease_until=null,retry_at=null,last_error_code=null
                where request_id=? and store='DB_CONTENT' and state='HELD_MINIMAL'
                """).param(request).update();
        jdbc.sql("update privacy_requests r set revision=revision+1"+(reset==0 ? "" : """
                ,state=case when exists(select 1 from privacy_store_tasks t where t.request_id=r.id and t.state='FAILED')
                  then 'PARTIAL_FAILURE' else 'PURGING' end,closed_at=null
                """)+" where id=?").param(request).update();
    }

    Page<Head> list(UUID requester, String state, String scope, String cursor, Integer limit) {
        int size=Page.limit(limit);
        Cursor after=Cursor.decode(cursor);
        var query=jdbc.sql("select * from privacy_requests where true"
                +(requester==null ? "" : " and requester_id=:requester")
                +(state==null ? "" : " and state=:state")
                +(scope==null ? "" : " and scope=:scope")
                +(after==null ? "" : " and (requested_at,id)<(:at,:id)")
                +" order by requested_at desc,id desc limit :limit").param("limit",size+1);
        if (requester!=null) query=query.param("requester",requester);
        if (state!=null) query=query.param("state",state);
        if (scope!=null) query=query.param("scope",scope);
        if (after!=null) query=query.param("at",after.at().atOffset(ZoneOffset.UTC)).param("id",after.id());
        return Page.of(query.query(PrivacyRequestsRepository::head).list(),size,h -> new Cursor(h.requestedAt(),h.id()));
    }

    List<Request> reports(List<Head> heads, boolean operator) {
        if (heads.isEmpty()) return List.of();
        var ids=heads.stream().map(Head::id).toList();
        var tasks=jdbc.sql("select request_id,store,state,last_error_code from privacy_store_tasks "
                +"where request_id in (:ids) order by request_id,store").param("ids",ids)
                .query((rs,n) -> new Task(rs.getObject("request_id",UUID.class),
                        new Store(rs.getString("store"),rs.getString("state"),operator ? rs.getString("last_error_code") : null))).list();
        // The wire contract allows ten holds. Fetch eleven per request to detect overflow explicitly.
        var holds=jdbc.sql("""
                select * from (
                  select h.*,row_number() over (partition by request_id order by created_at desc,id desc) as position
                  from privacy_minimal_holds h where request_id in (:ids) and released_at is null
                ) h where position<=11 order by request_id,position
                """).param("ids",ids).query((rs,n) -> new Hold(rs.getObject("id",UUID.class),
                        rs.getObject("request_id",UUID.class),rs.getString("minimal_scope"),rs.getString("reason"),
                        rs.getTimestamp("review_at").toInstant(),rs.getTimestamp("notified_at").toInstant(),rs.getTimestamp("released_at")==null ? null : rs.getTimestamp("released_at").toInstant())).list();
        return heads.stream().map(h -> {
            var requestHolds=holds.stream().filter(v -> v.requestId().equals(h.id())).toList();
            if (requestHolds.size()>10) throw PrivacyRequestsService.unavailable();
            return new Request(h.id(),h.requesterId(),h.scope(),h.subjectId(),h.state(),h.requestedAt(),h.blockedAt(),
                    h.activeDueAt(),h.backupExpiryAt(),h.revision(),
                    tasks.stream().filter(t -> t.requestId().equals(h.id())).map(Task::progress).toList(),requestHolds);
        }).toList();
    }

    private static Head head(ResultSet rs, int row) throws SQLException {
        var backup=rs.getTimestamp("backup_expires_at");
        return new Head(rs.getObject("id",UUID.class),rs.getObject("requester_id",UUID.class),rs.getString("scope"),
                rs.getObject("subject_id",UUID.class),rs.getString("state"),rs.getTimestamp("requested_at").toInstant(),
                rs.getTimestamp("blocked_at").toInstant(),rs.getTimestamp("active_due_at").toInstant(),
                backup==null ? null : backup.toInstant(),rs.getLong("revision"));
    }
}
