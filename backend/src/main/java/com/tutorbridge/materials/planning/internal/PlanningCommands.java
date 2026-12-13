package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.platform.api.*;
import com.tutorbridge.materials.access.api.MaterialAccess;
import java.util.*;
import org.springframework.stereotype.Component;

@Component
class PlanningCommands implements CommandResults {
    private final AiJobs jobs;
    private final PlanVersions plans;
    private final PlanPublications publications;
    PlanningCommands(AiJobs jobs,PlanVersions plans,PlanPublications publications) { this.jobs=jobs; this.plans=plans; this.publications=publications; }
    @Override public Set<String> resultTypes() { return Set.of("AI_JOB","PREPARATION_CONTEXT","PLAN_VERSION","PLAN_PUBLICATION"); }
    @Override public boolean visibleTo(Actor actor,String type,UUID id) {
        try {
            if(type.equals("PLAN_PUBLICATION")) {
                var r=plans.find(id); return publications.get(actor,r.classId(),r.session()).planVersionId().equals(id);
            }
            if(type.equals("PLAN_VERSION")) { plans.get(actor,id); return true; }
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
