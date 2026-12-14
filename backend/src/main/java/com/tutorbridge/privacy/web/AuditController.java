package com.tutorbridge.privacy.web;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.AuditLog;
import com.tutorbridge.privacy.internal.AuditService;
import java.time.Instant;
import java.util.UUID;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

@RestController
class AuditController {
    private final AuditService audit;
    AuditController(AuditService audit) { this.audit=audit; }

    @GetMapping("/api/v1/admin/audit")
    Object list(@AuthenticationPrincipal Actor actor,
            @RequestParam(required=false) UUID actorId, @RequestParam(required=false) String objectType,
            @RequestParam(required=false) UUID objectId, @RequestParam(required=false) String eventType,
            @RequestParam(required=false) String traceId, @RequestParam(required=false) Instant from,
            @RequestParam(required=false) Instant to, @RequestParam(required=false) String cursor,
            @RequestParam(required=false) Integer limit) {
        return audit.list(actor,new AuditLog.Filter(actorId,objectType,objectId,eventType,traceId,from,to),cursor,limit);
    }
}
