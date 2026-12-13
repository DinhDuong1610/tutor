package com.tutorbridge.materials.access.web;

import com.tutorbridge.materials.access.internal.MaterialGrants;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class MaterialGrantController {
    private final MaterialGrants grants;
    MaterialGrantController(MaterialGrants grants) { this.grants=grants; }
    record Reason(@NotBlank @Size(max=500) String reason) {}
    @GetMapping("/api/v1/material-versions/{id}/grants")
    ResponseEntity<?> list(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,
            @RequestParam(required=false) @Size(max=500) String cursor,@RequestParam(required=false) Integer limit) {
        var result=grants.list(actor,id,cursor,limit);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result.body());
    }
    @PostMapping("/api/v1/material-versions/{id}/grants")
    ResponseEntity<?> grant(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody MaterialGrants.Input input) {
        var result=grants.grant(actor,id,key,expected.version(),input);
        return ResponseEntity.status(201).eTag(Etag.of(result.revision())).header("X-Operation-Id",result.operationId().toString()).body(result.body());
    }
    @PostMapping("/api/v1/material-versions/{id}/revoke")
    ResponseEntity<?> revoke(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody Reason input) {
        var result=grants.revoke(actor,id,key,expected.version(),input.reason());
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).header("X-Operation-Id",result.operationId().toString()).body(result.body());
    }
    @DeleteMapping("/api/v1/material-versions/{id}/grants/{grantId}")
    ResponseEntity<?> revokeGrant(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,@PathVariable UUID grantId,
            IdempotencyKey key,WritePrecondition.Expected expected,@Valid @RequestBody Reason input) {
        var result=grants.revokeGrant(actor,id,grantId,key,expected.version(),input.reason());
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).header("X-Operation-Id",result.operationId().toString())
                .body(Map.of("operationId",result.operationId(),"state","SUCCEEDED","traceId",TraceContext.current()));
    }
}
