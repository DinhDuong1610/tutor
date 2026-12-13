package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JdbcClassAccess implements ClassAccess {
    private final JdbcClient jdbc;
    private final Parties parties;

    JdbcClassAccess(JdbcClient jdbc, Parties parties) { this.jdbc=jdbc; this.parties=parties; }

    @Override public ClassInfo readClass(Actor actor, UUID classId) { return classroom(actor,classId,false); }
    @Override public SessionInfo readSession(Actor actor, UUID sessionId) { return session(actor,sessionId,false); }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public ClassInfo lockClass(Actor actor, UUID classId) { return classroom(actor,classId,true); }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public SessionInfo lockSession(Actor actor, UUID sessionId) { return session(actor,sessionId,true); }

    @Override public java.util.List<UUID> overdueSessions(java.time.Instant now, UUID after, int limit) {
        return jdbc.sql("""
                select s.id from lesson_sessions s join classes c on c.id=s.class_id
                where s.state='SCHEDULED' and c.status in ('WAITING','ACTIVE') and upper(s.during)<=:now
                and (cast(:after as uuid) is null or s.id>cast(:after as uuid)) order by s.id limit :limit
                """).param("now",java.sql.Timestamp.from(now)).param("after",after==null ? null : after.toString())
                .param("limit",Math.min(100,Math.max(1,limit))).query(UUID.class).list();
    }
    @Override @Transactional(propagation = Propagation.MANDATORY)
    public SessionInfo lockResultSession(UUID id) {
        UUID classId=jdbc.sql("select class_id from lesson_sessions where id=?").param(id).query(UUID.class).single();
        ClassInfo row=jdbc.sql("select id,student_id,tutor_id,status,revision from classes where id=? for update")
                .param(classId).query((rs,n)->new ClassInfo(rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),
                        rs.getObject(3,UUID.class),rs.getString(4),rs.getLong(5),null)).single();
        return jdbc.sql("select lower(during),upper(during),state,revision from lesson_sessions where id=? for update")
                .param(id).query((rs,n)->new SessionInfo(id,row,rs.getTimestamp(1).toInstant(),rs.getTimestamp(2).toInstant(),
                        rs.getString(3),rs.getLong(4))).single();
    }

    private ClassInfo classroom(Actor actor, UUID classId, boolean lock) {
        ClassInfo row=jdbc.sql("""
                select id,student_id,tutor_id,status,revision,ended_at + interval '90 days' as read_until
                from classes where id=?
                """+(lock ? " for update" : "")).param(classId).query((rs,n)->new ClassInfo(
                        rs.getObject("id",UUID.class),rs.getObject("student_id",UUID.class),
                        rs.getObject("tutor_id",UUID.class),rs.getString("status"),rs.getLong("revision"),
                        rs.getTimestamp("read_until")==null ? null : rs.getTimestamp("read_until").toInstant()))
                .optional().orElseThrow(JdbcClassAccess::missing);
        boolean allowed=switch(actor.role()) {
            case TUTOR -> row.tutorId().equals(actor.accountId()) &&
                    (lock ? parties.lockActiveTutor(actor.accountId()) : parties.isActiveTutor(actor.accountId()));
            case PARENT -> lock ? parties.lockOwnStudent(actor.accountId(),row.studentId()) : parties.isOwnStudent(actor.accountId(),row.studentId());
            default -> false;
        };
        if (!allowed) throw missing();
        return row;
    }

    private SessionInfo session(Actor actor, UUID id, boolean lock) {
        UUID classId=jdbc.sql("select class_id from lesson_sessions where id=?").param(id).query(UUID.class)
                .optional().orElseThrow(JdbcClassAccess::missing);
        ClassInfo row=classroom(actor,classId,lock);
        return jdbc.sql("select id,lower(during) as starts,upper(during) as ends,state,revision from lesson_sessions where id=? and class_id=?"
                +(lock ? " for update" : "")).params(id,classId).query((rs,n)->new SessionInfo(
                        rs.getObject("id",UUID.class),row,rs.getTimestamp("starts").toInstant(),
                        rs.getTimestamp("ends").toInstant(),rs.getString("state"),rs.getLong("revision")))
                .optional().orElseThrow(JdbcClassAccess::missing);
    }

    private static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"CLASS_NOT_FOUND","Không tìm thấy lớp hoặc buổi học."); }
}
