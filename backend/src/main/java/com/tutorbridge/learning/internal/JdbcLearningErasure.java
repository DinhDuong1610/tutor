package com.tutorbridge.learning.internal;
import com.tutorbridge.learning.api.LearningErasure;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
class JdbcLearningErasure implements LearningErasure {
    private final JdbcClient jdbc;
    JdbcLearningErasure(JdbcClient jdbc) { this.jdbc=jdbc; }
    @Override @Transactional public void purgeClass(UUID id) {
        if (jdbc.sql("select exists(select 1 from assignments where class_id=?)").param(id).query(Boolean.class).single())
            throw new IllegalStateException("Legacy P1 learning stores require a separately authorized erasure adapter");
        jdbc.sql("update lesson_log_versions set professional_feedback='',taught_content='',next_plan='' where class_id=?").param(id).update();
        jdbc.sql("update attendance_decisions set note='[erased]' where class_id=?").param(id).update();
    }
}
