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
    JdbcClassesErasure(JdbcClient jdbc, Parties parties) { this.jdbc=jdbc; this.parties=parties; }
    @Override public Optional<Scope> scope(UUID id) { return read(id,false); }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public Optional<Scope> lock(UUID id) { return read(id,true); }
    private Optional<Scope> read(UUID id,boolean lock) {
        return jdbc.sql("select student_id,tutor_id,status,revision from classes where id=?"+(lock ? " for update" : ""))
                .param(id).query((rs,n) -> new Scope(id,rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),null,
                        rs.getString(3),rs.getLong(4))).optional()
                .map(row -> new Scope(id,row.studentId(),row.tutorId(),parties.parentOf(row.studentId()).orElse(null),row.status(),row.revision()));
    }
}
