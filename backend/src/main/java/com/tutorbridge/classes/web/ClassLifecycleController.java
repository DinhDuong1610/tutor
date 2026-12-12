package com.tutorbridge.classes.web;

import com.tutorbridge.classes.internal.ClassLifecycleService;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ClassLifecycleController {
    record Reason(@NotBlank @Size(max=500) String reason) {}
    private final ClassLifecycleService service;
    ClassLifecycleController(ClassLifecycleService service) { this.service=service; }
    @PostMapping("/api/v1/sessions/{sessionId}/cancel")
    ResponseEntity<ClassLifecycleService.SessionResult> cancel(@AuthenticationPrincipal Actor actor,
            @PathVariable UUID sessionId, IdempotencyKey key, WritePrecondition.Expected expected,
            @Valid @RequestBody Reason input) {
        var result=service.cancel(actor,sessionId,key,expected,input.reason());
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision())).header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
    @PostMapping("/api/v1/classes/{classId}/end")
    ResponseEntity<ClassLifecycleService.EndResult> end(@AuthenticationPrincipal Actor actor,
            @PathVariable UUID classId, IdempotencyKey key, WritePrecondition.Expected expected,
            @Valid @RequestBody Reason input) {
        var result=service.end(actor,classId,key,expected,input.reason());
        return ResponseEntity.ok().eTag(Etag.of(result.value().classRevision())).header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
}
