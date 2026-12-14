package com.tutorbridge.learning.internal;

import com.tutorbridge.classes.api.ClassSchedule;
import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class EvaluationService {
    public enum Metric { MATCH_FUNNEL, SESSION_CONFIRMATION, PLAN_APPROVAL }
    public enum Mode { S, B, ALL }
    public record Step(String name,long count) {}
    public record Metrics(Instant from,Instant to,String definitionVersion,Metric metric,Instant asOf,List<Step> steps,
            long eligibleCohortCount,long notYetEligibleCount,Mode funnelMode,ProgressTotals.Ratio ratio,String dataCompleteness) {}
    private final AdminCapabilities capabilities;
    private final ClassSchedule schedule;
    private final JdbcClient jdbc;
    private final Clock clock;
    public EvaluationService(AdminCapabilities capabilities,ClassSchedule schedule,JdbcClient jdbc,Clock clock) {
        this.capabilities=capabilities; this.schedule=schedule; this.jdbc=jdbc; this.clock=clock;
    }
    @Transactional(readOnly=true,isolation=Isolation.REPEATABLE_READ)
    public Metrics read(Actor actor,Instant requestedFrom,Instant requestedTo,Metric metric,Mode mode) {
        if (actor.role()!=Actor.Role.ADMIN || !capabilities.has(actor.accountId(),"AUDIT"))
            throw new ApiException(HttpStatus.FORBIDDEN,"FORBIDDEN","Cần quyền kiểm toán để xem số đo tổng hợp.");
        Instant now=clock.instant(), to=requestedTo==null ? now : requestedTo;
        Instant from=requestedFrom==null ? to.minus(28,ChronoUnit.DAYS) : requestedFrom;
        ProgressService.period(from,to);
        if (mode==Mode.S) return result(from,to,metric,mode,now,"unavailable-s-v1",List.of(),0,0,0,0,"NO_DATA");
        return switch(metric) {
            case SESSION_CONFIRMATION -> sessions(from,to,now,mode);
            case MATCH_FUNNEL -> matching(from,to,now,mode);
            case PLAN_APPROVAL -> planning(from,to,now,mode);
        };
    }
    private Metrics sessions(Instant from,Instant to,Instant now,Mode mode) {
        var due=schedule.dueCounts(from,to,now);
        long total=due.stream().mapToLong(ClassSchedule.DueCount::count).sum();
        long cancelled=due.stream().filter(c->c.scheduleState().equals("CANCELLED")).mapToLong(ClassSchedule.DueCount::count).sum();
        var counts=new HashMap<String,Long>();
        UUID afterClass=null;
        // Only classes with learning heads can contribute a confirmed/pending/disputed result.
        // The port's global count retains all other classes and sessions in the denominator.
        while (true) {
            var classIds=jdbc.sql("""
                    select distinct class_id from lesson_log_heads
                    where cast(:after as uuid) is null or class_id>cast(:after as uuid)
                    order by class_id limit 200
                    """).param("after",afterClass==null ? null : afterClass.toString()).query(UUID.class).list();
            if (classIds.isEmpty()) break;
            for (UUID classId:classIds) {
                UUID afterSession=null;
                while (true) {
                    var rows=schedule.page(classId,from,to,afterSession,200);
                    if (rows.isEmpty()) break;
                    var dueIds=rows.stream().filter(s->!s.plannedEnd().isAfter(now) && !s.scheduleState().equals("CANCELLED"))
                            .map(ClassSchedule.Session::sessionId).toList();
                    if (!dueIds.isEmpty()) jdbc.sql("select result_state,count(*) from lesson_log_heads where session_id in (:ids) group by result_state")
                            .param("ids",dueIds).query((rs,n)->new Step(rs.getString(1),rs.getLong(2))).list()
                            .forEach(s->counts.merge(s.name(),s.count(),Long::sum));
                    afterSession=rows.getLast().sessionId();
                }
            }
            afterClass=classIds.getLast();
        }
        long completed=counts.getOrDefault("COMPLETED",0L), absent=counts.getOrDefault("ABSENT",0L);
        long pending=counts.getOrDefault("AWAITING_PARENT",0L), disputed=counts.getOrDefault("DISPUTED",0L);
        return result(from,to,Metric.SESSION_CONFIRMATION,mode,now,"session-confirmation-v1",List.of(
                new Step("DUE",total),new Step("COMPLETED",completed),new Step("ABSENT",absent),new Step("CANCELLED",cancelled),
                new Step("AWAITING_PARENT",pending),new Step("DISPUTED",disputed),
                new Step("AWAITING_TUTOR",total-cancelled-completed-absent-pending-disputed)),
                total,0,completed+absent,total,total==0 ? "NO_DATA" : "COMPLETE");
    }
    private Metrics matching(Instant from,Instant to,Instant now,Mode mode) {
        var row=jdbc.sql("""
                with firsts as (
                    select subject_pseudonym,min(occurred_at) as started from evaluation_events
                    where event_type='evaluation.need.confirmed' and flow_version='matching-v1' group by subject_pseudonym
                ), cohort as (
                    select *,started+interval '7 days'<=:now as eligible from firsts where started>=:from and started<:to
                ) select count(*) filter(where eligible),count(*) filter(where not eligible),
                    count(*) filter(where eligible and exists(select 1 from evaluation_events e where e.subject_pseudonym=c.subject_pseudonym
                        and e.flow_version='matching-v1' and e.event_type='evaluation.matching.completed' and e.object_version='B-v1'
                        and e.occurred_at>=c.started and e.occurred_at<=c.started+interval '7 days')),
                    count(*) filter(where eligible and exists(select 1 from evaluation_events e where e.subject_pseudonym=c.subject_pseudonym
                        and e.flow_version='matching-v1' and e.event_type='evaluation.offer.sent'
                        and e.occurred_at>=c.started and e.occurred_at<=c.started+interval '7 days')),
                    count(*) filter(where eligible and exists(select 1 from evaluation_events e where e.subject_pseudonym=c.subject_pseudonym
                        and e.flow_version='matching-v1' and e.event_type='evaluation.class.created'
                        and e.occurred_at>=c.started and e.occurred_at<=c.started+interval '7 days'))
                from cohort c
                """).param("now",Timestamp.from(now)).param("from",Timestamp.from(from)).param("to",Timestamp.from(to))
                .query((rs,n)->new long[]{rs.getLong(1),rs.getLong(2),rs.getLong(3),rs.getLong(4),rs.getLong(5)}).single();
        // v1 does not report candidate counts or telemetry coverage: never call this a complete funnel.
        var retention=retention(from,to,now);
        return result(from,to,Metric.MATCH_FUNNEL,mode,now,"matching-seven-day-retention-v2",List.of(
                new Step("NEED_CONFIRMED",row[0]),new Step("B_RUN_COMPLETED",row[2]),new Step("OFFER_SENT",row[3]),
                new Step("CLASS_CREATED_WITHIN_7_DAYS",row[4]),
                new Step("CLASS_STARTED_ELIGIBLE_28_DAYS",retention[0]),
                new Step("CLASS_STARTED_NOT_YET_28_DAYS",retention[1]),
                new Step("CLASS_COMPLETED_DAYS_22_TO_28",retention[2]),
                new Step("CLASS_ENDED_BEFORE_28_DAYS",retention[3])),
                row[0],row[1],row[4],row[0],row[0]+row[1]+retention[0]+retention[1]==0 ? "NO_DATA" : "PARTIAL");
    }
    private long[] retention(Instant from,Instant to,Instant now) {
        long eligible=0,immature=0,retained=0,endedEarly=0;
        UUID afterClass=null;
        while (true) {
            var classes=schedule.startedClasses(from,to.isAfter(now) ? now : to,afterClass,200);
            if (classes.isEmpty()) break;
            for (var c:classes) {
                Instant end=c.startedAt().plus(28,ChronoUnit.DAYS);
                if (end.isAfter(now)) { immature++; continue; }
                eligible++;
                if (c.endedAt()!=null && c.endedAt().isBefore(end)) endedEarly++;
                // Day 1 starts at the cohort anchor: days 22–28 are [start+21d,start+28d).
                UUID afterSession=null;
                boolean completed=false;
                while (true) {
                    var rows=schedule.page(c.classId(),c.startedAt().plus(21,ChronoUnit.DAYS),end,afterSession,200);
                    if (rows.isEmpty()) break;
                    var ids=rows.stream().filter(s->!s.scheduleState().equals("CANCELLED") && !s.plannedEnd().isAfter(now))
                            .map(ClassSchedule.Session::sessionId).toList();
                    if (!ids.isEmpty() && jdbc.sql("select exists(select 1 from lesson_log_heads where session_id in (:ids) and result_state='COMPLETED')")
                            .param("ids",ids).query(Boolean.class).single()) { completed=true; break; }
                    afterSession=rows.getLast().sessionId();
                }
                if (completed) retained++;
            }
            afterClass=classes.getLast().classId();
        }
        // Early-end reasons and matching candidate coverage are not available as safe aggregates.
        return new long[]{eligible,immature,retained,endedEarly};
    }
    private Metrics planning(Instant from,Instant to,Instant now,Mode mode) {
        var row=jdbc.sql("""
                with firsts as (
                    select actor_pseudonym,min(occurred_at) as approved from evaluation_events
                    where event_type='evaluation.plan.approved' and flow_version='planning-v1' group by actor_pseudonym
                ), cohort as (
                    select *,approved+interval '14 days'<=:now as eligible from firsts where approved>=:from and approved<:to
                ) select count(*) filter(where eligible),count(*) filter(where not eligible),
                    count(*) filter(where eligible and exists(select 1 from evaluation_events e where e.actor_pseudonym=c.actor_pseudonym
                        and e.flow_version='planning-v1' and e.event_type='evaluation.plan.approved'
                        and e.occurred_at>=c.approved+interval '2 days' and e.occurred_at<=c.approved+interval '14 days'))
                from cohort c
                """).param("now",Timestamp.from(now)).param("from",Timestamp.from(from)).param("to",Timestamp.from(to))
                .query((rs,n)->new long[]{rs.getLong(1),rs.getLong(2),rs.getLong(3)}).single();
        // No observation of tutors without a subsequent session, timing or actual AI invoices in v1.
        return result(from,to,Metric.PLAN_APPROVAL,mode,now,"planning-return-fourteen-day-v1",List.of(
                new Step("FIRST_APPROVAL_ELIGIBLE_14_DAYS",row[0]),new Step("APPROVED_AGAIN_DAYS_2_TO_14",row[2])),
                row[0],row[1],row[2],row[0],row[0]+row[1]==0 ? "NO_DATA" : "PARTIAL");
    }
    private static Metrics result(Instant from,Instant to,Metric metric,Mode mode,Instant now,String definition,List<Step> steps,
            long eligible,long immature,long numerator,long denominator,String completeness) {
        return new Metrics(from,to,definition,metric,now,steps,eligible,immature,mode,new ProgressTotals.Ratio(numerator,denominator,
                denominator==0 ? null : (double)numerator/denominator,denominator==0 ? "NOT_APPLICABLE" : "AVAILABLE"),completeness);
    }
}
