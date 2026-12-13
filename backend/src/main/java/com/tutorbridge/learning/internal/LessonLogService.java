package com.tutorbridge.learning.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.classes.api.ClassAccess.SessionInfo;
import com.tutorbridge.learning.api.LessonLogData.*;
import com.tutorbridge.platform.api.*;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.transaction.support.TransactionCallback;
import org.springframework.dao.ConcurrencyFailureException;
import org.springframework.util.IdGenerator;

/** TX21–23: class → session → head → version → decision. No external I/O in these transactions. */
@Service
public class LessonLogService {
    public record Tagged<T>(T value, long revision) {}
    private final LessonLogRepository logs;
    private final ClassAccess classes;
    private final CommandReceipts receipts;
    private final Outbox outbox;
    private final TransactionOperations tx;
    private final Clock clock;
    private final IdGenerator ids;
    private final LessonLogEvents events;

    LessonLogService(LessonLogRepository logs, ClassAccess classes, CommandReceipts receipts, Outbox outbox,
            TransactionOperations tx, Clock clock, IdGenerator ids, LessonLogEvents events) {
        this.logs=logs; this.classes=classes; this.receipts=receipts; this.outbox=outbox;
        this.tx=tx; this.clock=clock; this.ids=ids;
        this.events=events;
    }

    public Page<Version> versions(Actor actor, UUID session, String cursor, Integer requestedLimit) {
        int limit=Page.limit(requestedLimit);
        Cursor after=Cursor.decode(cursor);
        return execute(status -> {
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            var head=logs.head(session,false).orElse(null);
            boolean drafts=actor.role()==Actor.Role.TUTOR && !"ENDED".equals(scope.classroom().status());
            var rows=logs.versions(session,drafts,after,limit+1).stream()
                    .map(row->tagged(row,scope,head).value()).toList();
            return Page.of(rows,limit,v->new Cursor(Instant.ofEpochSecond(v.version()),v.id()));
        });
    }
    public Page<AttendanceDecision> decisions(Actor actor, UUID session, String cursor, Integer requestedLimit) {
        int limit=Page.limit(requestedLimit);
        Cursor after=Cursor.decode(cursor);
        return execute(status -> {
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            return Page.of(logs.decisions(session,after,limit+1),limit,d->new Cursor(d.decidedAt(),d.id()));
        });
    }

    public Tagged<Version> get(Actor actor, UUID id) {
        return execute(status -> {
            UUID session=logs.sessionOf(id).orElseThrow(LessonLogService::missing);
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            var row=logs.log(id,false).orElseThrow(LessonLogService::missing);
            if (row.value().status()==Status.DRAFT && actor.role()!=Actor.Role.TUTOR) throw missing();
            return tagged(row,scope);
        });
    }
    public Tagged<Version> current(Actor actor, UUID session) {
        return execute(status -> {
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            var head=logs.head(session,false).orElseThrow(LessonLogService::missing);
            if (head.publishedId()==null) throw missing();
            return tagged(logs.log(head.publishedId(),false).orElseThrow(LessonLogService::missing),scope);
        });
    }

    public Receipted<Tagged<Version>> create(Actor actor, UUID session, IdempotencyKey key,
            WritePrecondition expected, Input input) {
        role(actor,Actor.Role.TUTOR);
        return execute(status -> {
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            var receipt=receipts.begin(actor.accountId(),"CREATE_LESSON_LOG_DRAFT",key.value(),
                    Map.of("sessionId",session,"precondition",expected,"input",input));
            if (receipt.replay()) return new Receipted<>(tagged(logs.log(receipt.resultId(),false).orElseThrow(LessonLogService::missing),scope),receipt.id());
            writable(scope);
            LessonLogValidation.input(input,clock.instant());
            var head=logs.head(session,true).orElse(null);
            if (head==null) {
                if (!(expected instanceof WritePrecondition.CreateNew)) throw WritePrecondition.stale();
                head=logs.createHead(session,scope.classroom().classId());
            } else if (!(expected instanceof WritePrecondition.CreateNew && head.publishedId()==null
                    && logs.versions(session,true,null,1).isEmpty())
                    && (!(expected instanceof WritePrecondition.Expected e) || e.version()!=head.revision())) {
                throw WritePrecondition.stale();
            }
            UUID id=logs.insert(ids.generateId(),session,scope.classroom().classId(),input);
            receipts.succeed(receipt.id(),"LESSON_LOG_VERSION",id);
            return new Receipted<>(tagged(logs.log(id,false).orElseThrow(),scope),receipt.id());
        });
    }

