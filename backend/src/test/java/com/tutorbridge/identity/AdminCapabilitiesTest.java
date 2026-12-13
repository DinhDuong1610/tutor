package com.tutorbridge.identity;

import static org.assertj.core.api.Assertions.assertThat;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.identity.api.AdminCapabilities;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** identity.api.AdminCapabilities: live, unrevoked capabilities of active admins only (S5 needs them). */
class AdminCapabilitiesTest extends IntegrationTest {

    @Autowired
    private AdminCapabilities capabilities;

    private UUID admin(String status, String name) {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into accounts(id, role, status, display_name) values (?, 'ADMIN', ?, ?)")
                .params(id, status, name).update();
        return id;
    }

    private void grant(UUID id, String capability, boolean revoked) {
        jdbc.sql("insert into admin_assignments(account_id, capability, granted_by, revoked_at) values (?, ?, ?, "
                + (revoked ? "now()" : "null") + ")").params(id, capability, id).update();
    }

    @Test
    void only_live_capabilities_of_active_admins_count() {
        UUID support = admin("ACTIVE", "Hỗ trợ một");
        grant(support, "SUPPORT", false);
        grant(support, "AUDIT", false);
        grant(support, "PRIVACY", true);
        UUID locked = admin("LOCKED", null);
        grant(locked, "SUPPORT", false);

        assertThat(capabilities.of(support)).containsExactly("AUDIT", "SUPPORT");
        assertThat(capabilities.has(support, "PRIVACY")).isFalse();
        assertThat(capabilities.of(locked)).isEmpty();
        assertThat(capabilities.of(UUID.randomUUID())).isEmpty();
    }

    @Test
    void support_staff_pages_by_id_and_names_the_nameless() {
        UUID a = admin("ACTIVE", null);
        grant(a, "SUPPORT", false);
        UUID b = admin("ACTIVE", "Hỗ trợ hai");
        grant(b, "SUPPORT", false);
        UUID auditOnly = admin("ACTIVE", "Kiểm toán");
        grant(auditOnly, "AUDIT", false);

        var all = capabilities.supportStaff(null, 500);
        assertThat(all).extracting(AdminCapabilities.Staff::accountId).contains(a, b).doesNotContain(auditOnly);
        assertThat(all).filteredOn(s -> s.accountId().equals(a)).extracting(AdminCapabilities.Staff::displayName)
                .containsExactly("Nhân viên hỗ trợ");
        var first = capabilities.supportStaff(null, 1);
        var next = capabilities.supportStaff(first.getFirst().accountId(), 500);
        assertThat(next).noneMatch(s -> s.accountId().equals(first.getFirst().accountId()));
        assertThat(first.size() + next.size()).isEqualTo(all.size());
    }
}
