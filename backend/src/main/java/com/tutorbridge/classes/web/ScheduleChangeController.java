package com.tutorbridge.classes.web;

import com.tutorbridge.classes.internal.MatchingRunService;
import com.tutorbridge.classes.internal.ScheduleChangeService;
import com.tutorbridge.classes.internal.ScheduleChangeService.ChangeRequest;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Page;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import jakarta.validation.Valid;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.Instant;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ScheduleChangeController {
    record Window(@NotNull Instant start, @NotNull Instant end) {}
    record Input(@NotNull @Pattern(regexp="RESCHEDULE|MAKEUP") String kind, @NotNull UUID originalSessionId,
            @NotNull @Valid Window proposedDuring, @NotBlank @Size(max=500) String reason,
            @NotNull @Min(1) Long originalSessionRevision) {}
    record Decision(@NotNull @AssertTrue Boolean acceptUnchanged) {}
    record Reason(@NotBlank @Size(max=500) String reason) {}
    private final ScheduleChangeService service;

    ScheduleChangeController(ScheduleChangeService service) { this.service = service; }

    @PostMapping("/api/v1/classes/{classId}/schedule-change-requests")
    ResponseEntity<ChangeRequest> propose(@AuthenticationPrincipal Actor actor, @PathVariable UUID classId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Input input) {
        return written(201, service.propose(actor, classId, key, expected, new ScheduleChangeService.Input(
                input.kind(), input.originalSessionId(), new MatchingRunService.Window(input.proposedDuring().start(),
                input.proposedDuring().end()), input.reason(), input.originalSessionRevision())));
    }

    @GetMapping("/api/v1/classes/{classId}/schedule-change-requests")
    Page<ChangeRequest> list(@AuthenticationPrincipal Actor actor, @PathVariable UUID classId,
            @RequestParam(required=false) @Size(max=500) String cursor, @RequestParam(required=false) Integer limit) {
        return service.list(actor, classId, cursor, limit);
    }

    @GetMapping("/api/v1/schedule-change-requests/{requestId}")
    ResponseEntity<ChangeRequest> get(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId) {
        ChangeRequest result = service.get(actor, requestId);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result);
    }

    @PostMapping("/api/v1/schedule-change-requests/{requestId}/accept")
    ResponseEntity<ChangeRequest> accept(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Decision input) {
        return written(200, service.respond(actor, requestId, ScheduleChangeService.Response.ACCEPT, key, expected, ""));
    }

    @PostMapping("/api/v1/schedule-change-requests/{requestId}/reject")
    ResponseEntity<ChangeRequest> reject(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Reason input) {
        return written(200, service.respond(actor, requestId, ScheduleChangeService.Response.REJECT, key, expected, input.reason()));
    }

    @PostMapping("/api/v1/schedule-change-requests/{requestId}/cancel")
    ResponseEntity<ChangeRequest> cancel(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Reason input) {
        return written(200, service.respond(actor, requestId, ScheduleChangeService.Response.CANCEL, key, expected, input.reason()));
    }

    private static ResponseEntity<ChangeRequest> written(int status, Receipted<ChangeRequest> result) {
        return ResponseEntity.status(status).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER, result.operationId().toString()).body(result.value());
    }
}