    public Receipted<Tagged<Version>> update(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, Input input) {
        role(actor,Actor.Role.TUTOR);
        return execute(status -> {
            UUID session=logs.sessionOf(id).orElseThrow(LessonLogService::missing);
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            var receipt=receipts.begin(actor.accountId(),"UPDATE_LESSON_LOG_DRAFT",key.value(),Map.of("id",id,"precondition",expected,"input",input));
            logs.head(session,true).orElseThrow(LessonLogService::missing);
            var row=logs.log(id,true).orElseThrow(LessonLogService::missing);
            if (receipt.replay()) return new Receipted<>(tagged(row,scope),receipt.id());
            writable(scope);
            if (expected.version()!=row.revision()) throw WritePrecondition.stale();
            if (row.value().status()!=Status.DRAFT) throw conflict();
            LessonLogValidation.input(input,clock.instant());
            logs.update(id,input);
            receipts.succeed(receipt.id(),"LESSON_LOG_VERSION",id);
            return new Receipted<>(tagged(logs.log(id,false).orElseThrow(),scope),receipt.id());
        });
    }

    public Receipted<Tagged<Version>> publish(Actor actor, UUID session, IdempotencyKey key,
            WritePrecondition.Expected expected, Publish input) {
        role(actor,Actor.Role.TUTOR);
        return execute(status -> {
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            var receipt=receipts.begin(actor.accountId(),"PUBLISH_LESSON_LOG",key.value(),Map.of("sessionId",session,"precondition",expected,"input",input));
            var head=logs.head(session,true).orElseThrow(LessonLogService::missing);
            if (receipt.replay()) return new Receipted<>(tagged(logs.log(receipt.resultId(),false).orElseThrow(LessonLogService::missing),scope),receipt.id());
            writable(scope);
            LessonLogValidation.publication(input);
            if (expected.version()!=head.revision()) throw WritePrecondition.stale();
            var row=logs.log(input.logVersionId(),true).orElseThrow(LessonLogService::missing);
            if (!row.value().sessionId().equals(session)) throw missing();
            if (row.value().status()!=Status.DRAFT) throw conflict();
            Version v=row.value();
            LessonLogValidation.input(new Input(v.reportedAttendance(),v.actualDuring(),v.taughtContent(),v.professionalFeedback(),v.nextPlan()),clock.instant());
            if (head.publishedId()!=null)
                events.withdrawn(session,head.publishedId(),head.revision()+1,clock.instant());
            logs.publish(v.id(),session,actor.accountId(),scope.classroom().studentId(),clock.instant());
            if (!"AWAITING_PARENT".equals(head.resultState()))
                events.result(scope,v.id(),head.revision()+1,ResultState.AWAITING_PARENT,clock.instant());
            outbox.publish("LESSON_LOG_VERSION",v.id(),"LESSON_LOG_PUBLISHED",Map.of("logVersionId",v.id()),"lesson-log-published:"+v.id());
            receipts.succeed(receipt.id(),"LESSON_LOG_VERSION",v.id());
            return new Receipted<>(tagged(logs.log(v.id(),false).orElseThrow(),scope),receipt.id());
        });
    }

