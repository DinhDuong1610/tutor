package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.*;
import com.tutorbridge.IntegrationTest;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.dao.DataIntegrityViolationException;

class MatchingM13MigrationTest extends IntegrationTest {
    @Autowired TransactionTemplate tx;
    @Test void M13_ward_guard_rejects_retired_catalog_and_unset_catalog_but_accepts_active_catalog() {
        var fixture=new OfferFixture(jdbc,tx);
        var need=fixture.need(fixture.student());
        UUID next=UUID.randomUUID();
        String sql="""
                insert into need_versions(id,need_id,version,goal,budget_vnd_session,duration_minutes,frequency,
                    start_date,confirmed_at,student_calendar_id,teaching_mode,ward_code)
                select ?,need_id,2,goal,budget_vnd_session,duration_minutes,frequency,start_date,now(),
                    student_calendar_id,'IN_PERSON','00001' from need_versions where id=?
                """;
        assertThatThrownBy(() -> tx.executeWithoutResult(s -> {
            jdbc.sql("select set_config('tutorbridge.division_catalog','retired',true)").query(String.class).single();
            jdbc.sql(sql).params(next,need.versionId()).update();
        })).isInstanceOf(DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.sql(sql).params(next,need.versionId()).update()).isInstanceOf(DataIntegrityViolationException.class);
        tx.executeWithoutResult(s -> {
            jdbc.sql("select set_config('tutorbridge.division_catalog','demo-1',true)").query(String.class).single();
            jdbc.sql(sql).params(next,need.versionId()).update();
        });
        assertThat(jdbc.sql("select count(*) from need_versions where id=?").param(next).query(Integer.class).single()).isEqualTo(1);
    }
}
