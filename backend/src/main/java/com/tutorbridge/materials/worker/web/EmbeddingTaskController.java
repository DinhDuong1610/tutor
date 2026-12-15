package com.tutorbridge.materials.worker.web;

import com.tutorbridge.classes.api.Embeddings;
import com.tutorbridge.platform.api.TraceContext;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
class EmbeddingTaskController {
    record Result(@NotNull @Min(1) Long fencingToken,
            @NotNull @Pattern(regexp = "[0-9a-f]{64}") String contentSha256,
            @NotBlank @Size(max = 100) String configVersion,
            @NotNull @Size(min = 64, max = 4096) List<@NotNull Double> vector) {}
    private final Embeddings embeddings;
    EmbeddingTaskController(Embeddings embeddings) { this.embeddings = embeddings; }

    @GetMapping("/internal/v1/tasks/{id}/embedding-input")
    ResponseEntity<Embeddings.Input> input(@PathVariable UUID id, @RequestParam @Min(1) long fencingToken) {
        return ResponseEntity.ok().header("Cache-Control", "private, no-store").body(embeddings.input(id, fencingToken));
    }

    @PostMapping("/internal/v1/tasks/{id}/embedding")
    ResponseEntity<Void> submit(@PathVariable UUID id, @Valid @RequestBody Result result) {
        embeddings.store(id, result.fencingToken(), result.contentSha256(), result.configVersion(), result.vector());
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler({org.springframework.web.bind.MethodArgumentNotValidException.class,
            org.springframework.web.method.annotation.HandlerMethodValidationException.class,
            org.springframework.http.converter.HttpMessageNotReadableException.class})
    ResponseEntity<?> invalidInput(Exception failure) {
        String title = "Dữ liệu embedding chưa hợp lệ.";
        return ResponseEntity.status(422).contentType(MediaType.APPLICATION_PROBLEM_JSON).body(Map.of(
                "type", "urn:tutorbridge:problem:INVALID_EMBEDDING", "title", title, "status", 422,
                "code", "INVALID_EMBEDDING", "detail", title, "traceId", TraceContext.current()));
    }
}
