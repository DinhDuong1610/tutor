package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.materials.source.api.SourceOwners;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Trusted metadata gate; grants remain checked in SupportGrantsService. No storage I/O. */
@Component
class MaterialSupportSourceAuthorization implements SupportSourceAuthorization {
    private final SourceOwners owners;
    private final Parties parties;
    MaterialSupportSourceAuthorization(SourceOwners owners, Parties parties) {
        this.owners=owners; this.parties=parties;
    }
    @Override public boolean mayRead(UUID versionId, UUID approvedBy, UUID classId) {
        return owners.lock(versionId).filter(source -> source.ownerAccountId().equals(approvedBy)
                && source.classId().equals(classId) && !Set.of("REVOKED","DELETED").contains(source.status())
                && parties.lockActiveTutor(approvedBy)).isPresent();
    }
}
