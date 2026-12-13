package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.platform.api.Actor;
import java.util.UUID;
import java.util.List;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class AiPolicyHttpTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    private Actor admin;
    private static final String PATH="/api/v1/admin/ai-policy";
    @BeforeEach void admin() {
        admin=newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'CONFIGURE_AI',?)")
                .params(admin.accountId(),admin.accountId()).update();
    }
    private String etag() throws Exception {
        return mvc.perform(get(PATH).with(sessions().as(admin))).andExpect(Contract.matches())
                .andExpect(status().isOk()).andReturn().getResponse().getHeader("ETag");
    }
    private String input(boolean enabled) {
        return "{\"enabled\":"+enabled+",\"provider\":\"configured-provider\",\"model\":\"configured-model\",\"moneyCapVnd\":10000,\"reason\":\"Synthetic policy test\"}";
    }
    @Test void INV_01_48_policy_requires_live_CONFIGURE_AI() throws Exception {
        mvc.perform(get(PATH)).andExpect(Contract.matches()).andExpect(status().isUnauthorized());
        for(var role:Actor.Role.values()) {
            var actor=newActor(role);
            mvc.perform(get(PATH).with(sessions().as(actor))).andExpect(Contract.matches()).andExpect(status().isForbidden());
            mvc.perform(put(PATH).with(sessions().as(actor)).header("Idempotency-Key",UUID.randomUUID())
                    .header("If-Match",etag()).contentType("application/json").content(input(true)))
                    .andExpect(Contract.matches()).andExpect(status().isForbidden());
        }
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=?").param(admin.accountId()).update();
        mvc.perform(get(PATH).with(sessions().as(admin))).andExpect(Contract.matches()).andExpect(status().isForbidden());
    }
    @Test void TX10_policy_versions_audit_replay_and_stale_ETag() throws Exception {
        String key=UUID.randomUUID().toString(),old=etag();
        var first=mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",key).header("If-Match",old)
                .contentType("application/json").content(input(true))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.enabled").value(true)).andExpect(jsonPath("$.spentVnd").value(0)).andReturn().getResponse();
        assertThat(first.getHeader("ETag")).isNotEqualTo(old);
        mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",key).header("If-Match",old)
                .contentType("application/json").content(input(true))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(content().json(first.getContentAsString()));
        mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",key).header("If-Match",old)
                .contentType("application/json").content(input(false))).andExpect(Contract.matches()).andExpect(status().isConflict());
        mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match",old)
                .contentType("application/json").content(input(false))).andExpect(Contract.matches()).andExpect(status().isPreconditionFailed());
        assertThat(jdbc.sql("select count(*) from audit_events where actor_id=? and event_type='AI_POLICY_UPDATED'")
                .param(admin.accountId()).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void INV_48_enabled_policy_needs_provider_model_and_money() throws Exception {
        for(String body:new String[]{
                "{\"enabled\":true,\"provider\":null,\"model\":null,\"moneyCapVnd\":null,\"reason\":\"test\"}",
                input(true).replace("configured-provider"," "), input(true).replace("10000","0"),
                input(true).replace("Synthetic policy test","")}) {
            mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match",etag())
                    .contentType("application/json").content(body)).andExpect(Contract.matches()).andExpect(status().isUnprocessableContent());
        }
    }
    @Test void INV_20_23_policy_requires_key_and_precondition() throws Exception {
        mvc.perform(put(PATH).with(sessions().as(admin)).header("If-Match",etag()).contentType("application/json").content(input(false)))
                .andExpect(Contract.matches()).andExpect(status().isBadRequest());
        mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",UUID.randomUUID()).contentType("application/json").content(input(false)))
                .andExpect(Contract.matches()).andExpect(status().isPreconditionRequired());
    }
    @Test void NFR14_budget_is_reserved_plus_spent_per_policy_version() throws Exception {
        var response=mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match",etag())
                .contentType("application/json").content(input(true))).andExpect(Contract.matches()).andExpect(status().isOk()).andReturn().getResponse();
        String version=com.jayway.jsonpath.JsonPath.read(response.getContentAsString(),"$.version");
        jdbc.sql("update budget_ledgers set reserved_vnd=123,spent_vnd=456 where policy_version=?").param(version).update();
        mvc.perform(get(PATH).with(sessions().as(admin))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.spentVnd").value(579));
        mvc.perform(put(PATH).with(sessions().as(admin)).header("Idempotency-Key",UUID.randomUUID()).header("If-Match",etag())
                .contentType("application/json").content(input(true))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.spentVnd").value(0));
        assertThat(jdbc.sql("select reserved_vnd+spent_vnd from budget_ledgers where policy_version=?")
                .param(version).query(Long.class).single()).isEqualTo(579);
    }

    @Test void INV_23_concurrent_policy_updates_wait_on_postgres_and_only_one_commits() throws Exception {
        String old=etag();
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select policy_version from ai_policy_head where singleton for update").query(String.class).single();
                locked.countDown();
                try { if(!release.await(15,TimeUnit.SECONDS)) throw new IllegalStateException("lock wait timed out"); }
                catch(InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(10,TimeUnit.SECONDS)).isTrue();
            Callable<Integer> update=()->mvc.perform(put(PATH).with(sessions().as(admin))
                    .header("Idempotency-Key",UUID.randomUUID()).header("If-Match",old)
                    .contentType("application/json").content(input(true)))
                    .andExpect(Contract.matches()).andReturn().getResponse().getStatus();
            var first=pool.submit(update); var second=pool.submit(update);
            try {
                long until=System.nanoTime()+TimeUnit.SECONDS.toNanos(10);
                int waiters=0;
                while(System.nanoTime()<until) {
                    waiters=jdbc.sql("""
                            select count(*) from pg_stat_activity where datname=current_database()
                              and wait_event_type='Lock' and query like '%ai_policy_head%'
                            """).query(Integer.class).single();
                    if(waiters>=2) break;
                    Thread.sleep(20);
                }
                assertThat(waiters).as("two policy commands overlap on the head lock").isGreaterThanOrEqualTo(2);
            } finally { release.countDown(); }
            holder.get(10,TimeUnit.SECONDS);
            assertThat(List.of(first.get(10,TimeUnit.SECONDS),second.get(10,TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(200,412);
        }
        assertThat(jdbc.sql("select count(*) from ai_policies where created_by=?")
                .param(admin.accountId()).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from audit_events where actor_id=? and event_type='AI_POLICY_UPDATED'")
                .param(admin.accountId()).query(Integer.class).single()).isEqualTo(1);
    }
}
