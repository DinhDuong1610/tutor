package com.tutorbridge.materials.worker.web;

import com.tutorbridge.materials.worker.internal.AiPolicies;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class AiPolicyController {
    private final AiPolicies policies;
    AiPolicyController(AiPolicies policies) { this.policies=policies; }
    @GetMapping("/api/v1/admin/ai-policy")
    ResponseEntity<?> get(@AuthenticationPrincipal Actor actor) { return response(policies.get(actor)); }
    @PutMapping("/api/v1/admin/ai-policy")
    ResponseEntity<?> update(@AuthenticationPrincipal Actor actor,IdempotencyKey key,WritePrecondition.Expected expected,
            @Valid @RequestBody AiPolicies.Input input) { return response(policies.update(actor,key,expected.version(),input)); }
    private ResponseEntity<?> response(AiPolicies.Result result) {
        var builder=ResponseEntity.ok().eTag(Etag.of(result.revision()));
        if(result.operationId()!=null) builder.header("X-Operation-Id",result.operationId().toString());
        return builder.body(result.body());
    }
}
