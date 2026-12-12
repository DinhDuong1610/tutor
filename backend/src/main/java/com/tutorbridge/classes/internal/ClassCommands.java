package com.tutorbridge.classes.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.WritePrecondition;
import java.sql.SQLException;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import java.util.function.Supplier;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionOperations;

/** Shared class-row serialization for lifecycle and goal commands. */
@Component
class ClassCommands {
    record Scope(UUID id, UUID studentId, UUID tutorId, long revision, String status, Instant endedAt) {}
    private final JdbcClient jdbc;
    private final Parties parties;
    private final ResourceLocks locks;
    private final TransactionOperations tx;
    ClassCommands(JdbcClient jdbc, Parties parties, ResourceLocks locks, TransactionOperations tx) {
        this.jdbc=jdbc; this.parties=parties; this.locks=locks; this.tx=tx;
    }
    Scope authorize(Actor actor, UUID id, boolean lock) {
        if (actor.role()!=Actor.Role.PARENT && actor.role()!=Actor.Role.TUTOR) {
            throw new ApiException(HttpStatus.FORBIDDEN,"ACCESS_UNAVAILABLE","Bạn không thể thực hiện thao tác này.");
        }
        Scope c=jdbc.sql("select id,student_id,tutor_id,revision,status,ended_at from classes where id=?"
                +(lock ? " for update" : "")).param(id).query(Scope.class).optional().orElseThrow(ClassCommands::missing);
        boolean allowed=actor.role()==Actor.Role.TUTOR
                ? c.tutorId().equals(actor.accountId()) && parties.isActiveTutor(actor.accountId())
                : parties.isOwnStudent(actor.accountId(),c.studentId());
        if (!allowed) throw missing();
        return c;
    }
    Scope find(UUID id) {
        return jdbc.sql("select id,student_id,tutor_id,revision,status,ended_at from classes where id=?")
                .param(id).query(Scope.class).optional().orElse(null);
    }
    void lockActor(Actor actor, Scope c) {
        if (!(actor.role()==Actor.Role.TUTOR ? parties.lockActiveTutor(actor.accountId())
                : parties.lockOwnStudent(actor.accountId(),c.studentId()))) throw missing();
    }
    void resources(Scope c) { locks.lock(ResourceLocks.student(c.studentId()),ResourceLocks.tutor(c.tutorId())); }
    static void active(Scope c) { if (!List.of("WAITING","ACTIVE").contains(c.status())) throw conflict("CLASS_ENDED"); }
    static void version(long actual, long expected) { if (actual!=expected) throw WritePrecondition.stale(); }
    static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"CLASS_NOT_FOUND","Không tìm thấy lớp hoặc buổi học."); }
    static ApiException conflict(String code) { return new ApiException(HttpStatus.CONFLICT,code,"Trạng thái hiện tại không cho phép thao tác này."); }
    <T> T write(Supplier<T> action) {
        for (int attempt=1;;attempt++) {
            try { return tx.execute(st -> { locks.limitWait(); return action.get(); }); }
            catch (DataAccessException e) {
                if (ResourceLocks.timedOut(e)) throw ResourceLocks.busy();
                String state=null;
                for (Throwable t=e;t!=null;t=t.getCause()) if (t instanceof SQLException s) { state=s.getSQLState(); break; }
                if (!"40P01".equals(state) && !"40001".equals(state)) throw e;
                if (attempt==3) throw ResourceLocks.busy();
            }
        }
    }
}
