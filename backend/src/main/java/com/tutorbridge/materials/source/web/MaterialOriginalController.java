package com.tutorbridge.materials.source.web;

import com.tutorbridge.materials.source.internal.MaterialOriginals;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Etag;
import jakarta.validation.constraints.Pattern;
import java.io.IOException;
import java.util.UUID;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class MaterialOriginalController {
    private final MaterialOriginals originals;
    MaterialOriginalController(MaterialOriginals originals) { this.originals=originals; }
    @GetMapping("/api/v1/material-versions/{id}/original")
    ResponseEntity<byte[]> get(@AuthenticationPrincipal Actor actor,@PathVariable UUID id,
            @RequestParam @Pattern(regexp="inline|attachment") String disposition) throws IOException {
        var original=originals.read(actor,id,disposition.equals("attachment"));
        // Range requests use the same check and return the complete authorized file (contract has no 206).
        return ResponseEntity.ok().eTag(Etag.of(original.revision())).contentType(org.springframework.http.MediaType.APPLICATION_OCTET_STREAM)
                .header("Content-Disposition",disposition+"; filename=\"material\"")
                .header("X-Content-Type-Options","nosniff").body(original.bytes());
    }
}
