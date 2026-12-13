package com.tutorbridge.privacy.web;

import com.tutorbridge.materials.access.api.SupportOriginals;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.SupportGrantsService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.io.IOException;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.core.io.InputStreamResource;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class SupportGrantsController {
    record RequestInput(@NotNull UUID materialVersionId, @NotBlank @Size(max=500) String purpose,
            @NotNull Instant requestedUntil, @NotBlank String capability) {}
    record ReasonInput(@NotBlank @Size(max = 500) String reason) {}
    record ApprovalInput(@NotNull Instant expiresAt, @NotBlank String capability) {}
    private final SupportGrantsService grants;
    private final ObjectProvider<SupportOriginals> originals;
    SupportGrantsController(SupportGrantsService grants, ObjectProvider<SupportOriginals> originals) {
        this.grants = grants; this.originals = originals;
    }

    @PostMapping("/api/v1/admin/cases/{caseId}/grant-requests")
    ResponseEntity<?> request(@AuthenticationPrincipal Actor actor, @PathVariable UUID caseId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody RequestInput input) {
        var result=grants.request(actor,caseId,key,expected,input.materialVersionId(),input.purpose(),input.requestedUntil(),input.capability());
        return ResponseEntity.status(201).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }

    @GetMapping("/api/v1/support/grant-requests")
    Object pending(@AuthenticationPrincipal Actor actor, @RequestParam(required=false) String cursor,
            @RequestParam(required=false) Integer limit) {
        return grants.pending(actor,cursor,limit);
    }

    @GetMapping("/api/v1/support/grants/{grantId}")
    ResponseEntity<?> get(@AuthenticationPrincipal Actor actor, @PathVariable UUID grantId) {
        var result = grants.get(actor, grantId);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result);
    }

    @GetMapping("/api/v1/support/grant-requests/{grantRequestId}")
    ResponseEntity<?> getRequest(@AuthenticationPrincipal Actor actor, @PathVariable UUID grantRequestId) {
        var result = grants.getRequest(actor, grantRequestId);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result);
    }

    @GetMapping("/api/v1/support/cases/{caseId}/grant-requests")
    Object listCase(@AuthenticationPrincipal Actor actor, @PathVariable UUID caseId,
            @RequestParam(required = false) String cursor, @RequestParam(required = false) Integer limit) {
        return grants.listCase(actor, caseId, cursor, limit);
    }

    @PostMapping("/api/v1/support/grant-requests/{grantRequestId}/approve")
    ResponseEntity<?> approve(@AuthenticationPrincipal Actor actor, @PathVariable UUID grantRequestId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody ApprovalInput input) {
        var result=grants.approve(actor,grantRequestId,key,expected,input.expiresAt(),input.capability());
        return ResponseEntity.status(201).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }

    @PostMapping("/api/v1/support/grant-requests/{grantRequestId}/reject")
    ResponseEntity<?> reject(@AuthenticationPrincipal Actor actor, @PathVariable UUID grantRequestId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody ReasonInput input) {
        var result=grants.reject(actor,grantRequestId,key,expected,input.reason());
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }

    @PostMapping("/api/v1/support/grant-requests/{grantRequestId}/cancel")
    ResponseEntity<?> cancel(@AuthenticationPrincipal Actor actor, @PathVariable UUID grantRequestId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody ReasonInput input) {
        var result = grants.cancel(actor, grantRequestId, key, expected, input.reason());
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER, result.operationId().toString()).body(result.value());
    }

    @DeleteMapping("/api/v1/support/grants/{grantId}")
    ResponseEntity<?> revoke(@AuthenticationPrincipal Actor actor, @PathVariable UUID grantId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody ReasonInput input) {
        var result = grants.revoke(actor, grantId, key, expected, input.reason());
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER, result.operationId().toString())
                .body(Map.of("operationId", result.operationId(), "state", "SUCCEEDED", "traceId", TraceContext.current()));
    }

    @GetMapping("/api/v1/support/grants/{grantId}/original")
    ResponseEntity<InputStreamResource> original(@AuthenticationPrincipal Actor actor, @PathVariable UUID grantId)
            throws IOException {
        var scope = grants.original(actor, grantId, false);
        var storage = originals.getIfAvailable();
        if (storage == null) throw SupportGrantsService.unavailable();
        // Storage I/O is outside the service transaction (INV-18).
        var content = storage.open(scope.materialVersionId()).orElseThrow(SupportGrantsService::unavailable);
        boolean handedOff = false;
        try {
            if (!Set.of("application/pdf", "text/plain").contains(content.mediaType()) || content.sizeBytes() < 0)
                throw SupportGrantsService.unavailable();
            grants.original(actor, grantId, true);
            var response = ResponseEntity.ok().contentType(org.springframework.http.MediaType.parseMediaType(content.mediaType()))
                    .contentLength(content.sizeBytes()).header("Content-Disposition", "inline")
                    .header("X-Content-Type-Options", "nosniff").body(new InputStreamResource(content.bytes()));
            handedOff = true;
            return response;
        } finally {
            if (!handedOff) content.bytes().close();
        }
    }
}
