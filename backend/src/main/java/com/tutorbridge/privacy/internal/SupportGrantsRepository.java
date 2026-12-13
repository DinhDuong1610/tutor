package com.tutorbridge.privacy.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.Page;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SupportGrantsRepository {
    public record Request(UUID id, UUID caseId, UUID materialVersionId, UUID requesterId,
            String purpose, String state, Instant requestedUntil, long revision) {}
    public record Grant(UUID id, UUID requestId, UUID granteeId, UUID approvedBy, String capability,
            Instant expiresAt, Instant revokedAt, long revision) {}
    public record View(Request request, Grant grant) {}
    private record TimedView(View view, Instant requestedAt) {}

    private final JdbcClient jdbc;
    SupportGrantsRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    Optional<Request> request(UUID id, boolean lock) {
        return jdbc.sql("select * from support_grant_requests where id=?" + (lock ? " for update" : ""))
                .param(id).query((rs, n) -> new Request(rs.getObject("id", UUID.class),
                        rs.getObject("case_id", UUID.class), rs.getObject("material_version_id", UUID.class),
                        rs.getObject("requester_id", UUID.class), rs.getString("purpose"), rs.getString("state"),
                        rs.getTimestamp("requested_until").toInstant(), rs.getLong("revision"))).optional();
    }

    Optional<Grant> grant(UUID id, boolean lock) {
        return jdbc.sql("select * from support_access_grants where id=?" + (lock ? " for update" : ""))
                .param(id).query(SupportGrantsRepository::grantRow).optional();
    }

    void insert(UUID id, UUID caseId, UUID requester, UUID version, UUID owner, String purpose, Instant now, Instant until) {
        jdbc.sql("""
                insert into support_grant_requests(id,case_id,requester_id,material_version_id,owner_account_id,
                  purpose,requested_at,requested_until,state) values (?,?,?,?,?,?,?,?,'PENDING')
                """).params(id,caseId,requester,version,owner,purpose,now.atOffset(ZoneOffset.UTC),until.atOffset(ZoneOffset.UTC)).update();
    }

    Page<View> listCase(UUID caseId, UUID ownerId, String cursor, Integer limit) {
        return list(caseId,ownerId,false,cursor,limit);
    }

    Page<View> pending(UUID ownerId, String cursor, Integer limit) {
        return list(null,ownerId,true,cursor,limit);
    }

    private Page<View> list(UUID caseId, UUID ownerId, boolean pending, String cursor, Integer limit) {
        int size = Page.limit(limit);
        Cursor after = Cursor.decode(cursor);
        var query = jdbc.sql("""
                select r.*,g.id as grant_id,g.grantee_id,g.approved_by,g.capability,g.expires_at,g.revoked_at,
                  g.revision as grant_revision
                from support_grant_requests r left join support_access_grants g on g.request_id=r.id
                where true
                """ + (caseId == null ? "" : " and r.case_id=:caseId")
                + (ownerId == null ? "" : " and r.owner_account_id=:ownerId")
                + (pending ? " and r.state='PENDING'" : "") + (after == null ? "" : " and (r.requested_at,r.id)<(:at,:id)")
                + " order by r.requested_at desc,r.id desc limit :limit")
                .param("limit", size + 1);
        if (caseId != null) query = query.param("caseId", caseId);
        if (ownerId != null) query = query.param("ownerId", ownerId);
        if (after != null) query = query.param("at", after.at().atOffset(ZoneOffset.UTC)).param("id", after.id());
        var page = Page.of(query.query((rs, n) -> {
            var request = new Request(rs.getObject("id", UUID.class), rs.getObject("case_id", UUID.class),
                    rs.getObject("material_version_id", UUID.class), rs.getObject("requester_id", UUID.class),
                    rs.getString("purpose"), rs.getString("state"), rs.getTimestamp("requested_until").toInstant(), rs.getLong("revision"));
            UUID grantId = rs.getObject("grant_id", UUID.class);
            var revoked = rs.getTimestamp("revoked_at");
            Grant grant = grantId == null ? null : new Grant(grantId, request.id(), rs.getObject("grantee_id", UUID.class),
                    rs.getObject("approved_by", UUID.class), rs.getString("capability"), rs.getTimestamp("expires_at").toInstant(),
                    revoked == null ? null : revoked.toInstant(), rs.getLong("grant_revision"));
            return new TimedView(new View(request, grant), rs.getTimestamp("requested_at").toInstant());
        }).list(), size, row -> new Cursor(row.requestedAt(), row.view().request().id()));
        return new Page<>(page.items().stream().map(TimedView::view).toList(), page.nextCursor());
    }

    boolean hasStarted(UUID id, Instant now) {
        return jdbc.sql("select granted_at<=? from support_access_grants where id=?")
                .params(OffsetDateTime.ofInstant(now, ZoneOffset.UTC), id).query(Boolean.class).single();
    }

    void cancel(UUID id, String reason) {
        jdbc.sql("update support_grant_requests set state='CANCELLED',decision_reason=?,revision=revision+1 where id=?")
                .params(reason, id).update();
    }

    void decide(UUID id, String state, String reason) {
        jdbc.sql("update support_grant_requests set state=?,decision_reason=?,revision=revision+1 where id=?")
                .params(state,reason,id).update();
    }

    Optional<Grant> grantForRequest(UUID id) {
        return jdbc.sql("select * from support_access_grants where request_id=?").param(id)
                .query(SupportGrantsRepository::grantRow).optional();
    }

    void approve(UUID id, Request request, UUID owner, Instant now, Instant expiresAt) {
        jdbc.sql("""
                insert into support_access_grants(id,request_id,grantee_id,approved_by,capability,granted_at,expires_at)
                values (?,?,?,?,'VIEW_ORIGINAL',?,?)
                """).params(id,request.id(),request.requesterId(),owner,now.atOffset(ZoneOffset.UTC),expiresAt.atOffset(ZoneOffset.UTC)).update();
    }

    void revoke(UUID id, Instant now, String reason) {
        jdbc.sql("update support_access_grants set revoked_at=?,revocation_reason=?,revision=revision+1 where id=?")
                .params(OffsetDateTime.ofInstant(now, ZoneOffset.UTC), reason, id).update();
    }

    private static Grant grantRow(ResultSet rs, int row) throws SQLException {
        var revoked = rs.getTimestamp("revoked_at");
        return new Grant(rs.getObject("id", UUID.class), rs.getObject("request_id", UUID.class),
                rs.getObject("grantee_id", UUID.class), rs.getObject("approved_by", UUID.class),
                rs.getString("capability"), rs.getTimestamp("expires_at").toInstant(),
                revoked == null ? null : revoked.toInstant(), rs.getLong("revision"));
    }
}
