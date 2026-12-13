package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.ClassGoals;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
class JdbcClassGoals implements ClassGoals {
    private final JdbcClient jdbc;

    JdbcClassGoals(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<String> effectiveGoal(UUID classId) {
        return jdbc.sql("select goal from class_goal_versions where class_id = ? and status = 'EFFECTIVE'")
                .param(classId).query(String.class).optional();
    }
}
