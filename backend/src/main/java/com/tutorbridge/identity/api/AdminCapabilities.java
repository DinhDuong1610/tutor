package com.tutorbridge.identity.api;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Live admin capabilities (admin_assignments, not revoked) for other modules: privacy checks SUPPORT,
 * MANAGE_SUPPORT, PRIVACY, AUDIT with it (UC14, UC16), and lists support staff for assignment.
 */
public interface AdminCapabilities {

    /** VERIFY, SUPPORT, PRIVACY, AUDIT, MANAGE_SUPPORT, CONFIGURE_AI held now; empty for non-admins. */
    Set<String> of(UUID accountId);

    default boolean has(UUID accountId, String capability) {
        return of(accountId).contains(capability);
    }

    record Staff(UUID accountId, String displayName) {}

    /**
     * Active admin accounts holding SUPPORT, ordered by account id, after {@code afterId} (null for the
     * first page), at most {@code limit}. A missing display name shows as "Nhân viên hỗ trợ".
     */
    List<Staff> supportStaff(UUID afterId, int limit);
}
