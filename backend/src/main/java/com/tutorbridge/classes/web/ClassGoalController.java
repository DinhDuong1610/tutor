package com.tutorbridge.classes.web;

import com.tutorbridge.classes.internal.ClassGoalService;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Page;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
class ClassGoalController {
    record Proposal(@NotBlank @Size(min=20,max=2000) String goal) {}
    record Decision(@NotNull @Pattern(regexp="APPROVE|REJECT") String decision) {}
    private final ClassGoalService service;
    ClassGoalController(ClassGoalService service) { this.service=service; }
    @GetMapping("/api/v1/classes/{classId}/goal-versions")
    Page<ClassGoalService.Goal> list(@AuthenticationPrincipal Actor actor, @PathVariable UUID classId,
            @RequestParam(required=false) @Size(max=500) String cursor, @RequestParam(required=false) Integer limit) {
        return service.list(actor,classId,cursor,limit);
    }
    @PostMapping("/api/v1/classes/{classId}/goal-versions")
    ResponseEntity<ClassGoalService.Goal> propose(@AuthenticationPrincipal Actor actor, @PathVariable UUID classId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Proposal input) {
        return written(201,service.propose(actor,classId,key,expected,input.goal()));
    }
    @PostMapping("/api/v1/classes/{classId}/goal-versions/{goalVersionId}/decision")
    ResponseEntity<ClassGoalService.Goal> decide(@AuthenticationPrincipal Actor actor, @PathVariable UUID classId,
            @PathVariable UUID goalVersionId, IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Decision input) {
        return written(200,service.decide(actor,classId,goalVersionId,key,expected,input.decision()));
    }
    private static ResponseEntity<ClassGoalService.Goal> written(int status, Receipted<ClassGoalService.Written> result) {
        return ResponseEntity.status(status).eTag(Etag.of(result.value().classRevision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value().goal());
    }
}
