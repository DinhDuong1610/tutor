package com.tutorbridge.learning.web;

import com.tutorbridge.learning.api.LessonLogData.*;
import com.tutorbridge.learning.internal.LessonLogService;
import com.tutorbridge.learning.internal.LessonLogService.Tagged;
import com.tutorbridge.platform.api.*;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class LessonLogController {
    private final LessonLogService service;
    LessonLogController(LessonLogService service) { this.service=service; }

    @GetMapping("/api/v1/sessions/{sessionId}/lesson-log-versions")
    Page<Version> versions(@AuthenticationPrincipal Actor actor, @PathVariable UUID sessionId,
            @RequestParam(required=false) @jakarta.validation.constraints.Size(max=500) String cursor,
            @RequestParam(required=false) Integer limit) {
        return service.versions(actor,sessionId,cursor,limit);
    }
    @GetMapping("/api/v1/sessions/{sessionId}/attendance-decisions")
    Page<AttendanceDecision> decisions(@AuthenticationPrincipal Actor actor, @PathVariable UUID sessionId,
            @RequestParam(required=false) @jakarta.validation.constraints.Size(max=500) String cursor,
            @RequestParam(required=false) Integer limit) {
        return service.decisions(actor,sessionId,cursor,limit);
    }

    @PostMapping("/api/v1/sessions/{sessionId}/lesson-log-versions")
    ResponseEntity<Version> create(@AuthenticationPrincipal Actor actor, @PathVariable UUID sessionId,
            IdempotencyKey key, WritePrecondition expected, @RequestBody Input input) {
        return written(201,service.create(actor,sessionId,key,expected,input));
    }
    @GetMapping("/api/v1/lesson-log-versions/{logVersionId}")
    ResponseEntity<Version> get(@AuthenticationPrincipal Actor actor, @PathVariable UUID logVersionId) {
        return read(service.get(actor,logVersionId));
    }
    @PatchMapping("/api/v1/lesson-log-versions/{logVersionId}")
    ResponseEntity<Version> update(@AuthenticationPrincipal Actor actor, @PathVariable UUID logVersionId,
            IdempotencyKey key, WritePrecondition.Expected expected, @RequestBody Input input) {
        return written(200,service.update(actor,logVersionId,key,expected,input));
    }
    @GetMapping("/api/v1/sessions/{sessionId}/lesson-log")
    ResponseEntity<Version> current(@AuthenticationPrincipal Actor actor, @PathVariable UUID sessionId) {
        return read(service.current(actor,sessionId));
    }
    @PostMapping("/api/v1/sessions/{sessionId}/lesson-log/publication")
    ResponseEntity<Version> publish(@AuthenticationPrincipal Actor actor, @PathVariable UUID sessionId,
            IdempotencyKey key, WritePrecondition.Expected expected, @RequestBody Publish input) {
        return written(200,service.publish(actor,sessionId,key,expected,input));
    }
    @PostMapping("/api/v1/sessions/{sessionId}/attendance-decisions")
    ResponseEntity<AttendanceDecision> respond(@AuthenticationPrincipal Actor actor, @PathVariable UUID sessionId,
            IdempotencyKey key, WritePrecondition.Expected expected, @RequestBody AttendanceInput input) {
        return written(200,service.respond(actor,sessionId,key,expected,input));
    }
    private static <T> ResponseEntity<T> read(Tagged<T> value) {
        return ResponseEntity.ok().eTag(Etag.of(value.revision())).body(value.value());
    }
    private static <T> ResponseEntity<T> written(int status, Receipted<Tagged<T>> result) {
        return ResponseEntity.status(status).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value().value());
    }
}
