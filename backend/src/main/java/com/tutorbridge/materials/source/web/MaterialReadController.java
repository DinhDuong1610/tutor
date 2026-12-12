package com.tutorbridge.materials.source.web;

import com.tutorbridge.materials.source.internal.MaterialReads;
import com.tutorbridge.materials.source.internal.MaterialReads.MaterialView;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import com.tutorbridge.platform.api.Page;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class MaterialReadController {
    private final MaterialReads materials;
    MaterialReadController(MaterialReads materials) { this.materials=materials; }

    @GetMapping("/api/v1/material-versions/{materialVersionId}")
    ResponseEntity<MaterialView> get(@AuthenticationPrincipal Actor actor, @PathVariable UUID materialVersionId) {
        var view=materials.get(actor,materialVersionId);
        return ResponseEntity.ok().eTag(Etag.of(view.revision())).body(view);
    }

    @GetMapping("/api/v1/classes/{classId}/materials")
    Page<MaterialView> list(@AuthenticationPrincipal Actor actor, @PathVariable UUID classId,
            @RequestParam(required=false) @Size(max=500) String cursor,
            @RequestParam(required=false) Integer limit) {
        return materials.list(actor,classId,cursor,limit);
    }
}
