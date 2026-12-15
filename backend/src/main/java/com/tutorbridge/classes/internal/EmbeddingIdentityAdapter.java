package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.EmbeddingsIdentity;
import com.tutorbridge.classes.api.TutorTeachingModes;
import com.tutorbridge.identity.api.Parties;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** Identity owns eligibility and names; classes owns the sole text/filter/hash builder. */
@Component
class EmbeddingIdentityAdapter implements EmbeddingsIdentity, TutorTeachingModes {
    private final Parties parties;
    EmbeddingIdentityAdapter(Parties parties) { this.parties=parties; }
    @Override public Optional<List<String>> familyNames(UUID studentId) {
        var names=lookup(() -> parties.familyDisplayNames(studentId));
        return names.isEmpty() ? Optional.empty() : Optional.of(names);
    }
    @Override public Optional<Profile> profile(UUID id) { return lookup(() -> parties.embeddingProfile(id)).map(EmbeddingIdentityAdapter::profile); }
    @Override public List<Profile> profiles(UUID afterTutorId,int limit) {
        return lookup(() -> parties.embeddingProfiles(afterTutorId,limit)).stream().map(EmbeddingIdentityAdapter::profile).toList();
    }
    private static <T> T lookup(java.util.function.Supplier<T> read) {
        try { return read.get(); }
        catch (org.springframework.dao.DataAccessException ex) {
            throw new com.tutorbridge.platform.api.ApiException(org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,
                    "EMBEDDING_IDENTITY_UNAVAILABLE","Dịch vụ lọc thông tin cá nhân tạm không dùng được.");
        }
    }
    private static Profile profile(Parties.EmbeddingProfile p) {
        return new Profile(p.profileVersionId(),p.description(),p.displayName()==null?List.of():List.of(p.displayName()),
                p.tutorId(),p.learningGoalsTaught(),p.curricula(),p.teachingStyles());
    }
    @Override public boolean supports(UUID profileVersionId,String mode) { return parties.supportsTeachingMode(profileVersionId,mode); }
}
