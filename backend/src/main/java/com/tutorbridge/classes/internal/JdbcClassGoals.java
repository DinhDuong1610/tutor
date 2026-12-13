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

    @Override
    public Optional<Goal> effective(UUID classId) {
        return jdbc.sql("select id, goal from class_goal_versions where class_id = ? and status = 'EFFECTIVE'")
                .param(classId)
                .query((rs, n) -> new Goal(rs.getObject("id", UUID.class), rs.getString("goal")))
                .optional();
    }
}