    public Receipted<Tagged<AttendanceDecision>> respond(Actor actor, UUID session, IdempotencyKey key,
            WritePrecondition.Expected expected, AttendanceInput input) {
        role(actor,Actor.Role.PARENT);
        return execute(status -> {
            SessionInfo scope=classes.lockSession(actor,session);
            readable(scope);
            var receipt=receipts.begin(actor.accountId(),"RESPOND_TO_LESSON_LOG",key.value(),Map.of("sessionId",session,"precondition",expected,"input",input));
            var head=logs.head(session,true).orElseThrow(LessonLogService::missing);
            if (receipt.replay()) return new Receipted<>(new Tagged<>(logs.decision(receipt.resultId()).orElseThrow(LessonLogService::missing),head.revision()),receipt.id());
            writable(scope);
            LessonLogValidation.attendance(input);
            if (expected.version()!=head.revision() || !input.logVersionId().equals(head.publishedId())) throw WritePrecondition.stale();
            var row=logs.log(input.logVersionId(),true).orElseThrow(LessonLogService::missing);
            ResultState result=input.decision()==Decision.DISPUTE ? ResultState.DISPUTED
                    : row.value().reportedAttendance()==ReportedAttendance.PRESENT ? ResultState.COMPLETED : ResultState.ABSENT;
            AttendanceDecision decision=logs.decide(ids.generateId(),scope.classroom().classId(),session,actor.accountId(),input,result,receipt.id(),clock.instant());
            if (!result.name().equals(head.resultState()))
                events.result(scope,input.logVersionId(),head.revision()+1,result,decision.decidedAt());
            if (input.decision()==Decision.DISPUTE)
                events.withdrawn(session,input.logVersionId(),head.revision()+1,decision.decidedAt());
            events.attendance(scope,row.value(),actor,decision,head.revision()+1);
            receipts.succeed(receipt.id(),"ATTENDANCE_DECISION",decision.id());
            return new Receipted<>(new Tagged<>(decision,head.revision()+1),receipt.id());
        });
    }

    private Tagged<Version> tagged(LessonLogRepository.Log row, SessionInfo scope) {
        return tagged(row,scope,logs.head(row.value().sessionId(),false).orElseThrow(LessonLogService::missing));
    }
    private Tagged<Version> tagged(LessonLogRepository.Log row, SessionInfo scope, LessonLogRepository.Head head) {
        Version v=row.value();
        if (v.status()==Status.DRAFT && "ENDED".equals(scope.classroom().status())) throw missing();
        boolean eligible=v.eligibleForNewAiContext() && v.id().equals(head.publishedId())
                && "COMPLETED".equals(head.resultState()) && "ACTIVE".equals(scope.classroom().status())
                && !"CANCELLED".equals(scope.scheduleState());
        Version answer=new Version(v.id(),v.classId(),v.sessionId(),v.version(),v.headRevision(),v.status(),v.reportedAttendance(),
                v.actualDuring(),v.taughtContent(),v.professionalFeedback(),v.nextPlan(),v.publishedAt(),v.attendanceState(),eligible);
        return new Tagged<>(answer,v.status()==Status.DRAFT ? row.revision() : head.revision());
    }
    private void readable(SessionInfo scope) {
        if (scope.classroom().readUntil()!=null && !clock.instant().isBefore(scope.classroom().readUntil())) throw missing();
    }
    private void writable(SessionInfo scope) {
        if ("ENDED".equals(scope.classroom().status()) || "CANCELLED".equals(scope.scheduleState())
                || scope.plannedStart().isAfter(clock.instant())) throw conflict();
    }
    private static void role(Actor actor, Actor.Role role) {
        if (actor.role()!=role) throw new ApiException(HttpStatus.FORBIDDEN,"FORBIDDEN","Vai trò không được thực hiện thao tác này.");
    }
    static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"LESSON_LOG_NOT_FOUND","Không tìm thấy nhật ký buổi học."); }
    private static ApiException conflict() { return new ApiException(HttpStatus.CONFLICT,"LESSON_LOG_STATE_CONFLICT","Trạng thái lớp, buổi hoặc nhật ký không cho phép thao tác này."); }

    private <T> T execute(TransactionCallback<T> action) {
        for (int attempt=0; ; attempt++) {
            try { return tx.execute(action); }
            catch (ConcurrencyFailureException retryable) { if (attempt>=2) throw retryable; }
        }
    }
}
