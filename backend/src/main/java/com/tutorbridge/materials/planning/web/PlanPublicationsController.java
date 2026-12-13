package com.tutorbridge.materials.planning.web;

import com.tutorbridge.materials.planning.internal.PlanPublications;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class PlanPublicationsController {
    private final PlanPublications publications;
    PlanPublicationsController(PlanPublications publications) { this.publications=publications; }
    @PostMapping("/api/v1/plan-versions/{id}/approve")
    ResponseEntity<?> approve(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody PlanPublications.Review input) {
        var result=publications.approve(actor,id,key,expected,input);
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision())).header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
    @PostMapping("/api/v1/classes/{classId}/sessions/{sessionId}/publication")
    ResponseEntity<?> publish(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,@PathVariable UUID sessionId,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody PlanPublications.Publish input) {
        var result=publications.publish(actor,classId,sessionId,key,expected,input);
        return ResponseEntity.ok().eTag(Etag.of(result.value().publicationRevision())).header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
    @GetMapping("/api/v1/classes/{classId}/sessions/{sessionId}/publication")
    ResponseEntity<?> get(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,@PathVariable UUID sessionId) {
        var result=publications.get(actor,classId,sessionId);
        return ResponseEntity.ok().eTag(Etag.of(result.publicationRevision())).body(result);
    }
}
