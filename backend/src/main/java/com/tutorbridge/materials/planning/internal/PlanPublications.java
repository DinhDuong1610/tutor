package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.platform.api.*;
import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.NotNull;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.stereotype.Service;

/** Approval is immutable; publication swaps only the public pointer, never the private answer DTO. */
@Service
public class PlanPublications {
    public record Review(@NotNull @AssertTrue Boolean checkedMath,@NotNull @AssertTrue Boolean checkedSources,
            @NotNull @AssertTrue Boolean checkedDuration,@NotNull @AssertTrue Boolean resolvedWarnings) {}
    public record Publish(@NotNull UUID planVersionId) {}
    public record Citation(UUID materialVersionId,String locator) {}
    public record Publication(UUID planId,UUID planVersionId,UUID classId,UUID sessionId,long publicationRevision,String origin,
            String title,String goal,List<PlanVersions.Activity> activities,String homework,List<Citation> citations,Instant publishedAt) {}
    private final PlanVersions plans;
    public PlanPublications(PlanVersions plans) { this.plans=plans; }
    public Receipted<PlanVersions.Draft> approve(Actor actor,UUID id,IdempotencyKey key,WritePrecondition.Expected expected,Review review) {
        return plans.tx.execute(s->{
            var row=plans.find(id); plans.contexts.tutor(actor,row.classId(),true); plans.readSession(actor,row.classId(),row.session()); row=plans.find(id);
            var receipt=plans.receipts.begin(actor.accountId(),"APPROVE_PLAN_VERSION",key.value(),Map.of("id",id,"revision",expected.version(),"review",review));
            if(receipt.replay()) return new Receipted<>(plans.visible(actor,row),receipt.id());
            var session=plans.contexts.session(actor,row.classId(),row.session()); plans.mutable(row,expected);
            if(!Boolean.TRUE.equals(review.checkedMath()) || !Boolean.TRUE.equals(review.checkedSources())
                    || !Boolean.TRUE.equals(review.checkedDuration()) || !Boolean.TRUE.equals(review.resolvedWarnings()))
                throw PlanVersions.invalid("PLAN_REVIEW_REQUIRED");
            plans.check(actor,row.classId(),plans.deps(id)); plans.checkCitations(row);
            if(row.context()!=null) plans.contexts.goal(plans.contexts.find(row.context(),row.classId()));
            if(plans.activities(id).stream().mapToLong(PlanVersions.Activity::minutes).sum()!=Duration.between(session.plannedStart(),session.plannedEnd()).toMinutes())
                throw PlanVersions.invalid("PLAN_DURATION_MISMATCH");
            plans.jdbc.sql("""
                update plan_versions set status='APPROVED',revision=revision+1,warnings_resolved=true,approved_by=?,approved_at=? where id=?
                """).params(actor.accountId(),plans.clock.instant().atOffset(ZoneOffset.UTC),id).update();
            plans.bump(row.plan()); plans.event("approved",actor,plans.find(id));
            plans.receipts.succeed(receipt.id(),"PLAN_VERSION",id);
            return new Receipted<>(plans.visible(actor,plans.find(id)),receipt.id());
        });
    }
    public Publication get(Actor actor,UUID classId,UUID sessionId) {
        return plans.tx.execute(s->{
            var classroom=plans.contexts.classes.lockClass(actor,classId); plans.readSession(actor,classId,sessionId);
            boolean active=Set.of("WAITING","ACTIVE").contains(classroom.status());
            if(!active && (classroom.readUntil()==null || !plans.clock.instant().isBefore(classroom.readUntil()))) throw PreparationContexts.missing();
            UUID id=plans.jdbc.sql("""
                select pub.plan_version_id from plan_publications pub join lesson_plans p on p.id=pub.plan_id where p.class_id=? and p.session_id=?
                """).params(classId,sessionId).query(UUID.class).optional().orElseThrow(PreparationContexts::missing);
            return projection(actor,plans.find(id));
        });
    }
    public Receipted<Publication> publish(Actor actor,UUID classId,UUID sessionId,IdempotencyKey key,WritePrecondition.Expected expected,Publish input) {
        try {
            return plans.tx.execute(s->{
                plans.contexts.tutor(actor,classId,true); plans.readSession(actor,classId,sessionId);
                var row=plans.find(input.planVersionId());
                if(!row.classId().equals(classId) || !row.session().equals(sessionId)) throw PreparationContexts.missing();
                var receipt=plans.receipts.begin(actor.accountId(),"PUBLISH_PLAN_VERSION",key.value(),
                        Map.of("classId",classId,"sessionId",sessionId,"revision",expected.version(),"input",input));
                if(receipt.replay()) {
                    // An old receipt never resurrects a replaced publication or returns stale private content.
                    var current=get(actor,classId,sessionId);
                    if(!current.planVersionId().equals(receipt.resultId())) throw PreparationContexts.conflict("PUBLICATION_REPLACED");
                    return new Receipted<>(current,receipt.id());
                }
                var session=plans.contexts.session(actor,classId,sessionId);
                if(row.planRevision()!=expected.version()) throw WritePrecondition.stale();
                if(!row.state().equals("APPROVED")) throw PreparationContexts.conflict("PLAN_NOT_APPROVED");
                if(plans.activities(row.id()).stream().mapToLong(PlanVersions.Activity::minutes).sum()!=Duration.between(session.plannedStart(),session.plannedEnd()).toMinutes())
                    throw PlanVersions.invalid("PLAN_DURATION_MISMATCH");
                plans.check(actor,classId,plans.deps(row.id())); plans.checkCitations(row);
                if(row.context()!=null) plans.contexts.goal(plans.contexts.find(row.context(),classId));
                plans.jdbc.sql("""
                    insert into plan_publications(plan_id,class_id,plan_version_id,published_by,published_at) values (?,?,?,?,?)
                    on conflict(plan_id) do update set plan_version_id=excluded.plan_version_id,revision=plan_publications.revision+1,
                        published_by=excluded.published_by,published_at=excluded.published_at
                    """).params(row.plan(),classId,row.id(),actor.accountId(),plans.clock.instant().atOffset(ZoneOffset.UTC)).update();
                plans.bump(row.plan());
                long revision=plans.jdbc.sql("select revision from plan_publications where plan_id=?").param(row.plan()).query(Long.class).single();
                plans.outbox.publish("PLAN_VERSION",row.id(),"PLAN_PUBLISHED",Map.of("classId",classId,"sessionId",sessionId,
                        "planId",row.plan(),"planVersionId",row.id(),"publicationRevision",revision),"plan-published:"+row.plan()+":"+revision);
                plans.receipts.succeed(receipt.id(),"PLAN_PUBLICATION",row.id());
                return new Receipted<>(projection(actor,row),receipt.id());
            });
        } catch(org.springframework.dao.DataIntegrityViolationException failure) {
            // The DB publication guard additionally requires a CLASS_MEMBERS grant, including owner sources.
            // Translate only that guard; unrelated integrity failures remain visible as server errors.
            if(failure.getMostSpecificCause() instanceof java.sql.SQLException sql && "23514".equals(sql.getSQLState())
                    && sql.getMessage().contains("source rights changed")) throw PreparationContexts.conflict("SOURCE_REVOKED");
            throw failure;
        }
    }
    private Publication projection(Actor actor,PlanVersions.Row row) {
        var deps=plans.deps(row.id()); plans.check(actor,row.classId(),deps);
        var publicCitations=new ArrayList<Citation>();
        // Projection includes locators, never source text, segment IDs, warnings, or private answers.
        for(var c:plans.citations(row,deps)) publicCitations.add(new Citation(c.materialVersionId(),c.locator()));
        return plans.jdbc.sql("select revision,published_at from plan_publications where plan_id=? and plan_version_id=?")
                .params(row.plan(),row.id()).query((r,n)->new Publication(row.plan(),row.id(),row.classId(),row.session(),r.getLong(1),row.origin(),
                        row.title(),row.goal(),plans.activities(row.id()),row.homework(),publicCitations,r.getTimestamp(2).toInstant()))
                .optional().orElseThrow(PreparationContexts::missing);
    }
}
