package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.Embeddings;
import com.tutorbridge.classes.api.EmbeddingsIdentity;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.test.web.servlet.ResultActions;

class EmbeddingHttpTest extends HttpTest {
    static final String TOKEN = UUID.randomUUID().toString();
    @DynamicPropertySource static void properties(DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.internal.token-hashes", () -> EmbeddingText.sha(TOKEN));
    }
    @Autowired EmbeddingService service;
    @Autowired TransactionTemplate tx;
    @MockitoBean EmbeddingsIdentity identity;
    OfferFixture.Need need;
    UUID taskId;
    String sha;

    @BeforeEach void setup() {
        jdbc.sql("delete from embedding_tasks").update();
        jdbc.sql("update embedding_configs set active=false where active and version<>'e5s-v1'").update();
        jdbc.sql("update embedding_configs set active=true where version='e5s-v1'").update();
        reset(identity);
        when(identity.profiles(nullable(UUID.class), eq(100))).thenReturn(List.of());
        when(identity.familyNames(any())).thenReturn(Optional.empty());
        when(identity.profile(any())).thenReturn(Optional.empty());
        var fixture = new OfferFixture(jdbc, tx);
        need = fixture.need(fixture.student());
        jdbc.sql("update need_versions set goal=? where id=?").params(
                "Nguyễn Minh An cần luyện đại số với Lê Thu Hà. Liên hệ 0912345678, me@example.test. "
                + "Con có bệnh cần điều trị. Luyện phương trình.", need.versionId()).update();
        when(identity.familyNames(need.student().id())).thenReturn(Optional.of(List.of("Nguyễn Minh An", "Lê Thu Hà")));
        service.enqueueNeed(need.versionId());
        service.scan();
        clearInvocations(identity);
        taskId = jdbc.sql("select id from embedding_tasks where subject_id=?").param(need.versionId()).query(UUID.class).single();
        sha = jdbc.sql("select content_sha256 from embedding_tasks where id=?").param(taskId).query(String.class).single();
    }

    @AfterEach void cleanup() { jdbc.sql("delete from embedding_tasks").update(); }

    ResultActions claim() throws Exception {
        return mvc.perform(post("/internal/v1/tasks/claim").header("Authorization", "Bearer " + TOKEN)
                .contentType("application/json").content("{\"workerId\":\"embedding.test\",\"kinds\":[\"EMBEDDING\"]}"))
                .andExpect(Contract.matchesInternal());
    }
    ResultActions input(long token) throws Exception {
        return mvc.perform(get("/internal/v1/tasks/" + taskId + "/embedding-input").param("fencingToken", "" + token)
                .header("Authorization", "Bearer " + TOKEN)).andExpect(Contract.matchesInternal());
    }
    String body(long token, String hash, String config, int dimensions) {
        return "{\"fencingToken\":" + token + ",\"contentSha256\":\"" + hash + "\",\"configVersion\":\"" + config
                + "\",\"vector\":" + Collections.nCopies(dimensions, 0.125) + "}";
    }
    ResultActions submit(String body) throws Exception {
        return mvc.perform(post("/internal/v1/tasks/" + taskId + "/embedding").header("Authorization", "Bearer " + TOKEN)
                .contentType("application/json").content(body)).andExpect(Contract.matchesInternal());
    }
    int vectors() {
        return jdbc.sql("select count(*) from need_version_embeddings where need_version_id=?")
                .param(need.versionId()).query(Integer.class).single();
    }
    void expire() {
        jdbc.sql("update embedding_tasks set lease_until=created_at-interval '1 second' where id=?").param(taskId).update();
    }

