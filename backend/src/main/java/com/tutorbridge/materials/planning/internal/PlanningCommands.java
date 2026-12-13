package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.platform.api.*;
import com.tutorbridge.materials.access.api.MaterialAccess;
import java.util.*;
import org.springframework.stereotype.Component;

@Component
class PlanningCommands implements CommandResults {
    private final AiJobs jobs;
    PlanningCommands(AiJobs jobs) { this.jobs=jobs; }
    @Override public Set<String> resultTypes() { return Set.of("AI_JOB","PREPARATION_CONTEXT"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        try {
            if(type.equals("AI_JOB")) { jobs.get(actor,id); return true; }
            return Boolean.TRUE.equals(jobs.tx.execute(s->{
                UUID classId=jobs.jdbc.sql("select class_id from preparation_contexts where id=?").param(id).query(UUID.class).optional().orElse(null);
                if(classId==null) return false;
                jobs.contexts.tutor(actor,classId,true);
                jobs.contexts.check(actor,jobs.contexts.find(id,classId),MaterialAccess.Capability.READ_DERIVATIVE); return true;
            }));
        } catch(ApiException denied) { return false; }
    }
}
