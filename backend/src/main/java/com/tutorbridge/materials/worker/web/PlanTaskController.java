package com.tutorbridge.materials.worker.web;

import com.tutorbridge.materials.planning.api.PlanTasks;
import com.tutorbridge.platform.api.TraceContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Min;
import java.util.*;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;

@RestController
class PlanTaskController {
    private final PlanTasks tasks;
    PlanTaskController(PlanTasks tasks) { this.tasks=tasks; }
    @GetMapping("/internal/v1/tasks/{id}/plan-draft-context")
    PlanTasks.Context context(@PathVariable UUID id,@RequestParam @Min(1) long fencingToken) {
        return tasks.context(id,fencingToken);
    }
    @PostMapping("/internal/v1/tasks/{id}/plan-draft")
    ResponseEntity<?> submit(@PathVariable UUID id,@Valid @RequestBody PlanTasks.Result input) {
        tasks.submit(id,input); return ResponseEntity.noContent().build();
    }
    @PutMapping("/internal/v1/tasks/{id}/plan-draft-failure")
    ResponseEntity<?> failure(@PathVariable UUID id,@Valid @RequestBody PlanTasks.Failure input) {
        tasks.fail(id,input); return ResponseEntity.noContent().build();
    }
    @ExceptionHandler({org.springframework.web.bind.MethodArgumentNotValidException.class,
            org.springframework.web.method.annotation.HandlerMethodValidationException.class,
            org.springframework.http.converter.HttpMessageNotReadableException.class})
    ResponseEntity<?> invalid(Exception failure) {
        String title="Kết quả AI không hợp lệ.";
        return ResponseEntity.unprocessableContent().contentType(MediaType.APPLICATION_PROBLEM_JSON).body(Map.of(
                "type","urn:tutorbridge:problem:INVALID_OUTPUT","title",title,"status",422,
                "code","INVALID_OUTPUT","detail",title,"traceId",TraceContext.current()));
    }
}
