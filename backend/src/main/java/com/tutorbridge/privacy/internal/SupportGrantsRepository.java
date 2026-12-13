package com.tutorbridge.privacy.internal;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SupportGrantsRepository {
    public record Request(UUID id, UUID caseId, UUID materialVersionId, UUID requesterId,
            String purpose, String state, Instant requestedUntil, long revision) {}
    public record Grant(UUID id, UUID requestId, UUID granteeId, UUID approvedBy, String capability,
            Instant expiresAt, Instant revokedAt, long revision) {}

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

    boolean hasStarted(UUID id, Instant now) {
        return jdbc.sql("select granted_at<=? from support_access_grants where id=?")
                .params(OffsetDateTime.ofInstant(now, ZoneOffset.UTC), id).query(Boolean.class).single();
    }

    void cancel(UUID id, String reason) {
        jdbc.sql("update support_grant_requests set state='CANCELLED',decision_reason=?,revision=revision+1 where id=?")
                .params(reason, id).update();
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
