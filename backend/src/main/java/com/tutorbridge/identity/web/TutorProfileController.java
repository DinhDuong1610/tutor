package com.tutorbridge.identity.web;

import com.tutorbridge.identity.internal.TutorProfiles;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.WritePrecondition;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

/** getOwnTutorProfile, saveTutorProfile (UC03, TB-12a). The service checks the owner and the fields. */
@RestController
class TutorProfileController {

    private final TutorProfiles profiles;

    TutorProfileController(TutorProfiles profiles) {
        this.profiles = profiles;
    }

    @GetMapping("/api/v1/me/tutor-profile")
    ResponseEntity<TutorProfiles.Profile> get(@AuthenticationPrincipal Actor actor) {
        return withEtag(profiles.get(actor));
    }

    @PutMapping("/api/v1/me/tutor-profile")
    ResponseEntity<TutorProfiles.Profile> save(@AuthenticationPrincipal Actor actor, IdempotencyKey key,
            WritePrecondition precondition, @Valid @RequestBody TutorProfiles.Input input) {
        return withEtag(profiles.save(actor, key, precondition, input));
    }

    private static ResponseEntity<TutorProfiles.Profile> withEtag(TutorProfiles.Profile profile) {
        return ResponseEntity.ok().header(HttpHeaders.ETAG, Etag.of(profile.revision())).body(profile);
    }
}
