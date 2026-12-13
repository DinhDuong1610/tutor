package com.tutorbridge.materials.worker.web;

import com.tutorbridge.materials.worker.internal.ExtractionTasks;
import com.tutorbridge.materials.planning.api.PlanTasks;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import com.tutorbridge.platform.api.TraceContext;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
class ExtractionTaskController {
    private final ExtractionTasks tasks;
    private final PlanTasks plans;
    ExtractionTaskController(ExtractionTasks tasks,PlanTasks plans) { this.tasks=tasks; this.plans=plans; }
    @PostMapping("/internal/v1/tasks/claim")
    ResponseEntity<?> claim(@Valid @RequestBody ExtractionTasks.Claim input) {
        var task=tasks.claim(input);
        if(task==null && input.kinds().contains("PLAN_DRAFT")) {
            var plan=plans.claim(input.workerId());
            return plan==null?ResponseEntity.noContent().build():ResponseEntity.ok(plan);
        }
        return task==null?ResponseEntity.noContent().build():ResponseEntity.ok(task);
    }
    @PostMapping("/internal/v1/tasks/{id}/heartbeat")
    Object heartbeat(@PathVariable UUID id,@Valid @RequestBody ExtractionTasks.Fence input) {
        if(plans.owns(id)) return plans.heartbeat(id,input.fencingToken());
        return tasks.heartbeat(id,input.fencingToken());
    }
    @GetMapping("/internal/v1/tasks/{id}/file")
    ResponseEntity<byte[]> file(@PathVariable UUID id,@RequestParam @Min(1) long fencingToken) throws IOException {
        var file=tasks.file(id,fencingToken);
        return ResponseEntity.ok().contentType(MediaType.parseMediaType(file.mediaType()))
                .header("X-Content-Type-Options","nosniff").body(file.bytes());
    }
    @PutMapping("/internal/v1/tasks/{id}/extraction")
    ExtractionTasks.Outcome extraction(@PathVariable UUID id,@Valid @RequestBody ExtractionTasks.Result input) {
        return tasks.submit(id,input);
    }
    @PutMapping("/internal/v1/tasks/{id}/failure")
    ExtractionTasks.Outcome fail(@PathVariable UUID id,@Valid @RequestBody ExtractionTasks.Failure input) {
        return tasks.fail(id,input);
    }
    // The internal contract uses 400, without field details; public API validation uses 422.
    @ExceptionHandler({org.springframework.web.bind.MethodArgumentNotValidException.class,
            org.springframework.web.method.annotation.HandlerMethodValidationException.class,
            org.springframework.http.converter.HttpMessageNotReadableException.class})
    ResponseEntity<?> invalidInput(Exception failure) {
        String title="Dữ liệu tác vụ chưa hợp lệ.";
        return ResponseEntity.badRequest().contentType(MediaType.APPLICATION_PROBLEM_JSON).body(java.util.Map.of(
                "type","urn:tutorbridge:problem:INVALID_TASK_INPUT","title",title,"status",400,
                "code","INVALID_TASK_INPUT","detail",title,"traceId",TraceContext.current()));
    }
}
