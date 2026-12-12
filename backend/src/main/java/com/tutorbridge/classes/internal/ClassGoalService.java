package com.tutorbridge.classes.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.CommandReceipts;
import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.IdempotencyKey;
import com.tutorbridge.platform.api.Outbox;
import com.tutorbridge.platform.api.Page;
import com.tutorbridge.platform.api.Receipted;
import com.tutorbridge.platform.api.WritePrecondition;
import java.sql.Timestamp;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.util.IdGenerator;

@Service
public class ClassGoalService {
    public record Goal(UUID id, UUID classId, int version, UUID proposedBy, Instant parentApprovedAt,
            Instant tutorApprovedAt, String goal, String status) {}
    public record Written(Goal goal, long classRevision) {}
    private final JdbcClient jdbc;
    private final ClassCommands commands;
    private final CommandReceipts receipts;
    private final Outbox outbox;
    private final IdGenerator ids;
    private final Clock clock;
    ClassGoalService(JdbcClient jdbc, ClassCommands commands, CommandReceipts receipts, Outbox outbox, IdGenerator ids, Clock clock) {
        this.jdbc=jdbc; this.commands=commands; this.receipts=receipts; this.outbox=outbox; this.ids=ids; this.clock=clock;
    }
    public Page<Goal> list(Actor actor, UUID classId, String cursor, Integer limit) {
        commands.authorize(actor,classId,false);
        int size=Page.limit(limit); Cursor after=Cursor.decode(cursor);
        var rows=jdbc.sql("""
                select * from class_goal_versions where class_id=? and version<? order by version desc limit ?
                """).params(classId,after==null ? Long.MAX_VALUE : after.at().getEpochSecond(),size+1).query(Goal.class).list();
        // The integer version is the stable key; Cursor's timestamp slot encodes it losslessly.
        return Page.of(rows,size,g -> new Cursor(Instant.ofEpochSecond(g.version()),g.id()));
    }
    public boolean mayRead(Actor actor, UUID id) {
        UUID classId=jdbc.sql("select class_id from class_goal_versions where id=?").param(id).query(UUID.class).optional().orElse(null);
        if (classId==null) return false;
        try { commands.authorize(actor,classId,false); return true; }
        catch (com.tutorbridge.platform.api.ApiException e) { return false; }
    }
    public Receipted<Written> propose(Actor actor, UUID classId, IdempotencyKey key,
            WritePrecondition.Expected expected, String goal) {
        if (goal==null || goal.strip().length()<20 || goal.length()>2000) {
            throw new com.tutorbridge.platform.api.ApiException(org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT,
                    "VALIDATION_FAILED","Mục tiêu cần từ 20 đến 2000 ký tự có nội dung.");
        }
        return commands.write(() -> {
            var c=commands.authorize(actor,classId,true); commands.lockActor(actor,c);
            var receipt=receipts.begin(actor.accountId(),"PROPOSE_CLASS_GOAL",key.value(),
                    Map.of("classId",classId,"revision",expected.version(),"goal",goal));
            if (receipt.replay()) return new Receipted<>(new Written(find(classId,receipt.resultId()),c.revision()),receipt.id());
            ClassCommands.version(c.revision(),expected.version()); ClassCommands.active(c);
            UUID id=ids.generateId(); Instant at=clock.instant();
            jdbc.sql("""
                    insert into class_goal_versions(id,class_id,version,goal,status,proposed_by,parent_approved_at,tutor_approved_at)
                    select ?,?,coalesce(max(version),0)+1,?,'PROPOSED',?,?,? from class_goal_versions where class_id=?
                    """).params(id,classId,goal,actor.accountId(),actor.role()==Actor.Role.PARENT ? Timestamp.from(at) : null,
                            actor.role()==Actor.Role.TUTOR ? Timestamp.from(at) : null,classId).update();
            changed(classId,id,actor,c.revision()+1,"CLASS_GOAL_PROPOSED");
            receipts.succeed(receipt.id(),"CLASS_GOAL",id);
            return new Receipted<>(new Written(find(classId,id),c.revision()+1),receipt.id());
        });
    }
    public Receipted<Written> decide(Actor actor, UUID classId, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, String decision) {
        if (!"APPROVE".equals(decision) && !"REJECT".equals(decision)) {
            throw new com.tutorbridge.platform.api.ApiException(org.springframework.http.HttpStatus.UNPROCESSABLE_CONTENT,
                    "VALIDATION_FAILED","Quyết định không hợp lệ.");
        }
        return commands.write(() -> {
            var c=commands.authorize(actor,classId,true);
            Goal g=find(classId,id); commands.lockActor(actor,c);
            var receipt=receipts.begin(actor.accountId(),"DECIDE_CLASS_GOAL",key.value(),
                    Map.of("classId",classId,"goalId",id,"revision",expected.version(),"decision",decision));
            if (receipt.replay()) return new Receipted<>(new Written(g,c.revision()),receipt.id());
            ClassCommands.version(c.revision(),expected.version()); ClassCommands.active(c);
            if (!"PROPOSED".equals(g.status())) throw ClassCommands.conflict("GOAL_NOT_PROPOSED");
            if ((actor.role()==Actor.Role.PARENT ? g.parentApprovedAt() : g.tutorApprovedAt())!=null) {
                throw ClassCommands.conflict("GOAL_ALREADY_DECIDED");
            }
            String event="CLASS_GOAL_REJECTED";
            if ("REJECT".equals(decision)) {
                jdbc.sql("update class_goal_versions set status='REJECTED' where id=?").param(id).update();
            } else {
                String column=actor.role()==Actor.Role.PARENT ? "parent_approved_at" : "tutor_approved_at";
                jdbc.sql("update class_goal_versions set "+column+"=? where id=?").params(Timestamp.from(clock.instant()),id).update();
                jdbc.sql("update class_goal_versions set status='SUPERSEDED' where class_id=? and status='EFFECTIVE'").param(classId).update();
                jdbc.sql("update class_goal_versions set status='EFFECTIVE' where id=? and parent_approved_at is not null and tutor_approved_at is not null").param(id).update();
                event="CLASS_GOAL_EFFECTIVE";
            }
            changed(classId,id,actor,c.revision()+1,event);
            receipts.succeed(receipt.id(),"CLASS_GOAL",id);
            return new Receipted<>(new Written(find(classId,id),c.revision()+1),receipt.id());
        });
    }
    private Goal find(UUID classId, UUID id) {
        return jdbc.sql("select * from class_goal_versions where class_id=? and id=?").params(classId,id)
                .query(Goal.class).optional().orElseThrow(ClassCommands::missing);
    }
    private void changed(UUID classId, UUID id, Actor actor, long revision, String type) {
        jdbc.sql("update classes set revision=revision+1 where id=?").param(classId).update();
        outbox.publish("CLASS_GOAL",id,type,Map.of("classId",classId,"actorId",actor.accountId(),"revision",revision),type+":"+id);
    }
}
