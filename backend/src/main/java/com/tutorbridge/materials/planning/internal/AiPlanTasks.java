package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.materials.planning.api.PlanTasks;
import com.tutorbridge.materials.access.api.MaterialAccess;
import com.tutorbridge.materials.source.api.SourceSegments;
import com.tutorbridge.platform.api.*;
import java.time.*;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/** TX11: class/session -> sorted sources -> policy head -> job -> accounting/receipt.
 * An attempt is SENT at claim; lease loss never retries a provider and retains UNKNOWN money.
 */
@Service
public class AiPlanTasks implements PlanTasks {
    private final AiJobs jobs;
    private final SourceSegments segments;
    private final PlanningPrivacy privacy;
    private final PlanVersions plans;
    public AiPlanTasks(AiJobs jobs,SourceSegments segments,PlanningPrivacy privacy,PlanVersions plans) {
        this.jobs=jobs; this.segments=segments; this.privacy=privacy; this.plans=plans;
    }
    @Override public boolean owns(UUID id) {
        return jobs.jdbc.sql("select exists(select 1 from ai_jobs where id=?)").param(id).query(Boolean.class).single();
    }
    @Override public Claimed claim(String workerId) {
        var candidates=jobs.jdbc.sql("select id from ai_jobs where state='QUEUED' order by created_at,id limit 100").query(UUID.class).list();
        for(var id:candidates) {
            Claimed result;
            try {
                result=jobs.tx.execute(s->{
                    var seen=jobs.find(id,false); var actor=jobs.actor(seen);
                    var c=lockContext(seen,actor); var p=jobs.policy(true); var row=jobs.find(id,true);
                    if(!row.view().state().equals("QUEUED")) return null;
                    if(!jobs.now().isBefore(row.view().deadlineAt())) { jobs.finish(row,"TIMED_OUT","PROVIDER_TIMEOUT"); return null; }
                    if(!p.enabled() || !p.version().equals(row.policy())) { jobs.finish(row,"FAILED","AI_DISABLED"); return null; }
                    if(jobs.jdbc.sql("select count(*) from ai_jobs where state='RUNNING'").query(Integer.class).single()>=p.globalRunning()
                            || jobs.jdbc.sql("select count(*) from ai_jobs where state='RUNNING' and tutor_id=?").param(row.tutor()).query(Integer.class).single()>=p.tutorRunning()) return null;
                    long token=row.token()+1;
                    jobs.accounting.reserve(jobs.ids.generateId(),id,c.classId(),row.tutor(),row.policy(),token,jobs.maxCost);
                    Instant until=lease(row.view().deadlineAt());
                    jobs.jdbc.sql("update ai_jobs set state='RUNNING',worker_id=?,fencing_token=?,lease_until=? where id=?")
                            .params(workerId,token,AiJobs.at(until),id).update();
                    return new Claimed(id,"PLAN_DRAFT",token,until,row.view().deadlineAt(),null,
                            new Subject(id,p.provider(),p.model(),jobs.maxCost));
                });
            } catch(ApiException invalid) {
                if(invalid.status()==HttpStatus.NOT_FOUND || invalid.status()==HttpStatus.CONFLICT
                        || invalid.status()==HttpStatus.PRECONDITION_FAILED || invalid.status()==HttpStatus.TOO_MANY_REQUESTS) {
                    terminate(id,"FAILED",invalid.code()); continue;
                }
                throw invalid;
            }
            if(result!=null) return result;
        }
        return null;
    }
    @Override public Lease heartbeat(UUID id,long token) {
        return jobs.tx.execute(s->{
            var seen=jobs.find(id,false); lockContext(seen,jobs.actor(seen)); jobs.policy(true);
            var row=jobs.find(id,true); running(row,token); Instant until=lease(row.view().deadlineAt());
            jobs.jdbc.sql("update ai_jobs set lease_until=? where id=?").params(AiJobs.at(until),id).update();
            return new Lease(until,row.view().deadlineAt());
        });
    }
    @Override public Context context(UUID id,long token) {
        return jobs.tx.execute(s->{
            var seen=jobs.find(id,false); var c=lockContext(seen,jobs.actor(seen)); jobs.policy(true);
            var row=jobs.find(id,true); running(row,token);
            return payload(c,jobs.actor(row));
        });
    }
    @Override public void submit(UUID id,Result input) {
        jobs.tx.executeWithoutResult(s->{
            var seen=jobs.find(id,false); var actor=jobs.actor(seen); var c=lockContext(seen,actor);
            jobs.policy(true); var row=jobs.find(id,true); fence(row,input.fencingToken());
            if(!jobs.now().isBefore(row.view().deadlineAt())) throw PreparationContexts.conflict("TASK_CLOSED");
            var receipt=receipt(row,"SUBMIT_PLAN_DRAFT",input);
            if(receipt.replay()) return;
            running(row,input.fencingToken());
            var context=payload(c,actor); var allowed=new HashMap<UUID,Segment>();
            for(var segment:context.sources()) allowed.put(segment.segmentId(),segment);
            if(input.activities().stream().mapToLong(Activity::minutes).sum()!=c.durationMinutes()) throw invalidOutput();
            if(input.activities().stream().mapToLong(a->a.citedSegmentIds().size()).sum()>100) throw invalidOutput();
            for(var activity:input.activities()) if(new HashSet<>(activity.citedSegmentIds()).size()!=activity.citedSegmentIds().size()
                    || !allowed.keySet().containsAll(activity.citedSegmentIds())) throw invalidOutput();
            if(input.costVnd()>jobs.maxCost) throw invalidOutput();
            UUID plan=jobs.jdbc.sql("select id from lesson_plans where session_id=? for update").param(c.sessionId()).query(UUID.class).optional().orElse(null);
            if(plan==null) {
                plan=jobs.ids.generateId();
                jobs.jdbc.sql("insert into lesson_plans(id,class_id,session_id) values (?,?,?)").params(plan,c.classId(),c.sessionId()).update();
            }
            UUID version=jobs.ids.generateId();
            jobs.jdbc.sql("""
                insert into plan_versions(id,plan_id,class_id,version,context_id,origin,status,title,goal,created_by)
                select ?,?,?,coalesce(max(version),0)+1,?,'AI','DRAFT',?,?,? from plan_versions where plan_id=?
                """).params(version,plan,c.classId(),c.id(),input.title(),input.goal(),row.tutor(),plan).update();
            // Dependencies cover every source handed to the provider, even if it was not cited.
            for(var source:c.sources()) jobs.jdbc.sql("insert into plan_dependencies(plan_version_id,material_version_id,class_id,source_epoch) values (?,?,?,?)")
                    .params(version,source.materialVersionId(),c.classId(),source.accessEpoch()).update();
            int ordinal=0;
            for(var activity:input.activities()) {
                UUID activityId=jobs.ids.generateId();
                jobs.jdbc.sql("insert into plan_activities(id,plan_version_id,class_id,ordinal,kind,content,minutes) values (?,?,?,?,?,?,?)")
                        .params(activityId,version,c.classId(),++ordinal,activity.kind(),activity.content(),activity.minutes()).update();
                for(UUID segmentId:activity.citedSegmentIds()) {
                    var segment=allowed.get(segmentId);
                    String text=segment.text(); int end=text.offsetByCodePoints(0,Math.min(2000,text.codePointCount(0,text.length())));
                    jobs.jdbc.sql("""
                        insert into plan_citations(id,plan_version_id,material_version_id,class_id,segment_id,activity_id,cited_excerpt)
                        values (?,?,?,?,?,?,?)
                        """).params(jobs.ids.generateId(),version,segment.materialVersionId(),c.classId(),segmentId,activityId,text.substring(0,end)).update();
                }
            }
            plans.bump(plan); plans.event("draft.created",actor,plans.find(version));
            jobs.accounting.settle(id,row.token(),input.providerRequestId(),input.costVnd(),true);
            jobs.jdbc.sql("update ai_jobs set state='COMPLETED',result_plan_version_id=?,lease_until=null where id=?").params(version,id).update();
            jobs.outbox.publish("AI_JOB",id,"AI_JOB_ENDED",Map.of("state","COMPLETED","planVersionId",version),"ai-ended:"+id);
            jobs.receipts.succeed(receipt.id(),"AI_JOB",id);
        });
    }
    @Override public void fail(UUID id,Failure input) {
        jobs.tx.executeWithoutResult(s->{
            var seen=jobs.find(id,false);
            // Failure carries no source content and must be able to settle after source revocation.
            var c=jobs.contexts.find(seen.context(),seen.view().classId());
            jobs.contexts.classes.lockResultSession(c.sessionId()); jobs.policy(true);
            var row=jobs.find(id,true); fence(row,input.fencingToken());
            if(!jobs.now().isBefore(row.view().deadlineAt())) throw PreparationContexts.conflict("TASK_CLOSED");
            var receipt=receipt(row,"FAIL_PLAN_DRAFT",input); if(receipt.replay()) return;
            running(row,input.fencingToken());
            jobs.accounting.settle(id,row.token(),input.providerRequestId(),input.costVnd(),false);
            jobs.finish(row,"FAILED",input.code());
            jobs.receipts.succeed(receipt.id(),"AI_JOB",id);
        });
    }
    private CommandReceipts.Receipt receipt(AiJobs.Row row,String type,Object input) {
        return jobs.receipts.begin(row.tutor(),type,row.view().id()+":"+row.token(),input);
    }
    @Override public int sweep() {
        var due=jobs.jdbc.sql("""
            select id from ai_jobs where state in ('QUEUED','RUNNING') and
              (deadline_at<=? or state='RUNNING' and lease_until<=?) order by deadline_at,id limit 100
            """).params(AiJobs.at(jobs.now()),AiJobs.at(jobs.now())).query(UUID.class).list();
        int changed=0;
        for(UUID id:due) if(terminate(id,"TIMED_OUT","PROVIDER_TIMEOUT")) changed++;
        return changed;
    }
    private boolean terminate(UUID id,String state,String code) {
        return Boolean.TRUE.equals(jobs.tx.execute(s->{
            var seen=jobs.find(id,false); var c=jobs.contexts.find(seen.context(),seen.view().classId());
            jobs.contexts.classes.lockResultSession(c.sessionId()); jobs.policy(true); var row=jobs.find(id,true);
            if(!Set.of("QUEUED","RUNNING").contains(row.view().state())) return false;
            // A heartbeat may have extended the lease while the sweeper waited on class/policy.
            if(state.equals("TIMED_OUT") && jobs.now().isBefore(row.view().deadlineAt())
                    && (row.lease()==null || jobs.now().isBefore(row.lease()))) return false;
            jobs.finish(row,state,code); return true;
        }));
    }
    private PreparationContexts.Context lockContext(AiJobs.Row row,Actor actor) {
        var c=jobs.contexts.find(row.context(),row.view().classId());
        jobs.contexts.tutor(actor,c.classId(),true); var session=jobs.contexts.session(actor,c.classId(),c.sessionId());
        jobs.contexts.check(actor,c,MaterialAccess.Capability.USE_AI); jobs.contexts.goal(c);
        jobs.contexts.current(c,session);
        try { jobs.checkBase(c,row.base(),row.revision()); }
        catch(ApiException stale) {
            if(stale.status()==HttpStatus.PRECONDITION_FAILED) throw PreparationContexts.conflict("TASK_CLOSED");
            throw stale;
        }
        return c;
    }
    private Context payload(PreparationContexts.Context c,Actor actor) {
        var classroom=jobs.contexts.classes.readClass(actor,c.classId());
        var filter=privacy.filter(classroom);
        var sources=new ArrayList<Segment>();
        for(var source:PreparationContexts.sorted(c.sources())) {
            if(sources.size()==200) break;
            for(var segment:segments.usable(source.materialVersionId(),source.accessEpoch(),200-sources.size()))
                sources.add(new Segment(source.materialVersionId(),segment.id(),PlanningPrivacy.bounded(filter.apply(segment.locator()),300),
                        PlanningPrivacy.bounded(filter.apply(segment.text()),20000)));
        }
        if(sources.isEmpty()) throw PreparationContexts.conflict("SOURCE_REVOKED");
        var summaries=jobs.jdbc.sql("select summary from context_logs where context_id=? order by confirmed_at desc,log_version_id limit 10")
                .param(c.id()).query(String.class).list();
        return new Context(PlanningPrivacy.bounded(filter.apply(c.topic()),2000),8,"MATH",c.durationMinutes(),
                PlanningPrivacy.bounded(filter.apply(jobs.contexts.goal(c)),2000),
                summaries.stream().map(text->PlanningPrivacy.bounded(filter.apply(text),5000)).toList(),sources);
    }
    private void running(AiJobs.Row row,long token) {
        fence(row,token);
        if(!row.view().state().equals("RUNNING") || row.lease()==null || !jobs.now().isBefore(row.lease())
                || !jobs.now().isBefore(row.view().deadlineAt())) throw PreparationContexts.conflict("TASK_CLOSED");
    }
    private void fence(AiJobs.Row row,long token) { if(row.token()!=token) throw PreparationContexts.conflict("STALE_FENCING"); }
    private Instant lease(Instant deadline) { var until=jobs.now().plusSeconds(30); return until.isBefore(deadline)?until:deadline; }
    private static ApiException invalidOutput() { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_OUTPUT","Kết quả AI không hợp lệ."); }
}
