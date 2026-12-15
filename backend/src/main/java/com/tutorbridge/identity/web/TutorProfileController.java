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
    private final tools.jackson.databind.ObjectMapper mapper;
    private final jakarta.validation.Validator validator;

    TutorProfileController(TutorProfiles profiles, tools.jackson.databind.ObjectMapper mapper, jakarta.validation.Validator validator) {
        this.profiles = profiles;
        this.mapper=mapper; this.validator=validator;
    }

    @GetMapping("/api/v1/me/tutor-profile")
    ResponseEntity<TutorProfiles.Profile> get(@AuthenticationPrincipal Actor actor) {
        return withEtag(profiles.get(actor));
    }

    @PutMapping("/api/v1/me/tutor-profile")
    ResponseEntity<TutorProfiles.Profile> save(@AuthenticationPrincipal Actor actor, IdempotencyKey key,
            WritePrecondition precondition, @RequestBody tools.jackson.databind.JsonNode body) {
        TutorProfiles.Input input;
        try { input=mapper.treeToValue(body,TutorProfiles.Input.class); }
        catch (tools.jackson.core.JacksonException ex) { throw invalid(java.util.List.of()); }
        if (input==null) throw invalid(java.util.List.of());
        var errors=validator.validate(input);
        if (!errors.isEmpty()) throw invalid(errors.stream().map(e -> new com.tutorbridge.platform.api.ApiException.FieldProblem(
                e.getPropertyPath().toString(),e.getMessage())).toList());
        var fields=new java.util.HashSet<String>();
        body.propertyNames().iterator().forEachRemaining(fields::add);
        return withEtag(profiles.save(actor, key, precondition, input.withSuppliedFields(fields)));
    }

    private static com.tutorbridge.platform.api.ApiException invalid(java.util.List<com.tutorbridge.platform.api.ApiException.FieldProblem> fields) {
        return new com.tutorbridge.platform.api.ApiException(org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT,
                "VALIDATION_FAILED","Dữ liệu chưa hợp lệ.",fields);
    }

    private static ResponseEntity<TutorProfiles.Profile> withEtag(TutorProfiles.Profile profile) {
        return ResponseEntity.ok().header(HttpHeaders.ETAG, Etag.of(profile.revision())).body(profile);
    }
}
