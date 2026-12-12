package com.tutorbridge.learning.internal;

import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.stereotype.Component;

@Component
class LearningCommandResults implements CommandResults {
    private final LessonLogService service;
    private final LessonLogRepository logs;
    LearningCommandResults(LessonLogService service, LessonLogRepository logs) { this.service=service; this.logs=logs; }
    @Override public Set<String> resultTypes() { return Set.of("LESSON_LOG_VERSION","ATTENDANCE_DECISION"); }
    @Override public boolean visibleTo(Actor actor, String type, UUID id) {
        try {
            UUID version=switch(type) {
                case "LESSON_LOG_VERSION" -> id;
                case "ATTENDANCE_DECISION" -> logs.decision(id).map(d->d.logVersionId()).orElse(null);
                default -> null;
            };
            return version!=null && service.get(actor,version)!=null;
        } catch (ApiException denied) { return false; }
    }
}
