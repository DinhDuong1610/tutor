package com.tutorbridge.materials.planning.web;

import com.tutorbridge.materials.planning.internal.PlanVersions;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class PlanVersionsController {
    private final PlanVersions plans;
    PlanVersionsController(PlanVersions plans) { this.plans=plans; }
    @GetMapping("/api/v1/plan-versions/{id}")
    ResponseEntity<?> get(@AuthenticationPrincipal Actor actor,@PathVariable UUID id) {
        var draft=plans.get(actor,id); return ResponseEntity.ok().eTag(Etag.of(draft.revision())).body(draft);
    }
    @GetMapping("/api/v1/classes/{classId}/sessions/{sessionId}/plan-versions")
    Object list(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,@PathVariable UUID sessionId,
            @RequestParam(required=false) String cursor,@RequestParam(required=false) Integer limit) {
        return plans.list(actor,classId,sessionId,cursor,limit);
    }
    @PostMapping("/api/v1/classes/{classId}/sessions/{sessionId}/plan-versions")
    ResponseEntity<?> create(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,@PathVariable UUID sessionId,
            IdempotencyKey key,@Valid @RequestBody PlanVersions.Input input) {
        return response(201,plans.create(actor,classId,sessionId,key,input));
    }
    @PatchMapping("/api/v1/plan-versions/{id}")
    ResponseEntity<?> update(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody PlanVersions.Input input) {
        return response(200,plans.update(actor,id,key,expected,input));
    }
    private ResponseEntity<?> response(int status,Receipted<PlanVersions.Draft> result) {
        return ResponseEntity.status(status).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
}
