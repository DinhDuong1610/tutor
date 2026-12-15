package com.tutorbridge.materials.worker.web;

import com.tutorbridge.materials.worker.internal.ExtractionTasks;
import com.tutorbridge.materials.planning.api.PlanTasks;
import com.tutorbridge.classes.api.Embeddings;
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
    private final Embeddings embeddings;
    ExtractionTaskController(ExtractionTasks tasks,PlanTasks plans,Embeddings embeddings) {
        this.tasks=tasks; this.plans=plans; this.embeddings=embeddings;
    }
    @PostMapping("/internal/v1/tasks/claim")
    ResponseEntity<?> claim(@Valid @RequestBody ExtractionTasks.Claim input) {
        var task=tasks.claim(input);
        if(task==null && input.kinds().contains("PLAN_DRAFT")) {
            var plan=plans.claim(input.workerId());
            if(plan!=null) return ResponseEntity.ok(plan);
        }
        if(task==null && input.kinds().contains("EMBEDDING")) {
            var claimed=embeddings.claim(1,30);
            if(claimed.isEmpty()) return ResponseEntity.noContent().build();
            var embedding=claimed.getFirst();
            return ResponseEntity.ok(new ExtractionTasks.Claimed(embedding.taskId(),embedding.kind(),
                    embedding.fencingToken(),embedding.leaseUntil(),embedding.deadlineAt(),null,null));
        }
        return task==null?ResponseEntity.noContent().build():ResponseEntity.ok(task);
    }
    @PostMapping("/internal/v1/tasks/{id}/heartbeat")
    Object heartbeat(@PathVariable UUID id,@Valid @RequestBody ExtractionTasks.Fence input) {
        if(embeddings.owns(id)) return embeddings.heartbeat(id,input.fencingToken());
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
