package com.tutorbridge.privacy.web;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.WritePrecondition;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.privacy.internal.PrivacyHoldsService;
import com.tutorbridge.privacy.internal.PrivacyRequestsService;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class PrivacyRequestsController {
    private final PrivacyRequestsService requests;
    private final PrivacyHoldsService holds;
    private final com.tutorbridge.privacy.internal.PrivacyRetryService retries;
    private final com.tutorbridge.privacy.internal.PrivacyCreationService creation;
    PrivacyRequestsController(PrivacyRequestsService requests, PrivacyHoldsService holds,
            com.tutorbridge.privacy.internal.PrivacyCreationService creation,
            com.tutorbridge.privacy.internal.PrivacyRetryService retries) {
        this.requests=requests; this.holds=holds; this.creation=creation; this.retries=retries;
    }
    @PostMapping("/api/v1/admin/privacy/{requestId}/retry")
    ResponseEntity<?> retry(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId,
            IdempotencyKey key, WritePrecondition.Expected expected,
            @RequestBody com.tutorbridge.privacy.internal.PrivacyRetryService.Input input) {
        var result=retries.retry(actor,requestId,key,expected,input);
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
    @PostMapping("/api/v1/privacy/requests")
    ResponseEntity<?> create(@AuthenticationPrincipal Actor actor, IdempotencyKey key,
            @RequestBody com.tutorbridge.privacy.internal.PrivacyCreationService.Input input) {
        var result=creation.create(actor,key,input);
        return ResponseEntity.status(202).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
    @PostMapping("/api/v1/admin/privacy/{requestId}/hold")
    ResponseEntity<?> hold(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId,
            IdempotencyKey key, WritePrecondition.Expected expected, @RequestBody PrivacyHoldsService.Input input) {
        var result=holds.hold(actor,requestId,key,expected,input);
        return ResponseEntity.status(201).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value().hold());
    }
    @PostMapping("/api/v1/admin/privacy/{requestId}/holds/{holdId}/release")
    ResponseEntity<?> release(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId,
            @PathVariable UUID holdId, IdempotencyKey key, WritePrecondition.Expected expected,
            @RequestBody PrivacyHoldsService.ReleaseInput input) {
        var result=holds.release(actor,requestId,holdId,key,expected,input);
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value().hold());
    }
    @GetMapping("/api/v1/privacy/requests")
    Object list(@AuthenticationPrincipal Actor actor, @RequestParam(required=false) String state,
            @RequestParam(required=false) String scope, @RequestParam(required=false) String cursor,
            @RequestParam(required=false) Integer limit) {
        return requests.list(actor,state,scope,cursor,limit);
    }
    @GetMapping("/api/v1/privacy/requests/{requestId}")
    ResponseEntity<?> get(@AuthenticationPrincipal Actor actor, @PathVariable UUID requestId) {
        var result=requests.get(actor,requestId);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result);
    }
}
