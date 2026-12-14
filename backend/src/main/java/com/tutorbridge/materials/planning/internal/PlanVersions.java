package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.materials.access.api.MaterialAccess;
import com.tutorbridge.materials.source.api.SourceSegments;
import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.materials.source.api.SourceOwners;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/** Class/session locks serialize draft changes with worker completion and publication. */
@Service
public class PlanVersions {
    public record Activity(@Min(1) int ordinal,@NotNull @Pattern(regexp="REVIEW|DISCOVERY|PRACTICE|APPLICATION|SUMMARY") String kind,
            @NotNull @Size(min=1,max=20000) String content,@NotNull @Min(0) @Max(120) Integer minutes) {}
    public record Citation(@NotNull UUID materialVersionId,@NotNull UUID segmentId,@NotNull @Size(max=200) String materialTitle,
            @NotNull @Size(max=300) String locator,@NotNull @Size(max=2000) String excerpt,
            @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.NON_NULL) @Min(1) Integer activityOrdinal) {}
    public record Input(UUID contextId,UUID baseVersionId,@NotBlank @Size(max=200) String title,@NotBlank @Size(max=2000) String goal,
            @NotNull @Size(min=1,max=50) List<@Valid Activity> activities,@NotNull @Size(max=20000) String homework,
            @NotNull @Size(max=20000) String privateDraftAnswer,@NotNull @Size(max=100) List<@Valid Citation> citations) {}
    public record Draft(UUID id,UUID planId,UUID classId,UUID sessionId,UUID contextId,long revision,long planRevision,int version,
            String state,String origin,String title,String goal,List<Activity> activities,String homework,String privateDraftAnswer,
            List<Citation> citations,List<String> warnings) {}
    record Row(UUID id,UUID plan,UUID classId,UUID session,UUID context,long revision,long planRevision,int version,
            String state,String origin,String title,String goal,String homework,Instant created) {}
    final JdbcClient jdbc;
    final PreparationContexts contexts;
    final TransactionOperations tx;
    final CommandReceipts receipts;
    final Outbox outbox;
    final Clock clock;
    private final SourceVersions sources;
    private final SourceSegments segments;
    private final MaterialAccess access;
    private final SourceOwners owners;
    private final IdGenerator ids;
    public PlanVersions(JdbcClient jdbc,PreparationContexts contexts,TransactionOperations tx,CommandReceipts receipts,
            Outbox outbox,Clock clock,SourceVersions sources,SourceSegments segments,MaterialAccess access,SourceOwners owners,IdGenerator ids) {
        this.jdbc=jdbc; this.contexts=contexts; this.tx=tx; this.receipts=receipts; this.outbox=outbox; this.clock=clock;
        this.sources=sources; this.segments=segments; this.access=access; this.owners=owners; this.ids=ids;
    }
    public Draft get(Actor actor,UUID id) {
        return tx.execute(s->{var r=find(id); contexts.tutor(actor,r.classId(),true); return visible(actor,find(id));});
    }
    public Page<Draft> list(Actor actor,UUID classId,UUID session,String cursor,Integer limit) {
        return tx.execute(s->{
            contexts.tutor(actor,classId,true); readSession(actor,classId,session);
            int size=Page.limit(limit); var after=Cursor.decode(cursor);
            var rows=jdbc.sql("""
                select v.id from plan_versions v join lesson_plans p on p.id=v.plan_id
                where p.class_id=:class and p.session_id=:session
                  and (cast(:at as timestamptz) is null or (v.created_at,v.id)<(cast(:at as timestamptz),cast(:id as uuid)))
                order by v.created_at desc,v.id desc limit :limit
                """).param("class",classId).param("session",session).param("at",after==null?null:after.at().atOffset(ZoneOffset.UTC))
                .param("id",after==null?null:after.id()).param("limit",size+1).query(UUID.class).list();
            var page=Page.of(rows.stream().map(this::find).toList(),size,r->new Cursor(r.created(),r.id()));
            var items=new ArrayList<Draft>(page.items().size());
            for(var row:page.items()) {
                try {
                    items.add(visible(actor,row));
                } catch(ApiException ex) {
                    if(!isSourceRevoked(ex)) throw ex;
                    // MaterialAccess.lockAndCheck is MANDATORY and marks the shared transaction rollback-only on failure;
                    // mark local rollback-only so this read-only list releases locks cleanly without UnexpectedRollbackException.
                    s.setRollbackOnly();
                }
            }
            return new Page<>(List.copyOf(items),page.nextCursor());
        });
    }
    private static boolean isSourceRevoked(ApiException ex) {
        return ex.status()==HttpStatus.CONFLICT && "SOURCE_REVOKED".equals(ex.code());
    }
    public Receipted<Draft> create(Actor actor,UUID classId,UUID session,IdempotencyKey key,Input input) {
        return tx.execute(s->{
            contexts.tutor(actor,classId,true); readSession(actor,classId,session);
            var receipt=receipts.begin(actor.accountId(),"CREATE_PLAN_VERSION",key.value(),Map.of("classId",classId,"sessionId",session,"input",input));
            if(receipt.replay()) return new Receipted<>(visible(actor,find(receipt.resultId())),receipt.id());
            contexts.session(actor,classId,session);
            UUID plan=jdbc.sql("select id from lesson_plans where session_id=?").param(session).query(UUID.class).optional().orElse(null);
            var deps=dependencies(actor,classId,session,input,null);
            if(plan==null) {
                plan=ids.generateId(); jdbc.sql("insert into lesson_plans(id,class_id,session_id) values (?,?,?)").params(plan,classId,session).update();
            }
            UUID id=ids.generateId();
            String origin=input.baseVersionId()==null || find(input.baseVersionId()).origin().equals("MANUAL")?"MANUAL":"MIXED";
            jdbc.sql("""
                insert into plan_versions(id,plan_id,class_id,version,context_id,origin,status,title,goal,homework,created_by)
                select ?,?,?,coalesce(max(version),0)+1,?,?,'DRAFT',?,?,?,? from plan_versions where plan_id=?
                """).params(id,plan,classId,input.contextId(),origin,input.title(),input.goal(),input.homework(),actor.accountId(),plan).update();
            content(id,classId,input,deps); bump(plan);
            event("draft.created",actor,find(id));
            receipts.succeed(receipt.id(),"PLAN_VERSION",id);
            return new Receipted<>(visible(actor,find(id)),receipt.id());
        });
    }
    public Receipted<Draft> update(Actor actor,UUID id,IdempotencyKey key,WritePrecondition.Expected expected,Input input) {
        return tx.execute(s->{
            var old=find(id); contexts.tutor(actor,old.classId(),true); readSession(actor,old.classId(),old.session()); old=find(id);
            var receipt=receipts.begin(actor.accountId(),"UPDATE_PLAN_DRAFT",key.value(),Map.of("id",id,"revision",expected.version(),"input",input));
            if(receipt.replay()) return new Receipted<>(visible(actor,old),receipt.id());
            contexts.session(actor,old.classId(),old.session()); mutable(old,expected);
            if(!Objects.equals(old.context(),input.contextId())) throw invalid("PLAN_CONTEXT_IMMUTABLE");
            var deps=dependencies(actor,old.classId(),old.session(),input,old);
            jdbc.sql("delete from plan_citations where plan_version_id=?").param(id).update();
            jdbc.sql("delete from plan_activities where plan_version_id=?").param(id).update();
            jdbc.sql("delete from plan_dependencies where plan_version_id=?").param(id).update();
            jdbc.sql("delete from private_plan_answers where plan_version_id=?").param(id).update();
            jdbc.sql("""
                update plan_versions set title=?,goal=?,homework=?,revision=revision+1,warnings_resolved=false,
                    origin=case when origin='AI' then 'MIXED' else origin end where id=?
                """).params(input.title(),input.goal(),input.homework(),id).update();
            content(id,old.classId(),input,deps); bump(old.plan());
            receipts.succeed(receipt.id(),"PLAN_VERSION",id);
            return new Receipted<>(visible(actor,find(id)),receipt.id());
        });
    }
    Row find(UUID id) {
        return jdbc.sql("""
            select v.*,p.session_id,p.revision plan_revision from plan_versions v join lesson_plans p on p.id=v.plan_id where v.id=?
            """).param(id).query((r,n)->new Row(id,r.getObject("plan_id",UUID.class),r.getObject("class_id",UUID.class),
                    r.getObject("session_id",UUID.class),r.getObject("context_id",UUID.class),r.getLong("revision"),r.getLong("plan_revision"),
                    r.getInt("version"),r.getString("status"),r.getString("origin"),r.getString("title"),r.getString("goal"),
                    r.getString("homework"),r.getTimestamp("created_at").toInstant())).optional().orElseThrow(PreparationContexts::missing);
    }
    Map<UUID,Long> deps(UUID id) {
        var result=new TreeMap<UUID,Long>(Comparator.comparing(UUID::toString));
        jdbc.sql("select material_version_id,source_epoch from plan_dependencies where plan_version_id=? order by material_version_id")
                .param(id).query((r,n)->Map.entry(r.getObject(1,UUID.class),r.getLong(2))).list().forEach(e->result.put(e.getKey(),e.getValue()));
        return result;
    }
    void check(Actor actor,UUID classId,Map<UUID,Long> deps) {
        for(var entry:deps.entrySet()) {
            var source=sources.lock(actor,entry.getKey());
            if(!source.classroom().classId().equals(classId)) throw invalid("PLAN_SOURCE_CLASS_MISMATCH");
            access.lockAndCheck(actor,entry.getKey(),entry.getValue(),MaterialAccess.Capability.READ_DERIVATIVE);
        }
    }
    Draft visible(Actor actor,Row r) {
        var deps=deps(r.id()); check(actor,r.classId(),deps);
        var citations=citations(r,deps);
        String answer=jdbc.sql("select answer_text from private_plan_answers where plan_version_id=?").param(r.id()).query(String.class).optional().orElse("");
        return new Draft(r.id(),r.plan(),r.classId(),r.session(),r.context(),r.revision(),r.planRevision(),r.version(),r.state(),r.origin(),
                r.title(),r.goal(),activities(r.id()),r.homework(),answer,citations,List.of());
    }
    List<Citation> citations(Row r,Map<UUID,Long> deps) {
        var citations=new ArrayList<Citation>();
        var metadata=owners.of(deps.keySet());
        for(var c:jdbc.sql("""
            select c.material_version_id,c.segment_id,c.cited_excerpt,a.ordinal from plan_citations c
            left join plan_activities a on a.id=c.activity_id where c.plan_version_id=? order by c.id
            """).param(r.id()).query((rs,n)->new Citation(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),"","",rs.getString(3),
                    rs.getObject(4,Integer.class))).list()) {
            var seg=segment(c.materialVersionId(),deps.get(c.materialVersionId()),c.segmentId());
            var owner=metadata.get(c.materialVersionId());
            if(owner==null || !owner.classId().equals(r.classId())) throw invalid("PLAN_SOURCE_CLASS_MISMATCH");
            citations.add(new Citation(c.materialVersionId(),c.segmentId(),owner.title(),seg.locator(),c.excerpt(),c.activityOrdinal()));
        }
        return citations;
    }
    List<Activity> activities(UUID id) {
        return jdbc.sql("select ordinal,kind,content,minutes from plan_activities where plan_version_id=? order by ordinal")
                .param(id).query((r,n)->new Activity(r.getInt(1),r.getString(2),r.getString(3),r.getInt(4))).list();
    }
    void checkCitations(Row row) {
        var deps=deps(row.id());
        for(var c:jdbc.sql("select material_version_id,segment_id from plan_citations where plan_version_id=?").param(row.id())
                .query((r,n)->Map.entry(r.getObject(1,UUID.class),r.getObject(2,UUID.class))).list()) segment(c.getKey(),deps.get(c.getKey()),c.getValue());
    }
    private Map<UUID,Long> dependencies(Actor actor,UUID classId,UUID session,Input input,Row old) {
        var result=new TreeMap<UUID,Long>(Comparator.comparing(UUID::toString));
        if(old!=null) result.putAll(deps(old.id()));
        if(input.baseVersionId()!=null) {
            var base=find(input.baseVersionId());
            if(!base.classId().equals(classId) || !base.session().equals(session)) throw invalid("PLAN_BASE_INVALID");
            deps(base.id()).forEach((source,epoch)->merge(result,source,epoch));
        }
        if(input.contextId()!=null) {
            var context=contexts.find(input.contextId(),classId);
            if(!context.sessionId().equals(session)) throw invalid("PLAN_CONTEXT_INVALID");
            for(var source:context.sources()) merge(result,source.materialVersionId(),source.accessEpoch());
        }
        var sourceIds=new TreeSet<UUID>(Comparator.comparing(UUID::toString)); sourceIds.addAll(result.keySet());
        input.citations().forEach(c->sourceIds.add(c.materialVersionId()));
        if(sourceIds.size()>5) throw invalid("PLAN_SOURCE_LIMIT");
        var metadata=owners.of(sourceIds);
        for(UUID id:sourceIds) if(!metadata.containsKey(id) || !metadata.get(id).classId().equals(classId))
            throw invalid("PLAN_SOURCE_CLASS_MISMATCH");
        for(UUID sourceId:sourceIds) {
            var source=sources.lock(actor,sourceId);
            if(!source.classroom().classId().equals(classId)) throw invalid("PLAN_SOURCE_CLASS_MISMATCH");
            result.putIfAbsent(sourceId,source.epoch());
        }
        check(actor,classId,result);
        var ordinals=new HashSet<Integer>();
        for(var a:input.activities()) if(!ordinals.add(a.ordinal())) throw invalid("PLAN_ACTIVITY_INVALID");
        if(!ordinals.containsAll(java.util.stream.IntStream.rangeClosed(1,input.activities().size()).boxed().toList())) throw invalid("PLAN_ACTIVITY_INVALID");
        for(var c:input.citations()) {
            var seg=segment(c.materialVersionId(),result.get(c.materialVersionId()),c.segmentId());
            if(!seg.locator().equals(c.locator()) || !seg.text().contains(c.excerpt()) || c.activityOrdinal()!=null && !ordinals.contains(c.activityOrdinal()))
                throw invalid("PLAN_CITATION_INVALID");
        }
        return result;
    }
    private static void merge(Map<UUID,Long> result,UUID id,long epoch) {
        Long old=result.putIfAbsent(id,epoch);
        if(old!=null && old!=epoch) throw PreparationContexts.conflict("SOURCE_REVOKED");
    }
    private SourceSegments.Segment segment(UUID source,long epoch,UUID segment) {
        var found=segments.find(source,epoch,List.of(segment)).stream()
                .filter(s->s.id().equals(segment)).findFirst().orElseThrow(()->invalid("PLAN_CITATION_INVALID"));
        if(!found.usable()) throw invalid("SOURCE_SEGMENT_NOT_USABLE");
        return found;
    }
    private void content(UUID id,UUID classId,Input input,Map<UUID,Long> deps) {
        deps.forEach((source,epoch)->jdbc.sql("insert into plan_dependencies(plan_version_id,material_version_id,class_id,source_epoch) values (?,?,?,?)")
                .params(id,source,classId,epoch).update());
        var activities=new HashMap<Integer,UUID>();
        for(var a:input.activities()) {
            UUID aid=ids.generateId(); activities.put(a.ordinal(),aid);
            jdbc.sql("insert into plan_activities(id,plan_version_id,class_id,ordinal,kind,content,minutes) values (?,?,?,?,?,?,?)")
                    .params(aid,id,classId,a.ordinal(),a.kind(),a.content(),a.minutes()).update();
        }
        for(var c:input.citations()) jdbc.sql("""
            insert into plan_citations(id,plan_version_id,material_version_id,class_id,segment_id,activity_id,cited_excerpt) values (?,?,?,?,?,?,?)
            """).params(ids.generateId(),id,c.materialVersionId(),classId,c.segmentId(),c.activityOrdinal()==null?null:activities.get(c.activityOrdinal()),c.excerpt()).update();
        jdbc.sql("insert into private_plan_answers(plan_version_id,class_id,answer_text) values (?,?,?)").params(id,classId,input.privateDraftAnswer()).update();
    }
    void bump(UUID plan) { jdbc.sql("update lesson_plans set revision=revision+1 where id=?").param(plan).update(); }
    void mutable(Row r,WritePrecondition.Expected expected) {
        if(r.revision()!=expected.version()) throw WritePrecondition.stale();
        if(!r.state().equals("DRAFT")) throw PreparationContexts.conflict("PLAN_IMMUTABLE");
    }
    void readSession(Actor actor,UUID classId,UUID session) {
        if(!contexts.classes.readSession(actor,session).classroom().classId().equals(classId)) throw PreparationContexts.missing();
    }
    void event(String step,Actor actor,Row r) {
        String type="evaluation.plan."+step;
        outbox.publish("PLAN",r.plan(),type,Map.of("eventType","plan."+step,"actorPseudonym",pseudonym(actor.accountId()),
                "subjectPseudonym",pseudonym(r.plan()),"flowVersion","planning-v1","objectVersion",r.id()+":"+r.revision(),
                "outcomeCode",r.state(),"occurredAt",clock.instant()),type+":"+r.id()+":"+r.revision());
    }
    private static String pseudonym(UUID id) {
        try { return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                .digest(("planning-v1:"+id).getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
        catch(java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
    static ApiException invalid(String code) { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,code,"Bài soạn hoặc trích dẫn không hợp lệ."); }
}
