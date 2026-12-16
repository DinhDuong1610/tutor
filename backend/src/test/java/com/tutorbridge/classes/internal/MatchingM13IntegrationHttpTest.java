package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.platform.api.Actor;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/**
 * End-to-end K14/K15/CR-017 verification: real confirmNeed, real EmbeddingIdentityAdapter (no @MockitoBean),
 * real /internal/v1 worker claim/input/submit, and real S-mode matching run sharing the exact same SHA-256.
 */
class MatchingM13IntegrationHttpTest extends HttpTest {
    private static final String WORKER_TOKEN = UUID.randomUUID().toString();
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.internal.token-hashes", () -> EmbeddingText.sha(WORKER_TOKEN));
    }

    @Autowired
    EmbeddingService embeddings;

    private List<String> previouslyActive;

    @BeforeEach
    void prepareConfig() {
        jdbc.sql("delete from embedding_tasks").update();
        previouslyActive = jdbc.sql("select version from embedding_configs where active").query(String.class).list();
        jdbc.sql("update embedding_configs set active=false where active and version<>'e5s-v1'").update();
        jdbc.sql("update embedding_configs set active=true where version='e5s-v1'").update();
    }

    @AfterEach
    void restoreConfig() {
        jdbc.sql("delete from embedding_tasks").update();
        jdbc.sql("update embedding_configs set active=false where active").update();
        for (String version : previouslyActive) {
            jdbc.sql("update embedding_configs set active=true where version=?").param(version).update();
        }
    }

    private UUID calendar(String ownerKind, UUID ownerId, LocalDate start) {
        UUID calendarId = UUID.randomUUID();
        jdbc.sql("insert into calendars(id, owner_kind, owner_id, version, effective, confirmed_at) values (?, ?, ?, 1, true, now())")
                .params(calendarId, ownerKind, ownerId).update();
        for (int i = 0; i < 28; i++) {
            OffsetDateTime from = start.plusDays(i).atTime(18, 0).atZone(VIETNAM).toOffsetDateTime().withOffsetSameInstant(ZoneOffset.UTC);
            OffsetDateTime to = start.plusDays(i).atTime(22, 0).atZone(VIETNAM).toOffsetDateTime().withOffsetSameInstant(ZoneOffset.UTC);
            jdbc.sql("insert into availability_windows(id, calendar_id, during, kind) values (?, ?, tstzrange(?, ?), 'AVAILABLE')")
                    .params(UUID.randomUUID(), calendarId, from, to).update();
        }
        return calendarId;
    }

    private String claimAndSubmit(UUID expectedSubjectId, List<Double> vector, String... requiredInInput) throws Exception {
        String claimed = mvc.perform(post("/internal/v1/tasks/claim")
                        .header("Authorization", "Bearer " + WORKER_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"workerId\":\"m13.integration\",\"kinds\":[\"EMBEDDING\"]}"))
                .andExpect(status().isOk())
                .andExpect(Contract.matchesInternal())
                .andExpect(jsonPath("$.kind").value("EMBEDDING"))
                .andReturn().getResponse().getContentAsString();
        UUID taskId = UUID.fromString(JsonPath.read(claimed, "$.taskId"));
        long token = ((Number) JsonPath.read(claimed, "$.fencingToken")).longValue();

        String inputBody = mvc.perform(get("/internal/v1/tasks/{id}/embedding-input", taskId)
                        .param("fencingToken", String.valueOf(token))
                        .header("Authorization", "Bearer " + WORKER_TOKEN))
                .andExpect(status().isOk())
                .andExpect(Contract.matchesInternal())
                .andExpect(jsonPath("$.subjectId").value(expectedSubjectId.toString()))
                .andReturn().getResponse().getContentAsString();

        String text = JsonPath.read(inputBody, "$.text");
        String sha = JsonPath.read(inputBody, "$.contentSha256");
        for (String expected : requiredInInput) {
            assertThat(text).contains(expected);
        }

        String submitPayload = """
                {"fencingToken":%d,"contentSha256":"%s","configVersion":"e5s-v1","vector":%s}
                """.formatted(token, sha, vector);
        mvc.perform(post("/internal/v1/tasks/{id}/embedding", taskId)
                        .header("Authorization", "Bearer " + WORKER_TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(submitPayload))
                .andExpect(status().isNoContent())
                .andExpect(Contract.matchesInternal());
        return inputBody;
    }

    @Test
    void M13_worker_submitted_embeddings_with_family_names_and_structured_profile_match_in_S_run() throws Exception {
        LocalDate start = LocalDate.now(VIETNAM).plusDays(1);
        Actor parent = newActor(Actor.Role.PARENT);
        jdbc.sql("update accounts set display_name='Phụ huynh Trần Minh' where id=?").param(parent.accountId()).update();
        UUID studentId = UUID.randomUUID();
        jdbc.sql("insert into students(id, parent_id, display_name) values (?, ?, 'Bé Gia Huy')")
                .params(studentId, parent.accountId()).update();
        calendar("STUDENT", studentId, start);

        String createNeedJson = """
                {
                  "goal": "Trần Minh muốn Bé Gia Huy luyện phương trình bậc nhất. Gọi 0912345678. Bé có ADHD cần lưu ý.",
                  "budgetVndSession": 10000,
                  "durationMinutes": 60,
                  "frequencyPer7Days": 1,
                  "cycleStartDate": "%s",
                  "teachingMode": "ONLINE",
                  "learningGoals": ["FOUNDATION", "CONSOLIDATE"],
                  "curriculum": "CANH_DIEU",
                  "teachingStyles": ["PATIENT_EXPLAINING"]
                }
                """.formatted(start);
        String createdNeed = mvc.perform(post("/api/v1/students/{studentId}/needs", studentId)
                        .with(sessions().as(parent))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(createNeedJson))
                .andExpect(status().isCreated())
                .andExpect(Contract.matches())
                .andReturn().getResponse().getContentAsString();
        UUID needId = UUID.fromString(JsonPath.read(createdNeed, "$.id"));
        UUID needVersionId = UUID.fromString(JsonPath.read(createdNeed, "$.versionId"));

        mvc.perform(post("/api/v1/needs/{needId}/confirm", needId)
                        .with(sessions().as(parent))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .header("If-Match", "\"1\"")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"confirmed\":true}"))
                .andExpect(status().isOk())
                .andExpect(Contract.matches());

        List<Double> unit384 = new ArrayList<>(Collections.nCopies(384, 0.0));
        unit384.set(0, 1.0);
        String needInput = claimAndSubmit(needVersionId, unit384, "query: ", "luyện phương trình bậc nhất");
        assertThat(needInput).doesNotContain("Trần Minh", "Gia Huy", "0912345678", "ADHD");

        Actor tutor = newActor(Actor.Role.TUTOR);
        jdbc.sql("update accounts set display_name='Cô Thu Hương' where id=?").param(tutor.accountId()).update();
        UUID profileId = UUID.randomUUID();
        jdbc.sql("""
                insert into tutor_profiles(id, tutor_id, version, status, description, experience_months, rate_vnd_60,
                    current, teaching_mode, learning_goals_taught, curricula, teaching_styles)
                values (?, ?, 1, 'APPROVED', ?, 36, 10000, true, 'ONLINE',
                    array['FOUNDATION','CONSOLIDATE']::text[],
                    array['CANH_DIEU']::text[],
                    array['PATIENT_EXPLAINING']::text[])
                """).params(profileId, tutor.accountId(),
                        "Thu Hương dạy đại số lớp 8 bám sát chương trình và giải thích kiên nhẫn.").update();
        calendar("TUTOR", tutor.accountId(), start);

        // Scan tutor profiles, keeping only this test's profile task queued so claim picks it directly.
        embeddings.scan();
        jdbc.sql("delete from embedding_tasks where subject_id <> ? and state='QUEUED'").param(profileId).update();
        String profileInput = claimAndSubmit(profileId, unit384,
                "passage: ", "FOUNDATION", "CONSOLIDATE", "CANH_DIEU", "PATIENT_EXPLAINING");
        assertThat(profileInput).doesNotContain("Thu Hương");

        String matchingBody = mvc.perform(post("/api/v1/needs/{needId}/matching-runs", needId)
                        .with(sessions().as(parent))
                        .header("Idempotency-Key", UUID.randomUUID().toString())
                        .header("If-Match", "\"2\"")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"mode\":\"S\",\"needVersionId\":\"" + needVersionId + "\"}"))
                .andExpect(status().isAccepted())
                .andExpect(Contract.matches())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.algorithmVersion").value("S-v2"))
                .andExpect(jsonPath("$.excludedMissingVector").value(0))
                .andReturn().getResponse().getContentAsString();

        List<String> candidateIds = JsonPath.read(matchingBody, "$.candidates[*].tutor.tutorId");
        assertThat(candidateIds).containsExactly(tutor.accountId().toString());
        assertThat((Double) JsonPath.read(matchingBody, "$.candidates[0].scores.s")).isEqualTo(1.0);
        assertThat((Double) JsonPath.read(matchingBody, "$.candidates[0].scores.m")).isEqualTo(1.0);
    }
}
