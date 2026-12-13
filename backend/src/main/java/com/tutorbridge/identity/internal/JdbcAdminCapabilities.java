package com.tutorbridge.identity.internal;

import com.tutorbridge.identity.api.AdminCapabilities;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
class JdbcAdminCapabilities implements AdminCapabilities {
    private final JdbcClient jdbc;

    JdbcAdminCapabilities(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Set<String> of(UUID accountId) {
        return new LinkedHashSet<>(jdbc.sql("""
                select a.capability from admin_assignments a join accounts c on c.id = a.account_id
                where a.account_id = ? and a.revoked_at is null and c.role = 'ADMIN' and c.status = 'ACTIVE'
                order by a.capability
                """).param(accountId).query(String.class).list());
    }

    @Override
    public List<Staff> supportStaff(UUID afterId, int limit) {
        return jdbc.sql("""
                select c.id, coalesce(c.display_name, 'Nhân viên hỗ trợ') as display_name
                from accounts c join admin_assignments a on a.account_id = c.id
                where a.capability = 'SUPPORT' and a.revoked_at is null and c.role = 'ADMIN' and c.status = 'ACTIVE'
                  and (cast(:after as uuid) is null or c.id > cast(:after as uuid))
                order by c.id limit :limit
                """).param("after", afterId).param("limit", limit)
                .query((rs, n) -> new Staff(rs.getObject("id", UUID.class), rs.getString("display_name"))).list();
    }
}
