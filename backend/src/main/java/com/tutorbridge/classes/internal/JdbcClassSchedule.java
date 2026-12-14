package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.ClassSchedule;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JdbcClassSchedule implements ClassSchedule {
    private final JdbcClient jdbc;
    JdbcClassSchedule(JdbcClient jdbc) { this.jdbc=jdbc; }

    @Override
    @Transactional(propagation=Propagation.MANDATORY, readOnly=true)
    public List<StartedClass> startedClasses(Instant from, Instant to, UUID afterClassId, int limit) {
        return jdbc.sql("""
                select c.id,s.started,c.ended_at from classes c
                join lateral (select min(lower(during)) as started from lesson_sessions
                    where class_id=c.id and state<>'CANCELLED') s on true
                where s.started>=:from and s.started<:to
                    and (cast(:after as uuid) is null or c.id>cast(:after as uuid))
                order by c.id limit :limit
                """).param("from",Timestamp.from(from)).param("to",Timestamp.from(to))
                .param("after",afterClassId==null ? null : afterClassId.toString())
                .param("limit",Math.min(200,Math.max(1,limit))).query((rs,n)->new StartedClass(
                        rs.getObject("id",UUID.class),rs.getTimestamp("started").toInstant(),
                        rs.getTimestamp("ended_at")==null ? null : rs.getTimestamp("ended_at").toInstant())).list();
    }

    @Override
    @Transactional(propagation=Propagation.MANDATORY, readOnly=true)
    public List<Session> page(UUID classId, Instant from, Instant to, UUID afterSessionId, int limit) {
        return jdbc.sql("""
                select id,lower(during) as starts,upper(during) as ends,state,revision
                from lesson_sessions where class_id=:classId and lower(during)>=:from and lower(during)<:to
                and (cast(:after as uuid) is null or (lower(during),id)>
                    (select lower(during),id from lesson_sessions where id=cast(:after as uuid) and class_id=:classId))
                order by lower(during),id limit :limit
                """).param("classId",classId).param("from",Timestamp.from(from)).param("to",Timestamp.from(to))
                .param("after",afterSessionId==null ? null : afterSessionId.toString())
                .param("limit",Math.min(200,Math.max(1,limit))).query((rs,n)->new Session(
                        rs.getObject("id",UUID.class),rs.getTimestamp("starts").toInstant(),
                        rs.getTimestamp("ends").toInstant(),rs.getString("state"),rs.getLong("revision"))).list();
    }

    @Override
    @Transactional(propagation=Propagation.MANDATORY, readOnly=true)
    public List<DueCount> dueCounts(Instant from, Instant to, Instant asOf) {
        return jdbc.sql("""
                select state,count(*) as total from lesson_sessions
                where lower(during)>=? and lower(during)<? and upper(during)<=? group by state order by state
                """).params(Timestamp.from(from),Timestamp.from(to),Timestamp.from(asOf))
                .query((rs,n)->new DueCount(rs.getString("state"),rs.getLong("total"))).list();
    }
}
