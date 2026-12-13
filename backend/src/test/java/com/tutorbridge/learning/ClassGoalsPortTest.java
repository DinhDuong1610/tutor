package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;

import com.tutorbridge.classes.api.ClassGoals;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;

/** classes.api.ClassGoals: the EFFECTIVE goal text, nothing for an unknown class (S2 planning context). */
class ClassGoalsPortTest extends LessonLogTestSupport {
    @Autowired ClassGoals goals;

    @Test void returns_the_effective_goal_and_nothing_for_an_unknown_class() {
        String effective=jdbc.sql("select goal from class_goal_versions where class_id=? and status='EFFECTIVE'")
                .param(classId).query(String.class).single();
        assertThat(goals.effectiveGoal(classId)).contains(effective);
        assertThat(goals.effectiveGoal(UUID.randomUUID())).isEmpty();
    }
}
