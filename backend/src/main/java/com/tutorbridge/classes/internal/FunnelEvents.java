package com.tutorbridge.classes.internal;

import com.tutorbridge.platform.api.Outbox;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.time.Clock;
import java.util.HexFormat;
import java.util.Map;
import java.util.UUID;
import org.springframework.stereotype.Component;

/** UC13 events contain pseudonyms and codes, never free text or child identifiers. */
@Component
class FunnelEvents {
    private final Outbox outbox;
    private final Clock clock;
    FunnelEvents(Outbox outbox, Clock clock) { this.outbox=outbox; this.clock=clock; }
    void publish(String step, UUID actor, UUID need, UUID object, String version, String outcome) {
        String type="evaluation."+step;
        outbox.publish("EVALUATION",object,type,Map.of("eventType",step,"actorPseudonym",pseudonym(actor),
                "subjectPseudonym",pseudonym(need),"flowVersion","matching-v1","objectVersion",version,
                "outcomeCode",outcome,"occurredAt",clock.instant()),type+":"+object+":"+version);
    }
    private static String pseudonym(UUID id) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256")
                .digest(("matching-v1:"+id).getBytes(StandardCharsets.UTF_8))); }
        catch (NoSuchAlgorithmException e) { throw new IllegalStateException(e); }
    }
}