    @Test void K14_K15_schedule_and_input_share_hash_and_return_only_filtered_text() throws Exception {
        assertThat(service.scan()).isZero();
        service.enqueueNeed(need.versionId());
        claim().andExpect(status().isOk()).andExpect(jsonPath("$.kind").value("EMBEDDING"))
                .andExpect(jsonPath("$.taskId").value(taskId.toString())).andExpect(jsonPath("$.fencingToken").value(1));
        var result = input(1).andExpect(status().isOk()).andExpect(jsonPath("$.contentSha256").value(sha))
                .andExpect(header().string("Cache-Control", "private, no-store"))
                .andExpect(jsonPath("$.configVersion").value("e5s-v1")).andExpect(jsonPath("$.model").value("multilingual-e5-small"))
                .andExpect(jsonPath("$.dimensions").value(384)).andReturn().getResponse().getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        assertThat(result).contains("query: ", "luyện đại số", "Luyện phương trình")
                .doesNotContain("Nguyễn", "Minh An", "Lê Thu Hà", "0912345678", "example", "bệnh", "điều trị");
        assertThat(jdbc.sql("select count(*) from embedding_tasks where subject_id=?").param(need.versionId()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void INV44_store_replays_exact_result_and_rejects_different_body() throws Exception {
        claim().andExpect(status().isOk());
        String body = body(1, sha, "e5s-v1", 384);
        submit(body).andExpect(status().isNoContent());
        submit(body).andExpect(status().isNoContent());
        submit(body.replace("0.125", "0.25")).andExpect(status().isConflict());
        assertThat(vectors()).isEqualTo(1);
        assertThat(jdbc.sql("select vector_dims(embedding) from need_version_embeddings where need_version_id=?")
                .param(need.versionId()).query(Integer.class).single()).isEqualTo(384);
        assertThat(service.scan()).isZero();
        claim().andExpect(status().isNoContent());
    }

    @Test void INV44_wrong_token_sha_config_dimensions_and_late_result_store_nothing() throws Exception {
        claim().andExpect(status().isOk());
        submit(body(2, sha, "e5s-v1", 384)).andExpect(status().isConflict());
        submit(body(1, "0".repeat(64), "e5s-v1", 384)).andExpect(status().isConflict());
        submit(body(1, sha, "other", 384)).andExpect(status().isConflict());
        submit(body(1, sha, "e5s-v1", 64)).andExpect(status().is(422));
        submit(body(1, sha, "e5s-v1", 1)).andExpect(status().is(422));
        submit(body(1, sha, "e5s-v1", 384).replace("0.125", "1e300")).andExpect(status().is(422));
        input(2).andExpect(status().isConflict());
        expire();
        input(1).andExpect(status().isConflict());
        submit(body(1, sha, "e5s-v1", 384)).andExpect(status().isConflict());
        assertThat(vectors()).isZero();
    }

    @Test void INV44_changed_content_and_inactive_config_reject_old_vector() throws Exception {
        claim().andExpect(status().isOk());
        jdbc.sql("update need_versions set goal='Mục tiêu mới về hình học' where id=?").param(need.versionId()).update();
        input(1).andExpect(status().isConflict());
        submit(body(1, sha, "e5s-v1", 384)).andExpect(status().isConflict());
        assertThat(service.scan()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from embedding_tasks where subject_id=?").param(need.versionId()).query(Integer.class).single()).isEqualTo(2);
        jdbc.sql("update embedding_configs set active=false where version='e5s-v1'").update();
        submit(body(1, sha, "e5s-v1", 384)).andExpect(status().isConflict());
        assertThat(vectors()).isZero();
    }

    @Test void INV49_three_expired_leases_fail_permanently_and_old_token_cannot_overwrite() throws Exception {
        for (int token = 1; token <= 3; token++) {
            claim().andExpect(status().isOk()).andExpect(jsonPath("$.fencingToken").value(token));
            if (token > 1) submit(body(token - 1, sha, "e5s-v1", 384)).andExpect(status().isConflict());
            expire();
        }
        claim().andExpect(status().isNoContent());
        service.scan(); service.enqueueNeed(need.versionId());
        claim().andExpect(status().isNoContent());
        assertThat(jdbc.sql("select state from embedding_tasks where id=?").param(taskId).query(String.class).single()).isEqualTo("FAILED");
        assertThat(jdbc.sql("select attempts from embedding_tasks where id=?").param(taskId).query(Integer.class).single()).isEqualTo(3);
        assertThat(vectors()).isZero();
    }

    @Test void INV40_internal_authentication_blocks_anonymous_and_public_parent_sessions() {
        var parent = newActor(com.tutorbridge.platform.api.Actor.Role.PARENT);
        // Keep contract assertions: S0 must declare the security chain's 401 on both new endpoints.
        org.junit.jupiter.api.Assertions.assertAll(
                () -> mvc.perform(get("/internal/v1/tasks/" + taskId + "/embedding-input").param("fencingToken", "1"))
                        .andExpect(status().isUnauthorized()).andExpect(Contract.matchesInternal()),
                () -> mvc.perform(post("/internal/v1/tasks/" + taskId + "/embedding").contentType("application/json")
                        .content(body(1, sha, "e5s-v1", 384)))
                        .andExpect(status().isUnauthorized()).andExpect(Contract.matchesInternal()),
                () -> mvc.perform(get("/internal/v1/tasks/" + taskId + "/embedding-input").param("fencingToken", "1")
                        .with(sessions().as(parent)))
                        .andExpect(status().isUnauthorized()).andExpect(Contract.matchesInternal()),
                () -> mvc.perform(post("/internal/v1/tasks/" + taskId + "/embedding").with(sessions().as(parent))
                        .contentType("application/json").content(body(1, sha, "e5s-v1", 384)))
                        .andExpect(status().isUnauthorized()).andExpect(Contract.matchesInternal()),
                () -> assertThat(vectors()).isZero());
    }

    @Test void M3_heartbeat_uses_embedding_lease_and_missing_tasks_return_404() throws Exception {
        claim().andExpect(status().isOk());
        mvc.perform(post("/internal/v1/tasks/" + taskId + "/heartbeat").header("Authorization", "Bearer " + TOKEN)
                .contentType("application/json").content("{\"fencingToken\":1}"))
                .andExpect(status().isOk()).andExpect(Contract.matchesInternal());
        taskId = UUID.randomUUID();
        input(1).andExpect(status().isNotFound());
        submit(body(1, sha, "e5s-v1", 384)).andExpect(status().isNotFound());
    }

    @Test void INV48_missing_family_names_and_ineligible_need_fail_closed() throws Exception {
        claim().andExpect(status().isOk());
        when(identity.familyNames(need.student().id())).thenReturn(Optional.empty());
        input(1).andExpect(status().isConflict());
        submit(body(1, sha, "e5s-v1", 384)).andExpect(status().isConflict());
        when(identity.familyNames(need.student().id())).thenReturn(Optional.of(List.of("Nguyễn Minh An", "Lê Thu Hà")));
        jdbc.sql("update learning_needs set status='CLOSED' where id=?").param(need.id()).update();
        input(1).andExpect(status().isConflict());
        assertThat(vectors()).isZero();
    }

    @Test void M3_profile_scan_is_price_independent_and_stores_profile_vector_with_passage_prefix() throws Exception {
        var tutor = new OfferFixture(jdbc, tx).tutor();
        var profile = new EmbeddingsIdentity.Profile(tutor.profileId(), "Nguyễn Gia Sư dạy đại số, thư tutor@example.test",
                List.of("Nguyễn Gia Sư"));
        when(identity.profiles(isNull(), eq(100))).thenReturn(List.of(profile));
        when(identity.profile(tutor.profileId())).thenReturn(Optional.of(profile));
        assertThat(service.scan()).isEqualTo(1);
        assertThat(service.scan()).isZero();
        var claims = service.claim(100, 30);
        var claimed = claims.stream().filter(c -> !c.taskId().equals(taskId)).findFirst().orElseThrow();
        var input = service.input(claimed.taskId(), claimed.fencingToken());
        assertThat(input.subject()).isEqualTo("TUTOR_PROFILE");
        assertThat(input.text()).startsWith("passage: ").contains("dạy đại số").doesNotContain("Nguyễn", "example");
        service.store(claimed.taskId(), claimed.fencingToken(), input.contentSha256(), input.configVersion(), Collections.nCopies(384, 0.25));
        assertThat(jdbc.sql("select content_sha256 from tutor_profile_embeddings where profile_id=?").param(tutor.profileId()).query(String.class).single())
                .isEqualTo(input.contentSha256());
        assertThat(service.scan()).isZero();
    }

    @Test void M3_simultaneous_claimers_receive_one_lease_only() throws Exception {
        try (var executor = Executors.newFixedThreadPool(2)) {
            var start = new CyclicBarrier(2);
            Callable<List<Embeddings.Claimed>> claim = () -> { start.await(10, TimeUnit.SECONDS); return service.claim(1, 30); };
            var a = executor.submit(claim); var b = executor.submit(claim);
            assertThat(a.get(15, TimeUnit.SECONDS).size() + b.get(15, TimeUnit.SECONDS).size()).isEqualTo(1);
            assertThat(jdbc.sql("select lease_token from embedding_tasks where id=?").param(taskId).query(Long.class).single()).isEqualTo(1);
        }
    }

    @Test void INV44_completed_content_can_return_without_reusing_the_old_lease_token() throws Exception {
        String original = jdbc.sql("select goal from need_versions where id=?").param(need.versionId()).query(String.class).single();
        claim().andExpect(status().isOk());
        submit(body(1, sha, "e5s-v1", 384)).andExpect(status().isNoContent());
        jdbc.sql("update need_versions set goal='Mục tiêu mới về hình học' where id=?").param(need.versionId()).update();
        assertThat(service.scan()).isEqualTo(1);
        var second = service.claim(1, 30).getFirst();
        var content = service.input(second.taskId(), second.fencingToken());
        service.store(second.taskId(), second.fencingToken(), content.contentSha256(), content.configVersion(), Collections.nCopies(384, 0.25));
        jdbc.sql("update need_versions set goal=? where id=?").params(original, need.versionId()).update();
        assertThat(service.scan()).isEqualTo(1);
        claim().andExpect(status().isOk()).andExpect(jsonPath("$.taskId").value(taskId.toString()))
                .andExpect(jsonPath("$.fencingToken").value(2));
        submit(body(1, sha, "e5s-v1", 384)).andExpect(status().isConflict());
        submit(body(2, sha, "e5s-v1", 384)).andExpect(status().isNoContent());
        assertThat(jdbc.sql("select content_sha256 from need_version_embeddings where need_version_id=?")
                .param(need.versionId()).query(String.class).single()).isEqualTo(sha);
    }

    @Test void M3_overlapping_schedule_uses_database_advisory_lock() throws Exception {
        var locked = new CountDownLatch(1); var release = new CountDownLatch(1);
        try (var executor = Executors.newSingleThreadExecutor()) {
            var held = executor.submit(() -> tx.executeWithoutResult(s -> {
                jdbc.sql("select pg_advisory_xact_lock(170062)").query(Object.class).single();
                locked.countDown();
                try { assertThat(release.await(15, TimeUnit.SECONDS)).isTrue(); }
                catch (InterruptedException ex) { Thread.currentThread().interrupt(); throw new IllegalStateException(ex); }
            }));
            try {
                assertThat(locked.await(10, TimeUnit.SECONDS)).isTrue();
                assertThat(service.scan()).isZero();
                verify(identity, never()).profiles(any(), anyInt());
            } finally { release.countDown(); }
            held.get(15, TimeUnit.SECONDS);
        }
    }
    @Test void M13_confirmation_enqueue_never_calls_identity_and_input_resolves_pending_hash() throws Exception {
        jdbc.sql("delete from embedding_tasks").update();
        clearInvocations(identity);
        service.enqueueNeed(need.versionId()); service.enqueueNeed(need.versionId());
        verifyNoInteractions(identity);
        taskId=jdbc.sql("select id from embedding_tasks where subject_id=?").param(need.versionId()).query(UUID.class).single();
        assertThat(jdbc.sql("select content_sha256 from embedding_tasks where id=?").param(taskId).query(String.class).single()).isEqualTo("0".repeat(64));
        claim().andExpect(status().isOk());
        input(1).andExpect(status().isOk()).andExpect(jsonPath("$.contentSha256").value(sha));
        submit(body(1,sha,"e5s-v1",384)).andExpect(status().isNoContent());
    }
    @Test void M13_family_overflow_marks_task_failed_without_unfiltered_input_or_500() throws Exception {
        claim().andExpect(status().isOk());
        when(identity.familyNames(need.student().id())).thenThrow(new com.tutorbridge.platform.api.ApiException(
                org.springframework.http.HttpStatus.SERVICE_UNAVAILABLE,"EMBEDDING_FAMILY_LIMIT","Không thể lọc đủ tên gia đình."));
        input(1).andExpect(status().isServiceUnavailable());
        assertThat(jdbc.sql("select state from embedding_tasks where id=?").param(taskId).query(String.class).single()).isEqualTo("FAILED");
        assertThat(vectors()).isZero();
    }
    @Test void M13_scan_releases_transaction_per_profile_page_and_uses_tutor_cursor() {
        var page=java.util.stream.IntStream.range(0,100).mapToObj(i -> new EmbeddingsIdentity.Profile(
                UUID.randomUUID(),"Profile",List.of("Name"),UUID.randomUUID(),List.of(),List.of(),List.of())).toList();
        UUID next=page.getLast().tutorId();
        var transactions=new java.util.ArrayList<Long>();
        when(identity.profiles(null,100)).thenAnswer(call -> {
            transactions.add(jdbc.sql("select txid_current()").query(Long.class).single()); return page;
        });
        when(identity.profiles(next,100)).thenAnswer(call -> {
            transactions.add(jdbc.sql("select txid_current()").query(Long.class).single()); return List.of();
        });
        service.scan();
        assertThat(transactions).hasSize(2).doesNotHaveDuplicates();
        verify(identity).profiles(next,100);
        verify(identity,never()).profiles(page.getLast().profileId(),100);
    }
    @Test void M13_scan_does_not_duplicate_leased_pending_task_before_input_resolves() throws Exception {
        jdbc.sql("delete from embedding_tasks").update();
        service.enqueueNeed(need.versionId());
        taskId=jdbc.sql("select id from embedding_tasks where subject_id=?").param(need.versionId()).query(UUID.class).single();
        claim().andExpect(status().isOk());
        assertThat(service.scan()).isZero();
        assertThat(jdbc.sql("select count(*) from embedding_tasks where subject_id=?").param(need.versionId()).query(Integer.class).single()).isEqualTo(1);
        input(1).andExpect(status().isOk()).andExpect(jsonPath("$.contentSha256").value(sha));
        submit(body(1,sha,"e5s-v1",384)).andExpect(status().isNoContent());
    }
}
