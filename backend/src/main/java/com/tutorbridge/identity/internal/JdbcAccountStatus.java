package com.tutorbridge.identity.internal;

import com.tutorbridge.identity.api.AccountStatus;
import com.tutorbridge.platform.api.ApiException;
import java.util.Optional;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class JdbcAccountStatus implements AccountStatus {
    private final JdbcClient jdbc;

    JdbcAccountStatus(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<View> view(UUID accountId) {
        return read(accountId, false);
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<View> lock(UUID accountId, long expectedRevision) {
        Optional<View> changed = change(accountId, expectedRevision, "ACTIVE", "LOCKED");
        changed.ifPresent(v -> jdbc.sql("update auth_sessions set revoked_at = now() where account_id = ? and revoked_at is null")
                .param(accountId).update());
        return changed;
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<View> unlock(UUID accountId, long expectedRevision) {
        return change(accountId, expectedRevision, "LOCKED", "ACTIVE");
    }

    private Optional<View> change(UUID accountId, long expectedRevision, String from, String to) {
        Optional<View> current = read(accountId, true);
        if (current.isEmpty()) {
            return current;
        }
        View row = current.get();
        if (row.revision() != expectedRevision) {
            throw new ApiException(HttpStatus.PRECONDITION_FAILED, "VERSION_CONFLICT",
                    "Dữ liệu đã thay đổi. Vui lòng tải lại.");
        }
        if (!from.equals(row.status())) {
            throw new ApiException(HttpStatus.CONFLICT, "ACCOUNT_STATE_CONFLICT",
                    "Trạng thái tài khoản không cho phép thao tác này.");
        }
        jdbc.sql("update accounts set status = ?, revision = revision + 1 where id = ?").params(to, accountId).update();
        return Optional.of(new View(row.accountId(), row.role(), to, row.revision() + 1));
    }

    private Optional<View> read(UUID accountId, boolean lock) {
        return jdbc.sql("select id, role, status, revision from accounts where id = ?" + (lock ? " for update" : ""))
                .param(accountId)
                .query((rs, n) -> new View(rs.getObject("id", UUID.class), rs.getString("role"),
                        rs.getString("status"), rs.getLong("revision")))
                .optional();
    }
}
