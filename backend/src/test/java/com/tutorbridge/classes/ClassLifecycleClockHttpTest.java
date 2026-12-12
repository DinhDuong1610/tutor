package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

@org.springframework.context.annotation.Import(TutorCalendarReplayHttpTest.MovableClockConfig.class)
class ClassLifecycleClockHttpTest extends ClassCommandHttpSupport {

    @Autowired TutorCalendarReplayHttpTest.MovableClock clock;
    @org.junit.jupiter.api.AfterEach void resetClock() { clock.reset(); }
    @Test void AC_UC08_02_exact_start_is_not_future_but_one_nanosecond_before_is() throws Exception {
        Made m=made(); clock.set(m.start());
        command(m.parent(),"/api/v1/sessions/"+m.sessionId()+"/cancel",UUID.randomUUID().toString(),"\"1\"","{\"reason\":\"Busy\"}").andExpect(status().isConflict());
        clock.set(m.start().minusNanos(1));
        command(m.parent(),"/api/v1/sessions/"+m.sessionId()+"/cancel",UUID.randomUUID().toString(),"\"1\"","{\"reason\":\"Busy\"}").andExpect(status().isOk());
    }
    @Test void AC_UC08_03_end_at_exact_start_preserves_that_session() throws Exception {
        Made m=made(); clock.set(m.start());
        command(m.parent(),"/api/v1/classes/"+m.classId()+"/end",UUID.randomUUID().toString(),"\"1\"","{\"reason\":\"Stop lessons\"}")
                .andExpect(status().isOk()).andExpect(jsonPath("$.cancelledFutureSessions").value(3));
        assertThat(count("select count(*) from lesson_sessions where id=? and state='SCHEDULED'",m.sessionId())).isEqualTo(1);
    }
}
