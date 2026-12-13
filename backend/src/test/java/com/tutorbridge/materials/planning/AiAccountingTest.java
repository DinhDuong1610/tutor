package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;
import com.tutorbridge.IntegrationTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.planning.internal.AiAccounting;
import com.tutorbridge.platform.api.ApiException;
import java.util.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class AiAccountingTest extends IntegrationTest {
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired AiAccounting accounting;
    UUID classroom,tutor,job,attempt;
    String policy;
    @BeforeEach void setup() {
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var t=f.tutor(); tutor=t.id();
        classroom=accept.accept(tutor,f.offer(n,t),1,UUID.randomUUID().toString()).id();
        policy=UUID.randomUUID().toString(); job=UUID.randomUUID(); attempt=UUID.randomUUID();
        jdbc.sql("insert into ai_policies(version,enabled,provider,model,money_cap_vnd) values (?,true,'test','test',5000)").param(policy).update();
        jdbc.sql("insert into budget_ledgers(policy_version) values (?)").param(policy).update();
        UUID context=UUID.randomUUID();
        jdbc.sql("""
            insert into preparation_contexts(id,class_id,session_id,goal_version_id,topic,duration_minutes,config_version,created_by)
            select ?,?,s.id,g.id,'Synthetic topic',60,?,? from lesson_sessions s join class_goal_versions g on g.class_id=s.class_id
            where s.class_id=? and g.status='EFFECTIVE' order by s.id limit 1
            """).params(context,classroom,policy,tutor,classroom).update();
        jdbc.sql("insert into ai_jobs(id,class_id,context_id,tutor_id,policy_version,state,deadline_at) values (?,?,?,?,?,'RUNNING',now()+interval '120 seconds')")
                .params(job,classroom,context,tutor,policy).update();
    }
    void reserve() { tx.executeWithoutResult(s->accounting.reserve(attempt,job,classroom,tutor,policy,1,3000)); }
    long reserved() { return jdbc.sql("select reserved_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single(); }
    @Test void NFR14_known_cost_settles_once_and_releases_the_remainder() {
        reserve();
        tx.executeWithoutResult(s->accounting.settle(job,1,"request",700L,true));
        tx.executeWithoutResult(s->accounting.settle(job,1,"request",700L,true));
        assertThat(reserved()).isZero();
        assertThat(jdbc.sql("select spent_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(700);
        assertThat(jdbc.sql("select state from ai_attempts where id=?").param(attempt).query(String.class).single()).isEqualTo("SUCCEEDED");
    }
    @Test void NFR14_unknown_cost_holds_money_and_does_not_resend() {
        reserve(); tx.executeWithoutResult(s->accounting.settle(job,1,null,null,false));
        assertThat(reserved()).isEqualTo(3000);
        assertThat(jdbc.sql("select state from ai_reservations where attempt_id=?").param(attempt).query(String.class).single()).isEqualTo("UNKNOWN");
    }
    @Test void NFR14_budget_failure_rolls_back_attempt_and_reservation() {
        reserve(); UUID other=UUID.randomUUID();
        assertThatThrownBy(()->tx.executeWithoutResult(s->accounting.reserve(other,job,classroom,tutor,policy,2,3000)))
                .isInstanceOf(ApiException.class);
        assertThat(reserved()).isEqualTo(3000);
        assertThat(jdbc.sql("select count(*) from ai_attempts where id=?").param(other).query(Integer.class).single()).isZero();
    }
    @Test void NFR14_actual_cost_above_estimate_is_recorded_without_hiding_spend() {
        reserve(); tx.executeWithoutResult(s->accounting.settle(job,1,"request",4500L,false));
        assertThat(reserved()).isZero();
        assertThat(jdbc.sql("select spent_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(4500);
    }
}
