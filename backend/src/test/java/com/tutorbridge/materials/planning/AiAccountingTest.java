package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;
import com.tutorbridge.IntegrationTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.planning.internal.AiAccounting;
import com.tutorbridge.platform.api.ApiException;
import java.util.*;
import java.util.concurrent.*;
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
    @AfterEach void cleanup() { jdbc.sql("update ai_jobs set state='CANCELLED' where id=?").param(job).update(); }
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
    @Test void NFR14_two_reservations_overlap_on_budget_lock_and_only_one_fits() throws Exception {
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select policy_version from budget_ledgers where policy_version=? for update").param(policy).query(String.class).single();
                locked.countDown();
                try { if(!release.await(20,TimeUnit.SECONDS)) throw new IllegalStateException("lock wait"); }
                catch(InterruptedException ex) { throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(10,TimeUnit.SECONDS)).isTrue();
            Callable<Boolean> reserve=()->{
                try { tx.executeWithoutResult(s->accounting.reserve(UUID.randomUUID(),job,classroom,tutor,policy,1,3000)); return true; }
                catch(ApiException exhausted) { assertThat(exhausted.code()).isEqualTo("AI_BUDGET_EXHAUSTED"); return false; }
            };
            var first=pool.submit(reserve); var second=pool.submit(reserve);
            try {
                long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(10); int waiters=0;
                while(System.nanoTime()<end) {
                    waiters=jdbc.sql("select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%budget_ledgers%'").query(Integer.class).single();
                    if(waiters>=2) break; Thread.sleep(20);
                }
                assertThat(waiters).as("both reservations overlap on PostgreSQL budget lock").isGreaterThanOrEqualTo(2);
            } finally { release.countDown(); }
            holder.get(10,TimeUnit.SECONDS);
            assertThat(List.of(first.get(10,TimeUnit.SECONDS),second.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(true,false);
        }
        assertThat(reserved()).isEqualTo(3000);
        assertThat(jdbc.sql("select count(*) from ai_attempts where job_id=?").param(job).query(Integer.class).single()).isEqualTo(1);
    }
}
