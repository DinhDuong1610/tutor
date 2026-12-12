package com.tutorbridge.classes.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.CommandReceipts;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Outbox;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
public class ClassLifecycleService {
    public record SessionResult(UUID id, UUID classId, long revision, String scheduleState, String resultState,
            MatchingRunService.Window during, UUID makeupForId) {}
    public record EndResult(UUID classId, String state, Instant endedAt, long classRevision,
            int cancelledFutureSessions, Instant readUntil, boolean aiAllowed) {}
    private final JdbcClient jdbc;
    private final ClassCommands commands;
    private final ScheduleChangeRepository schedules;
    private final CommandReceipts receipts;
    private final Outbox outbox;
    private final Clock clock;
    ClassLifecycleService(JdbcClient jdbc, ClassCommands commands, ScheduleChangeRepository schedules,
            CommandReceipts receipts, Outbox outbox, Clock clock) {
        this.jdbc=jdbc; this.commands=commands; this.schedules=schedules; this.receipts=receipts; this.outbox=outbox; this.clock=clock;
    }
    public Receipted<SessionResult> cancel(Actor actor, UUID sessionId, IdempotencyKey key,
            WritePrecondition.Expected expected, String reason) {
        return commands.write(() -> {
            UUID classId=jdbc.sql("select class_id from lesson_sessions where id=?").param(sessionId)
                    .query(UUID.class).optional().orElseThrow(ClassCommands::missing);
            var c=commands.authorize(actor,classId,true);
            var s=schedules.session(classId,sessionId,true).orElseThrow(ClassCommands::missing);
            lockRequests(classId,sessionId);
            commands.resources(c); commands.lockActor(actor,c);
            var receipt=receipts.begin(actor.accountId(),"CANCEL_FUTURE_SESSION",key.value(),
                    Map.of("sessionId",sessionId,"revision",expected.version(),"reason",reason));
            if (receipt.replay()) return new Receipted<>(sessionResult(sessionId),receipt.id());
            ClassCommands.version(s.revision(),expected.version()); ClassCommands.active(c);
            Instant now=clock.instant();
            if (!s.start().isAfter(now) || !"SCHEDULED".equals(s.state())) throw ClassCommands.conflict("SESSION_NOT_FUTURE");
            cancelRow(sessionId,reason,now);
            invalidate(classId,sessionId,actor.accountId(),"SESSION_CANCELLED",now);
            publish("SESSION",sessionId,"SESSION_CANCELLED",classId,actor.accountId(),s.revision()+1,now);
            if (!s.start().isAfter(clock.instant())) throw ClassCommands.conflict("SESSION_NOT_FUTURE");
            receipts.succeed(receipt.id(),"SESSION",sessionId);
            return new Receipted<>(sessionResult(sessionId),receipt.id());
        });
    }
    public Receipted<EndResult> end(Actor actor, UUID classId, IdempotencyKey key,
            WritePrecondition.Expected expected, String reason) {
        return commands.write(() -> {
            var c=commands.authorize(actor,classId,true);
            jdbc.sql("select id from lesson_sessions where class_id=? order by id for update").param(classId).query(UUID.class).list();
            lockRequests(classId,null);
            commands.resources(c); commands.lockActor(actor,c);
            var receipt=receipts.begin(actor.accountId(),"END_CLASS",key.value(),
                    Map.of("classId",classId,"revision",expected.version(),"reason",reason));
            if (receipt.replay()) return new Receipted<>(endResult(classId),receipt.id());
            ClassCommands.version(c.revision(),expected.version()); ClassCommands.active(c);
            Instant now=clock.instant();
            List<UUID> future=jdbc.sql("select id from lesson_sessions where class_id=? and state='SCHEDULED' and lower(during)>? order by id")
                    .params(classId,Timestamp.from(now)).query(UUID.class).list();
            for (UUID id:future) cancelRow(id,reason,now);
            invalidate(classId,null,actor.accountId(),"CLASS_ENDED",now);
            jdbc.sql("update classes set status='ENDED',ended_at=?,revision=revision+1 where id=?")
                    .params(Timestamp.from(now),classId).update();
            jdbc.sql("""
                    insert into class_end_records(class_id,actor_id,reason,ended_at,ended_revision,command_id,cancelled_future_sessions)
                    values (?,?,?,?,?,?,?)
                    """).params(classId,actor.accountId(),reason,Timestamp.from(now),c.revision()+1,receipt.id(),future.size()).update();
            for (String type:List.of("CLASS_ENDED","class.ended.learning","class.ended.materials")) {
                publish("CLASS",classId,type,classId,actor.accountId(),c.revision()+1,now);
            }
            receipts.succeed(receipt.id(),"CLASS",classId);
            return new Receipted<>(endResult(classId),receipt.id());
        });
    }
    private void cancelRow(UUID id, String reason, Instant now) {
        jdbc.sql("""
                update lesson_sessions set state='CANCELLED',result_state='CANCELLED',result_occurred_at=?,
                    cancellation_reason=?,revision=revision+1 where id=?
                """).params(Timestamp.from(now),reason,id).update();
    }
    private void lockRequests(UUID classId, UUID session) {
        jdbc.sql("select id from schedule_change_requests where class_id=?"
                +(session==null ? "" : " and original_session_id=?")+" order by id for update")
                .params(session==null ? new Object[]{classId} : new Object[]{classId,session}).query(UUID.class).list();
    }
    private void invalidate(UUID classId, UUID session, UUID actor, String code, Instant now) {
        jdbc.sql("""
                update schedule_change_requests set state='NOT_APPLICABLE',failure_code=?,revision=revision+1,
                    responded_by=?,responded_at=? where class_id=? and state='PENDING'
                """+(session==null ? "" : " and original_session_id=?"))
                .params(session==null ? new Object[]{code,actor,Timestamp.from(now),classId}
                        : new Object[]{code,actor,Timestamp.from(now),classId,session}).update();
    }
    private SessionResult sessionResult(UUID id) {
        return jdbc.sql("""
                select id,class_id,revision,state,result_state,lower(during) as start,upper(during) as end,makeup_for_id
                from lesson_sessions where id=?
                """).param(id).query((rs,n) -> new SessionResult(rs.getObject("id",UUID.class),rs.getObject("class_id",UUID.class),
                        rs.getLong("revision"),rs.getString("state"),rs.getString("result_state"),
                        new MatchingRunService.Window(rs.getTimestamp("start").toInstant(),rs.getTimestamp("end").toInstant()),
                        rs.getObject("makeup_for_id",UUID.class))).single();
    }
    private EndResult endResult(UUID id) {
        return jdbc.sql("select ended_at,ended_revision,cancelled_future_sessions from class_end_records where class_id=?")
                .param(id).query((rs,n) -> {
                    Instant at=rs.getTimestamp("ended_at").toInstant();
                    return new EndResult(id,"ENDED",at,rs.getLong("ended_revision"),rs.getInt("cancelled_future_sessions"),
                            at.plus(Duration.ofDays(90)),false);
                }).single();
    }
    private void publish(String aggregate, UUID id, String type, UUID classId, UUID actor, long revision, Instant now) {
        var payload=new java.util.LinkedHashMap<String,Object>();
        payload.put("classId",classId); payload.put("actorId",actor); payload.put("revision",revision); payload.put("occurredAt",now);
        if (type.equals("CLASS_ENDED") || type.startsWith("class.ended.")) payload.put("endedAt",now);
        outbox.publish(aggregate,id,type,payload,type+":"+id+":"+revision);
    }
}
