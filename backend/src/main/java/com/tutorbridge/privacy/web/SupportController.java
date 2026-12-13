package com.tutorbridge.privacy.web;

import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.SupportService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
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
    private final SupportService support;
    SupportController(SupportService support) { this.support=support; }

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
