package com.tutorbridge.privacy.web;

import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.SupportService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class SupportController {
    record CaseInput(@NotBlank @Size(max=100) String category, UUID relatedClassId,
            @NotBlank @Size(max=2000) String description) {}
    record MessageInput(@NotBlank @Size(max=2000) String text,
            @Pattern(regexp="REPORTER_AND_SUPPORT|INTERNAL_SUPPORT") String audience) {}
    record AssignmentInput(@NotNull UUID assigneeId) {}
    record TransitionInput(@NotBlank @Pattern(regexp="IN_PROGRESS|WAITING_INFO|RESOLVED|CLOSED") String state,
            @NotBlank @Size(max=2000) String reason, @Size(max=2000) String result) {}
    private final SupportService support;
    SupportController(SupportService support) { this.support=support; }

    @GetMapping("/api/v1/admin/support-staff")
    Object staff(@AuthenticationPrincipal Actor actor, @RequestParam(required=false) @Size(max=500) String cursor,
            @RequestParam(required=false) Integer limit) {
        return support.staff(actor,cursor,limit);
    }

    @PostMapping("/api/v1/admin/cases/{caseId}/assign")
    ResponseEntity<?> assign(@AuthenticationPrincipal Actor actor, @PathVariable UUID caseId, IdempotencyKey key,
            WritePrecondition.Expected expected, @Valid @RequestBody AssignmentInput input) {
        return changed(support.assign(actor,caseId,key,expected,input.assigneeId()));
    }

    @PostMapping("/api/v1/admin/cases/{caseId}/transition")
    ResponseEntity<?> transition(@AuthenticationPrincipal Actor actor, @PathVariable UUID caseId, IdempotencyKey key,
            WritePrecondition.Expected expected, @Valid @RequestBody TransitionInput input) {
        return changed(support.transition(actor,caseId,key,expected,
                new SupportService.TransitionInput(input.state(),input.reason(),input.result())));
    }

    private ResponseEntity<?> changed(Receipted<com.tutorbridge.privacy.internal.SupportRepository.Case> result) {
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }

    @PostMapping("/api/v1/support/cases")
    ResponseEntity<?> create(@AuthenticationPrincipal Actor actor, IdempotencyKey key, @Valid @RequestBody CaseInput input) {
        var result=support.create(actor,key,new SupportService.CaseInput(input.category(),input.relatedClassId(),input.description()));
        return ResponseEntity.status(201).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value());
    }

    @GetMapping("/api/v1/support/cases")
    Object list(@AuthenticationPrincipal Actor actor, @RequestParam(required=false) String queue,
            @RequestParam(required=false) String state, @RequestParam(required=false) UUID assigneeId,
            @RequestParam(required=false) @Size(max=500) String cursor, @RequestParam(required=false) Integer limit) {
        return support.list(actor,queue,state,assigneeId,cursor,limit);
    }

    @GetMapping("/api/v1/support/cases/{caseId}")
    ResponseEntity<?> get(@AuthenticationPrincipal Actor actor, @PathVariable UUID caseId) {
        var c=support.get(actor,caseId);
        return ResponseEntity.ok().eTag(Etag.of(c.revision())).body(c);
    }

    @GetMapping("/api/v1/support/cases/{caseId}/messages")
    Object messages(@AuthenticationPrincipal Actor actor, @PathVariable UUID caseId,
            @RequestParam(required=false) @Size(max=500) String cursor, @RequestParam(required=false) Integer limit) {
        return support.messages(actor,caseId,cursor,limit);
    }

    @PostMapping("/api/v1/support/cases/{caseId}/messages")
    ResponseEntity<?> append(@AuthenticationPrincipal Actor actor, @PathVariable UUID caseId, IdempotencyKey key,
            WritePrecondition.Expected expected, @Valid @RequestBody MessageInput input) {
        var result=support.append(actor,caseId,key,expected,new SupportService.MessageInput(input.text(),input.audience()));
        return ResponseEntity.status(201).eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString()).body(result.value().message());
    }
}
