package com.tutorbridge.learning.web;

import com.tutorbridge.learning.internal.EvaluationService;
import com.tutorbridge.learning.internal.EvaluationService.*;
import com.tutorbridge.platform.api.Actor;
import java.time.Instant;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class EvaluationController {
    private final EvaluationService service;
    EvaluationController(EvaluationService service) { this.service=service; }
    @GetMapping("/api/v1/admin/evaluation-metrics")
    Metrics read(@AuthenticationPrincipal Actor actor,@RequestParam(required=false) Instant from,
            @RequestParam(required=false) Instant to,@RequestParam(defaultValue="MATCH_FUNNEL") Metric metric,
            @RequestParam(defaultValue="ALL") Mode funnelMode) {
        return service.read(actor,from,to,metric,funnelMode);
    }
}
