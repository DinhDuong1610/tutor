package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.*;
import java.util.Set;
import java.util.UUID;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods=false)
class PlanningLifecycleEvents {
    private final AiJobs jobs;
    private final PlanVersions plans;
    private final Parties parties;
    private final Notifications notifications;
    PlanningLifecycleEvents(AiJobs jobs,PlanVersions plans,Parties parties,Notifications notifications) {
        this.jobs=jobs; this.plans=plans; this.parties=parties; this.notifications=notifications;
    }
    @Bean OutboxHandler planningClassEnded() {
        return new OutboxHandler() {
            @Override public String eventType() { return "class.ended.materials"; }
            @Override public void handle(OutboxQueue.ClaimedEvent event) {
                var ids=jobs.jdbc.sql("select id from ai_jobs where class_id=? and state in ('QUEUED','RUNNING') order by id limit 100")
                        .param(event.aggregateId()).query(UUID.class).list();
                for(UUID id:ids) jobs.tx.executeWithoutResult(s->{
                    var seen=jobs.find(id,false); var c=jobs.contexts.find(seen.context(),seen.view().classId());
                    var session=jobs.contexts.classes.lockResultSession(c.sessionId());
                    if(!session.classroom().status().equals("ENDED")) return;
                    jobs.policy(true); var current=jobs.find(id,true);
                    if(Set.of("QUEUED","RUNNING").contains(current.view().state())) jobs.finish(current,"CANCELLED",null);
                });
                // Each batch commits progress. At-least-once delivery drains any remaining batch safely.
                if(ids.size()==100 && jobs.jdbc.sql("select exists(select 1 from ai_jobs where class_id=? and state in ('QUEUED','RUNNING'))")
                        .param(event.aggregateId()).query(Boolean.class).single()) throw new IllegalStateException("Planning cancellation batch remains");
            }
        };
    }
    @Bean OutboxHandler planningPublishedNotification() {
        return new OutboxHandler() {
            @Override public String eventType() { return "PLAN_PUBLISHED"; }
            @Override public void handle(OutboxQueue.ClaimedEvent event) {
                plans.tx.executeWithoutResult(s->{
                    // Deleted/replaced publications do not generate a stale inbox target.
                    UUID session=plans.jdbc.sql("""
                        select p.session_id from plan_publications pub join lesson_plans p on p.id=pub.plan_id
                        where pub.plan_version_id=?
                        """).param(event.aggregateId()).query(UUID.class).optional().orElse(null);
                    if(session==null) return;
                    var scope=plans.contexts.classes.lockResultSession(session);
                    boolean current=plans.jdbc.sql("select exists(select 1 from plan_publications where plan_version_id=?)")
                            .param(event.aggregateId()).query(Boolean.class).single();
                    if(!current) return;
                    // The public read endpoint is addressed by session, not the teacher-only version ID.
                    parties.parentOf(scope.classroom().studentId()).ifPresent(parent->notifications.deliver(parent,event.id(),event.eventType(),
                            "PLAN_PUBLICATION",session,event.dedupeKey()));
                });
            }
        };
    }
}
