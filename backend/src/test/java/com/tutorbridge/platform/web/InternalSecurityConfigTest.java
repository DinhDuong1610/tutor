package com.tutorbridge.platform.web;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tutorbridge.TestSessions;
import com.tutorbridge.platform.api.Actor;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/** serviceAuth of contracts/internal-openapi.yaml: only a token whose SHA-256 is configured gets in. */
@WebMvcTest(controllers = InternalSecurityConfigTest.Probe.class)
@Import({InternalSecurityConfigTest.Probe.class, WebSecurityTestConfig.class})
@TestPropertySource(properties = "tutorbridge.internal.token-hashes=" + InternalSecurityConfigTest.OLD_HASH + ","
        + InternalSecurityConfigTest.NEW_HASH)
class InternalSecurityConfigTest {

    // Test-only values, never used outside this class.
    static final String OLD_TOKEN = "test-service-token-old-0123456789abcdef0123456789";
    static final String NEW_TOKEN = "test-service-token-new-0123456789abcdef0123456789";
    static final String OLD_HASH = "13dc7fcaea13024bfbaa584e84a57ae0def1c4915b2d35dc577ea0874352d4cf";
    static final String NEW_HASH = "c46a8c8715ddcd2f5a70812c2ef2f3389e70d7b85cfde97d953f0f5505cd671a";

    @RestController
    static class Probe {

        @GetMapping("/internal/v1/probe")
        Map<String, Boolean> probe() {
            return Map.of("ok", true);
        }

        @PostMapping("/internal/v1/probe")
        Map<String, Boolean> write() {
            return Map.of("ok", true);
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    TestSessions sessions;

    @Test
    void no_token_is_a_401_problem() throws Exception {
        mvc.perform(get("/internal/v1/probe"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentType(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.code").value("SERVICE_AUTHENTICATION_REQUIRED"));
    }

    @Test
    void both_configured_tokens_are_accepted_during_rotation_and_writes_need_no_csrf() throws Exception {
        mvc.perform(get("/internal/v1/probe").header("Authorization", "Bearer " + OLD_TOKEN)).andExpect(status().isOk());
        mvc.perform(post("/internal/v1/probe").header("Authorization", "Bearer " + NEW_TOKEN)).andExpect(status().isOk());
    }

    @Test
    void an_unknown_token_or_a_user_session_is_a_401() throws Exception {
        mvc.perform(get("/internal/v1/probe").header("Authorization", "Bearer some-other-token"))
                .andExpect(status().isUnauthorized());
        String userToken = sessions.open(TestSessions.actor(Actor.Role.ADMIN));
        mvc.perform(get("/internal/v1/probe").header("Authorization", "Bearer " + userToken))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void the_service_token_opens_no_user_endpoint() throws Exception {
        mvc.perform(get("/probe/anything").header("Authorization", "Bearer " + OLD_TOKEN))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void a_malformed_hash_stops_the_start() {
        assertThatThrownBy(() -> InternalSecurityConfig.parse(List.of("not-hex")))
                .isInstanceOf(IllegalStateException.class);
    }

    @Test
    void hashes_are_sha256_of_the_utf8_token() {
        org.assertj.core.api.Assertions.assertThat(HexFormat.of().formatHex(InternalSecurityConfig.sha256(OLD_TOKEN)))
                .isEqualTo(OLD_HASH);
    }
}
