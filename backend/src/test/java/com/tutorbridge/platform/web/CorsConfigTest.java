package com.tutorbridge.platform.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tutorbridge.TestSessions;
import com.tutorbridge.platform.api.Actor;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

/** The Expo web origin may call with a bearer token; no other origin, and never with cookies. */
@WebMvcTest(controllers = CorsConfigTest.Probe.class)
@Import({CorsConfigTest.Probe.class, WebSecurityTestConfig.class})
@TestPropertySource(properties = {"tutorbridge.security.cors-origins=http://localhost:8081",
        "tutorbridge.security.admin-origins=http://localhost:3000"})
class CorsConfigTest {

    private static final String EXPO_WEB = "http://localhost:8081";

    @RestController
    static class Probe {

        @GetMapping("/probe/cors")
        Map<String, Boolean> probe() {
            return Map.of("ok", true);
        }
    }

    @Autowired
    MockMvc mvc;

    @Autowired
    TestSessions sessions;

    @Test
    void the_expo_web_origin_passes_preflight_without_credentials() throws Exception {
        mvc.perform(options("/probe/cors").header("Origin", EXPO_WEB)
                        .header("Access-Control-Request-Method", "GET")
                        .header("Access-Control-Request-Headers", "authorization"))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", EXPO_WEB))
                .andExpect(header().doesNotExist("Access-Control-Allow-Credentials"));
    }

    @Test
    void the_admin_web_origin_is_not_refused_when_expo_web_is_listed() throws Exception {
        mvc.perform(options("/probe/cors").header("Origin", "http://localhost:3000")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isOk())
                .andExpect(header().doesNotExist("Access-Control-Allow-Credentials"));
    }

    @Test
    void another_origin_is_refused() throws Exception {
        mvc.perform(options("/probe/cors").header("Origin", "https://evil.test")
                        .header("Access-Control-Request-Method", "GET"))
                .andExpect(status().isForbidden());
    }

    @Test
    void a_bearer_call_from_expo_web_exposes_the_etag() throws Exception {
        String token = sessions.open(TestSessions.actor(Actor.Role.PARENT));
        mvc.perform(get("/probe/cors").header("Origin", EXPO_WEB).header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(header().string("Access-Control-Allow-Origin", EXPO_WEB))
                .andExpect(header().string("Access-Control-Expose-Headers", org.hamcrest.Matchers.containsString("ETag")));
    }
}
