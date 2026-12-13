package com.tutorbridge.materials.source.web;

import com.tutorbridge.materials.source.internal.MaterialUploads;
import com.tutorbridge.platform.api.*;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.io.IOException;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.support.ServletUriComponentsBuilder;

@RestController
class MaterialUploadController {
    private final MaterialUploads uploads;
    MaterialUploadController(MaterialUploads uploads) { this.uploads=uploads; }
    record Complete(@NotNull @Pattern(regexp="[0-9a-f]{64}") String sha256) {}
    @PostMapping("/api/v1/classes/{classId}/material-uploads")
    ResponseEntity<?> create(@AuthenticationPrincipal Actor actor,@PathVariable UUID classId,
            IdempotencyKey key,@Valid @RequestBody MaterialUploads.Input input) {
        var ticket=uploads.create(actor,classId,key,input); var row=ticket.row();
        String url=ServletUriComponentsBuilder.fromCurrentContextPath().path("/api/v1/material-versions/{id}/content")
                .buildAndExpand(row.id()).toUriString();
        return ResponseEntity.status(201).eTag(Etag.of(row.revision())).header("X-Operation-Id",ticket.operationId().toString())
                .body(Map.of("materialVersionId",row.id(),"uploadUrl",url,"expiresAt",row.expiresAt(),"method","PUT",
                        "requiredHeaders",Map.of("Content-Type",row.mediaType(),"Content-Length",Integer.toString(row.sizeBytes()),"x-content-sha256",row.sha256())));
    }
    @PutMapping("/api/v1/material-versions/{id}/content")
    ResponseEntity<?> put(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            HttpServletRequest request) throws IOException {
        var result=uploads.put(actor,id,key,request.getContentType(),request.getHeader("x-content-sha256"),request.getInputStream());
        return response(200,result);
    }
    @PostMapping("/api/v1/material-versions/{id}/complete-upload")
    ResponseEntity<?> complete(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,IdempotencyKey key,
            WritePrecondition.Expected expected,@Valid @RequestBody Complete input) throws IOException {
        return response(202,uploads.complete(actor,id,key,expected.version(),input.sha256()));
    }
    private ResponseEntity<?> response(int status,MaterialUploads.Result result) {
        return ResponseEntity.status(status).eTag(Etag.of(result.view().revision()))
                .header("X-Operation-Id",result.operationId().toString()).body(result.view());
    }
}
