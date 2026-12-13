package com.tutorbridge.privacy.web;

import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.SupportAccountsService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class SupportAccountsController {
    record Input(UUID caseId, @NotBlank @Size(max=500) String reason) {}
    private final SupportAccountsService accounts;
    SupportAccountsController(SupportAccountsService accounts) { this.accounts=accounts; }

    @GetMapping("/api/v1/admin/accounts/{accountId}")
    ResponseEntity<?> view(@AuthenticationPrincipal Actor actor, @PathVariable UUID accountId) {
        var result=accounts.view(actor,accountId);
        return ResponseEntity.ok().eTag(Etag.of(result.revision())).body(result);
    }

    @PostMapping("/api/v1/admin/accounts/{accountId}/lock")
    ResponseEntity<?> lock(@AuthenticationPrincipal Actor actor, @PathVariable UUID accountId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Input input) {
        return change(actor,accountId,true,key,expected,input);
    }

    @PostMapping("/api/v1/admin/accounts/{accountId}/unlock")
    ResponseEntity<?> unlock(@AuthenticationPrincipal Actor actor, @PathVariable UUID accountId,
            IdempotencyKey key, WritePrecondition.Expected expected, @Valid @RequestBody Input input) {
        return change(actor,accountId,false,key,expected,input);
    }

    private ResponseEntity<?> change(Actor actor, UUID id, boolean lock, IdempotencyKey key,
            WritePrecondition.Expected expected, Input input) {
        var result=accounts.change(actor,id,lock,new SupportAccountsService.Input(input.caseId(),input.reason()),key,expected);
        return ResponseEntity.ok().eTag(Etag.of(result.value().revision()))
                .header(Receipted.HEADER,result.operationId().toString())
                .body(Map.of("operationId",result.operationId(),"state","SUCCEEDED","traceId",TraceContext.current()));
    }
}
