package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.classes.api.ClassGoals;
import com.tutorbridge.materials.access.api.MaterialAccess;
import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.time.Duration;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/** TX10: class -> session -> sorted sources -> snapshot/receipt. */
@Service
public class PreparationContexts {
    public record Source(@NotNull UUID materialVersionId,@Min(1) long accessEpoch) {}
    public record Input(@NotNull UUID sessionId,@NotNull UUID goalVersionId,@NotBlank @Size(max=500) String topic,
            @NotNull @Size(max=5) List<@Valid Source> sources,
            @NotNull @Size(max=100) List<@NotNull UUID> eligibleLogVersionIds,@NotBlank @Size(max=100) String configVersion) {}
    public record Context(UUID id,UUID classId,UUID sessionId,UUID goalVersionId,int durationMinutes,String topic,
            List<Source> sources,List<UUID> eligibleLogVersionIds,String configVersion) {}
    final JdbcClient jdbc;
    final ClassAccess classes;
    private final ClassGoals goals;
    private final SourceVersions versions;
    private final MaterialAccess access;
    private final PlanningLogSnapshots logs;
    private final TransactionOperations tx;
    private final CommandReceipts receipts;
    private final Outbox outbox;
    private final IdGenerator ids;
    public PreparationContexts(JdbcClient jdbc,ClassAccess classes,ClassGoals goals,SourceVersions versions,MaterialAccess access,
            PlanningLogSnapshots logs,TransactionOperations tx,CommandReceipts receipts,Outbox outbox,IdGenerator ids) {
        this.jdbc=jdbc; this.classes=classes; this.goals=goals; this.versions=versions; this.access=access;
        this.logs=logs; this.tx=tx; this.receipts=receipts; this.outbox=outbox; this.ids=ids;
    }
    public Receipted<Context> create(Actor actor,UUID classId,IdempotencyKey key,Input input) {
        return tx.execute(s->{
            tutor(actor,classId,true); session(actor,classId,input.sessionId());
            var receipt=receipts.begin(actor.accountId(),"CREATE_CONTEXT",key.value(),Map.of("classId",classId,"input",input));
            if(receipt.replay()) {
                Context prior=find(receipt.resultId(),classId); check(actor,prior,MaterialAccess.Capability.READ_DERIVATIVE);
                return new Receipted<>(prior,receipt.id());
            }
            var goal=goals.effective(classId).orElseThrow(PreparationContexts::invalid);
            if(!goal.versionId().equals(input.goalVersionId())) throw invalid();
            if(input.sources().stream().map(Source::materialVersionId).distinct().count()!=input.sources().size()) throw invalid();
            var c=new Context(ids.generateId(),classId,input.sessionId(),goal.versionId(),
                    duration(session(actor,classId,input.sessionId())),input.topic(),input.sources(),input.eligibleLogVersionIds(),input.configVersion());
            check(actor,c,MaterialAccess.Capability.READ_DERIVATIVE);
            jdbc.sql("""
                insert into preparation_contexts(id,class_id,session_id,goal_version_id,duration_minutes,topic,config_version,created_by)
                values (?,?,?,?,?,?,?,?)
                """).params(c.id(),classId,c.sessionId(),c.goalVersionId(),c.durationMinutes(),c.topic(),c.configVersion(),actor.accountId()).update();
            for(var source:sorted(c.sources())) jdbc.sql("insert into context_sources(context_id,material_version_id,class_id,source_epoch) values (?,?,?,?)")
                    .params(c.id(),source.materialVersionId(),classId,source.accessEpoch()).update();
            logs.capture(c.id(),classId,c.eligibleLogVersionIds());
            outbox.publish("CONTEXT",c.id(),"PREPARATION_CONTEXT_CREATED",Map.of("classId",classId),"context:"+c.id());
            receipts.succeed(receipt.id(),"PREPARATION_CONTEXT",c.id());
            return new Receipted<>(find(c.id(),classId),receipt.id());
        });
    }
    Context find(UUID id,UUID classId) {
        return jdbc.sql("select * from preparation_contexts where id=? and class_id=?").params(id,classId)
            .query((rs,n)->new Context(id,classId,rs.getObject("session_id",UUID.class),rs.getObject("goal_version_id",UUID.class),
                    rs.getInt("duration_minutes"),rs.getString("topic"),
                    jdbc.sql("select material_version_id,source_epoch from context_sources where context_id=? order by material_version_id")
                        .param(id).query((r,i)->new Source(r.getObject(1,UUID.class),r.getLong(2))).list(),
                    jdbc.sql("select log_version_id from context_logs where context_id=? order by log_version_id").param(id).query(UUID.class).list(),
                    rs.getString("config_version"))).optional().orElseThrow(PreparationContexts::missing);
    }
    void check(Actor actor,Context c,MaterialAccess.Capability capability) {
        for(var source:sorted(c.sources())) {
            var v=versions.lock(actor,source.materialVersionId());
            if(!v.classroom().classId().equals(c.classId())) throw invalid();
            access.lockAndCheck(actor,source.materialVersionId(),source.accessEpoch(),capability);
        }
    }
    String goal(Context c) {
        // The goal port only exposes EFFECTIVE versions. Reject a superseded context instead of
        // silently substituting the new goal. A durable text snapshot needs an S0-assigned migration.
        var goal=goals.effective(c.classId()).orElseThrow(()->conflict("CONTEXT_GOAL_CHANGED"));
        if(!goal.versionId().equals(c.goalVersionId())) throw conflict("CONTEXT_GOAL_CHANGED");
        return goal.text();
    }
    void current(Context c,ClassAccess.SessionInfo session) {
        if(duration(session)!=c.durationMinutes()) throw conflict("CONTEXT_SESSION_CHANGED");
        if(c.eligibleLogVersionIds().isEmpty()) return;
        var current=jdbc.sql("""
            select p.log_version_id from planning_log_projections p join context_logs l on l.log_version_id=p.log_version_id
            where l.context_id=? and p.class_id=? and p.confirmed_at=l.confirmed_at and p.summary=l.summary
              and (p.withdrawn_at is null or p.confirmed_at>p.withdrawn_at)
            order by p.log_version_id for share of p
            """).params(c.id(),c.classId()).query(UUID.class).list();
        if(current.size()!=c.eligibleLogVersionIds().size()) throw conflict("CONTEXT_LOG_CHANGED");
    }
    ClassAccess.ClassInfo tutor(Actor actor,UUID classId,boolean lock) {
        if(actor.role()!=Actor.Role.TUTOR) throw missing();
        return lock?classes.lockClass(actor,classId):classes.readClass(actor,classId);
    }
    ClassAccess.SessionInfo session(Actor actor,UUID classId,UUID sessionId) {
        var session=classes.lockSession(actor,sessionId);
        if(!session.classroom().classId().equals(classId)) throw missing();
        active(session.classroom());
        if(!session.scheduleState().equals("SCHEDULED")) throw conflict("SESSION_NOT_SCHEDULED");
        return session;
    }
    static void active(ClassAccess.ClassInfo c) {
        if(!Set.of("WAITING","ACTIVE").contains(c.status())) throw conflict("CLASS_NOT_ACTIVE");
    }
    static List<Source> sorted(List<Source> sources) {
        return sources.stream().sorted(Comparator.comparing(s->s.materialVersionId().toString())).toList();
    }
    private static int duration(ClassAccess.SessionInfo s) { return Math.toIntExact(Duration.between(s.plannedStart(),s.plannedEnd()).toMinutes()); }
    static ApiException invalid() { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"CONTEXT_INVALID","Bối cảnh hoặc phiên bản mục tiêu không hợp lệ."); }
    static ApiException conflict(String code) { return new ApiException(HttpStatus.CONFLICT,code,"Bối cảnh hoặc tác vụ không còn hợp lệ."); }
    static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"PLAN_NOT_FOUND","Không tìm thấy bối cảnh hoặc tác vụ."); }
}
