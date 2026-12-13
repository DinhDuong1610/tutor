package com.tutorbridge.learning.web;

import com.tutorbridge.learning.internal.ProgressService;
import com.tutorbridge.platform.api.Actor;
import java.time.Instant;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class ProgressController {
    private final ProgressService service;
    ProgressController(ProgressService service) { this.service=service; }
    @GetMapping("/api/v1/students/{studentId}/classes/{classId}/progress")
    ProgressService.Snapshot read(@AuthenticationPrincipal Actor actor, @PathVariable UUID studentId,
            @PathVariable UUID classId, @RequestParam Instant from, @RequestParam Instant to,
            @RequestParam(required=false) Instant asOf) {
        return service.read(actor,studentId,classId,from,to,asOf);
    }
}
