package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.ClassesErasure;
import com.tutorbridge.identity.api.Parties;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
class JdbcClassesErasure implements ClassesErasure {
    private final JdbcClient jdbc;
    private final Parties parties;
    private final com.tutorbridge.platform.api.Outbox outbox;
    private final com.tutorbridge.platform.api.CommandReceipts receipts;
    private final com.tutorbridge.identity.api.IdentityErasure identity;
    private final ResourceLocks resources;
    JdbcClassesErasure(JdbcClient jdbc, Parties parties, com.tutorbridge.platform.api.Outbox outbox,
            com.tutorbridge.platform.api.CommandReceipts receipts,com.tutorbridge.identity.api.IdentityErasure identity,ResourceLocks resources) {
        this.jdbc=jdbc; this.parties=parties; this.outbox=outbox; this.receipts=receipts; this.identity=identity; this.resources=resources;
    }
    @Override public java.util.List<UUID> accountClasses(UUID account, UUID after, int limit) {
        var students=identity.studentIds(account);
        var query=jdbc.sql("select id from classes where (tutor_id=:account"+(students.isEmpty() ? "" : " or student_id in (:students)")
                +") and (cast(:after as uuid) is null or id>:after) order by id limit :limit")
                .param("account",account).param("after",after).param("limit",Math.clamp(limit,1,200));
        if (!students.isEmpty()) query=query.param("students",students);
        return query.query(UUID.class).list();
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void prepareEnd(java.util.List<UUID> ids) {
        var keys=new java.util.ArrayList<String>();
        for (var id:ids.stream().sorted().toList()) {
            var c=lock(id).orElseThrow();
            jdbc.sql("select id from lesson_sessions where class_id=? order by id for update").param(id).query(UUID.class).list();
            jdbc.sql("select id from schedule_change_requests where class_id=? order by id for update").param(id).query(UUID.class).list();
            keys.add(ResourceLocks.student(c.studentId())); keys.add(ResourceLocks.tutor(c.tutorId()));
        }
        resources.lock(keys.toArray(String[]::new));
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void endForErasure(UUID id, UUID account, UUID command, java.time.Instant now) {
        var c=lock(id).orElseThrow();
        if (!c.containsAccount(account)) throw new IllegalArgumentException("Erasure subject is not a class party");
        if (!java.util.Set.of("WAITING","ACTIVE").contains(c.status())) return;
        var receipt=receipts.begin(account,"ERASURE_END_CLASS",command+":"+id,java.util.Map.of("classId",id));
        jdbc.sql("select id from lesson_sessions where class_id=? order by id for update").param(id).query(UUID.class).list();
        jdbc.sql("select id from schedule_change_requests where class_id=? order by id for update").param(id).query(UUID.class).list();
        resources.lock(ResourceLocks.student(c.studentId()),ResourceLocks.tutor(c.tutorId()));
        int cancelled=jdbc.sql("""
                update lesson_sessions set state='CANCELLED',result_state='CANCELLED',result_occurred_at=?,
                    cancellation_reason='PRIVACY_ERASURE',revision=revision+1
                where class_id=? and state='SCHEDULED' and lower(during)>?
                """).params(java.sql.Timestamp.from(now),id,java.sql.Timestamp.from(now)).update();
        jdbc.sql("""
                update schedule_change_requests set state='NOT_APPLICABLE',failure_code='CLASS_ENDED',revision=revision+1,
                    responded_by=?,responded_at=? where class_id=? and state='PENDING'
                """).params(account,java.sql.Timestamp.from(now),id).update();
        jdbc.sql("update classes set status='ENDED',ended_at=?,revision=revision+1 where id=?")
                .params(java.sql.Timestamp.from(now),id).update();
        jdbc.sql("""
                insert into class_end_records(class_id,actor_id,reason,ended_at,ended_revision,command_id,cancelled_future_sessions)
                values (?,?,'PRIVACY_ERASURE',?,?,?,?)
                """).params(id,account,java.sql.Timestamp.from(now),c.revision()+1,receipt.id(),cancelled).update();
        for (String type:java.util.List.of("CLASS_ENDED","class.ended.learning","class.ended.materials"))
            outbox.publish("CLASS",id,type,java.util.Map.of("classId",id,"actorId",account,"revision",c.revision()+1,
                    "occurredAt",now,"endedAt",now),type+":"+id+":"+(c.revision()+1));
        receipts.succeed(receipt.id(),"CLASS",id);
    }
    @Override public Optional<Scope> scope(UUID id) { return read(id,false); }
    @Override @Transactional
    public void purgePersonalData(UUID requestId) {
        jdbc.sql("select privacy_scrub_class_data(?)").param(requestId).query(Integer.class).single();
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public Optional<Scope> lock(UUID id) { return read(id,true); }
    private Optional<Scope> read(UUID id,boolean lock) {
        return jdbc.sql("select student_id,tutor_id,status,revision from classes where id=?"+(lock ? " for update" : ""))
                .param(id).query((rs,n) -> new Scope(id,rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),null,
                        rs.getString(3),rs.getLong(4))).optional()
                .map(row -> new Scope(id,row.studentId(),row.tutorId(),parties.parentOf(row.studentId()).orElse(null),row.status(),row.revision()));
    }
}
