package com.tutorbridge.materials.worker.web;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.materials.worker.internal.ExtractionTasks;
import com.tutorbridge.platform.web.WebSecurityTestConfig;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

@WebMvcTest(ExtractionTaskController.class)
@Import(WebSecurityTestConfig.class)
class ExtractionTaskControllerTest {
    static final String TOKEN=UUID.randomUUID().toString();
    @DynamicPropertySource static void auth(DynamicPropertyRegistry registry) {
        registry.add("tutorbridge.internal.token-hashes",()->{
            try { return java.util.HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256")
                    .digest(TOKEN.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
            catch(java.security.NoSuchAlgorithmException ex) { throw new IllegalStateException(ex); }
        });
    }
    @Autowired MockMvc mvc;
    @MockitoBean ExtractionTasks tasks;
    @MockitoBean com.tutorbridge.materials.planning.api.PlanTasks plans;
    @MockitoBean com.tutorbridge.classes.api.Embeddings embeddings;
    @Test void TX08_empty_queue_is_204_with_real_service_security_chain() throws Exception {
        when(tasks.claim(any())).thenReturn(null);
        mvc.perform(post("/internal/v1/tasks/claim").header("Authorization","Bearer "+TOKEN)
                .contentType("application/json").content("{\"workerId\":\"test.worker\",\"kinds\":[\"EXTRACTION\"]}"))
                .andExpect(Contract.matchesInternal()).andExpect(status().isNoContent());
        verify(tasks).claim(new ExtractionTasks.Claim("test.worker",java.util.List.of("EXTRACTION")));
    }
    @Test void TX08_no_service_token_never_calls_handler() throws Exception {
        mvc.perform(post("/internal/v1/tasks/claim").contentType("application/json")
                .content("{\"workerId\":\"test.worker\",\"kinds\":[\"EXTRACTION\"]}"))
                .andExpect(Contract.matchesInternal()).andExpect(status().isUnauthorized());
        verifyNoInteractions(tasks);
    }
    @Test void TX08_invalid_service_payload_matches_internal_400_problem() throws Exception {
        mvc.perform(post("/internal/v1/tasks/claim").header("Authorization","Bearer "+TOKEN)
                .contentType("application/json").content("{\"workerId\":\"\",\"kinds\":[]}"))
                .andExpect(Contract.matchesInternal()).andExpect(status().isBadRequest());
        verifyNoInteractions(tasks);
    }
}
