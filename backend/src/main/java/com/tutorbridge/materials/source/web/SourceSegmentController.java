package com.tutorbridge.materials.source.web;

import com.tutorbridge.materials.source.internal.SourceSegments;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class SourceSegmentController {
    private final SourceSegments segments;
    SourceSegmentController(SourceSegments segments) { this.segments=segments; }
    record Usability(@NotNull Boolean usable) {}
    record Ready(@NotNull Boolean reviewedTextAndMath,@NotNull Boolean rightsConfirmed) {}
    @GetMapping("/api/v1/material-versions/{id}/segments")
    ResponseEntity<?> list(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,
            @RequestParam(required=false) @Size(max=500) String cursor,@RequestParam(required=false) Integer limit) {
        var result=segments.list(actor,id,cursor,limit);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result.page());
    }
    @GetMapping("/api/v1/source-segments/{id}")
    ResponseEntity<?> get(@AuthenticationPrincipal Actor actor,@PathVariable UUID id) {
        var result=segments.get(actor,id);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result.segment());
    }
    @PutMapping("/api/v1/source-segments/{id}/usability")
    ResponseEntity<?> usability(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody Usability input) {
        var result=segments.usability(actor,id,key,expected.version(),input.usable());
        return ResponseEntity.ok().eTag(Etag.of(result.read().revision())).header("X-Operation-Id",result.operationId().toString()).body(result.read().segment());
    }
    @PostMapping("/api/v1/material-versions/{id}/ready")
    ResponseEntity<?> ready(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody Ready input) {
        var result=segments.ready(actor,id,key,expected.version(),input.reviewedTextAndMath(),input.rightsConfirmed());
        return ResponseEntity.ok().eTag(Etag.of(result.view().revision())).header("X-Operation-Id",result.operationId().toString()).body(result.view());
    }
}
