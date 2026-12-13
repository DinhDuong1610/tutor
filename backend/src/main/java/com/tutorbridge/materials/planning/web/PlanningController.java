package com.tutorbridge.materials.planning.web;

import com.tutorbridge.materials.planning.internal.AiJobs;
import com.tutorbridge.materials.planning.internal.PreparationContexts;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class PlanningController {
    private final PreparationContexts contexts;
    private final AiJobs jobs;
    PlanningController(PreparationContexts contexts,AiJobs jobs) { this.contexts=contexts; this.jobs=jobs; }
    record Reason(@NotBlank @Size(max=500) String reason) {}
    @PostMapping("/api/v1/classes/{classId}/preparation-contexts")
    ResponseEntity<?> createContext(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,IdempotencyKey key,
            @Valid @RequestBody PreparationContexts.Input input) {
        return response(201,contexts.create(actor,classId,key,input));
    }
    @GetMapping("/api/v1/classes/{classId}/ai-availability")
    Object availability(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId) { return jobs.availability(actor,classId); }
    @PostMapping("/api/v1/classes/{classId}/ai-jobs")
    ResponseEntity<?> createJob(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,IdempotencyKey key,
            @Valid @RequestBody AiJobs.Input input) { return response(202,jobs.create(actor,classId,key,input)); }
    @GetMapping("/api/v1/classes/{classId}/ai-jobs")
    Object list(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,@RequestParam(required=false) UUID contextId,
            @RequestParam(required=false) String cursor,@RequestParam(required=false) Integer limit) {
        return jobs.list(actor,classId,contextId,cursor,limit);
    }
    @GetMapping("/api/v1/ai-jobs/{id}")
    Object get(@AuthenticationPrincipal Actor actor,@PathVariable UUID id) { return jobs.get(actor,id); }
    @PostMapping("/api/v1/ai-jobs/{id}/cancel")
    ResponseEntity<?> cancel(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,@Valid @RequestBody Reason input) {
        return response(200,jobs.cancel(actor,id,key,input.reason()));
    }
    private ResponseEntity<?> response(int status,Receipted<?> result) {
        return ResponseEntity.status(status).header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }
}
