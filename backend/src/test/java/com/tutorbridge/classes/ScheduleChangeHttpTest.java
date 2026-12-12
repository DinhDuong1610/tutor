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

class ScheduleChangeHttpTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired List<OutboxHandler> handlers;
    record Made(UUID classId, UUID sessionId, Actor parent, Actor tutor, Instant start) {}

    private Made made() {
        OfferFixture f = new OfferFixture(jdbc, tx);
        var need = f.need(f.student());
        var tutor = f.tutor();
        UUID offer = f.offer(need, tutor);
        UUID classId = accept.accept(tutor.id(), offer, 1, UUID.randomUUID().toString()).id();
        UUID session = jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal limit 1")
                .param(classId).query(UUID.class).single();
        Instant start = jdbc.sql("select lower(during) from lesson_sessions where id=?").param(session).query(Instant.class).single();
        return new Made(classId, session, new Actor(need.student().parentId(), Actor.Role.PARENT, UUID.randomUUID()),
                new Actor(tutor.id(), Actor.Role.TUTOR, UUID.randomUUID()), start);
    }

    private String input(Made m, String kind, Instant start) {
        return """
                {"kind":"%s","originalSessionId":"%s","originalSessionRevision":1,
                 "proposedDuring":{"start":"%s","end":"%s"},"reason":"Đổi giờ học"}
                """.formatted(kind, m.sessionId(), start, start.plusSeconds(5400));
    }

    private ResultActions command(Actor actor, String path, String key, String version, String body) throws Exception {
        MockHttpServletRequestBuilder r = post(path).contentType(MediaType.APPLICATION_JSON).content(body);
        if (actor != null) r.with(sessions().as(actor));
        if (key != null) r.header("Idempotency-Key", key);
        if (version != null) r.header("If-Match", version);
        return mvc.perform(r).andExpect(Contract.matches());
    }
    private ResultActions propose(Made m, Actor actor, String key, String body) throws Exception {
        return command(actor, "/api/v1/classes/"+m.classId()+"/schedule-change-requests", key, "\"1\"", body);
    }
    private UUID proposed(Made m, Actor actor, Instant start) throws Exception {
        return UUID.fromString(JsonPath.read(propose(m, actor, UUID.randomUUID().toString(), input(m,"RESCHEDULE",start))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(), "$.id"));
    }
    private ResultActions respond(Actor actor, UUID id, String action, String key, String version) throws Exception {
        return command(actor,"/api/v1/schedule-change-requests/"+id+"/"+action,key,version,
                action.equals("accept") ? "{\"acceptUnchanged\":true}" : "{\"reason\":\"Bận việc\"}");
    }
    private ResultActions read(Actor actor, String path) throws Exception {
        var r=get(path);
        if (actor != null) r.with(sessions().as(actor));
        return mvc.perform(r).andExpect(Contract.matches());
    }
    private int count(String sql, Object... params) { return jdbc.sql(sql).params(params).query(Integer.class).single(); }

    @Test void AC_UC08_01_reschedule_keeps_booking_until_accept_and_replays_without_duplicate_effects() throws Exception {
        Made m=made();
        String body=input(m,"RESCHEDULE",m.start().plusSeconds(7200));
        String key=UUID.randomUUID().toString();
        String json=propose(m,m.parent(),key,body).andExpect(status().isCreated())
                .andExpect(header().string("ETag","\"1\"")) .andReturn().getResponse().getContentAsString();
        UUID id=UUID.fromString(JsonPath.read(json,"$.id"));
        propose(m,m.parent(),key,body).andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(id.toString()));
        propose(m,m.parent(),UUID.randomUUID().toString(),body).andExpect(status().isConflict());
        propose(m,m.parent(),key,input(m,"RESCHEDULE",m.start().plusSeconds(10800))).andExpect(status().isConflict());
        assertThat(count("select count(*) from resource_bookings where session_id=? and active and lower(during)=?",m.sessionId(),java.sql.Timestamp.from(m.start()))).isEqualTo(2);
        String acceptKey=UUID.randomUUID().toString();
        respond(m.tutor(),id,"accept",acceptKey,"\"1\"").andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("APPLIED")).andExpect(jsonPath("$.resultSessionId").value(m.sessionId().toString()));
        respond(m.tutor(),id,"accept",acceptKey,"\"1\"").andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        assertThat(count("select count(*) from session_schedule_history where request_id=?",id)).isEqualTo(1);
        assertThat(count("select count(*) from resource_bookings where session_id=? and active and lower(during)=?",m.sessionId(),java.sql.Timestamp.from(m.start().plusSeconds(7200)))).isEqualTo(2);
        read(m.parent(),"/api/v1/schedule-change-requests/"+id).andExpect(status().isOk());
        read(m.tutor(),"/api/v1/classes/"+m.classId()+"/schedule-change-requests?limit=1").andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
    }

    @Test void AC_UC08_01_family_and_role_matrix_and_counterparty_rules() throws Exception {
        Made m=made();
        UUID id=proposed(m,m.parent(),m.start().plusSeconds(7200));
        for (Actor stranger : List.of(newActor(Actor.Role.PARENT),newActor(Actor.Role.TUTOR))) {
            read(stranger,"/api/v1/schedule-change-requests/"+id).andExpect(status().isNotFound());
            read(stranger,"/api/v1/classes/"+m.classId()+"/schedule-change-requests").andExpect(status().isNotFound());
            propose(m,stranger,UUID.randomUUID().toString(),input(m,"RESCHEDULE",m.start())).andExpect(status().isNotFound());
            for (String action:List.of("accept","reject","cancel")) respond(stranger,id,action,UUID.randomUUID().toString(),"\"1\"").andExpect(status().isNotFound());
        }
        read(null,"/api/v1/schedule-change-requests/"+id).andExpect(status().isUnauthorized());
        read(newActor(Actor.Role.STUDENT),"/api/v1/schedule-change-requests/"+id).andExpect(status().isForbidden());
        read(newActor(Actor.Role.ADMIN),"/api/v1/schedule-change-requests/"+id).andExpect(status().isForbidden());
        respond(m.parent(),id,"accept",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isForbidden());
        respond(m.parent(),id,"reject",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isForbidden());
        respond(m.tutor(),id,"cancel",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isForbidden());
        Made other=made();
        String wrong=input(m,"RESCHEDULE",m.start().plusSeconds(7200)).replace(m.sessionId().toString(),other.sessionId().toString());
        propose(m,m.parent(),UUID.randomUUID().toString(),wrong).andExpect(status().isNotFound());
    }

    @Test void AC_UC08_01_reject_withdraw_pagination_and_notifications_to_other_party() throws Exception {
        Made m=made();
        UUID first=proposed(m,m.parent(),m.start().plusSeconds(7200));
        respond(m.tutor(),first,"reject",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isOk()).andExpect(jsonPath("$.state").value("REJECTED"));
        UUID second=proposed(m,m.tutor(),m.start().plusSeconds(10800));
        respond(m.tutor(),second,"cancel",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isOk()).andExpect(jsonPath("$.state").value("CANCELLED"));
        String page=read(m.parent(),"/api/v1/classes/"+m.classId()+"/schedule-change-requests?limit=1").andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        String cursor=JsonPath.read(page,"$.nextCursor");
        read(m.parent(),"/api/v1/classes/"+m.classId()+"/schedule-change-requests?limit=1&cursor="+cursor).andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(first.toString()));
        List<OutboxQueue.ClaimedEvent> events=jdbc.sql("""
                select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts
                from outbox_events where aggregate_id in (?,?)
                """).params(first,second).query(OutboxQueue.ClaimedEvent.class).list();
        for (var e:events) {
            var h=handlers.stream().filter(x->x.eventType().equals(e.eventType())).findFirst().orElseThrow();
            h.handle(e); h.handle(e);
        }
        assertThat(count("select count(*) from notifications where target_id in (?,?)",first,second)).isEqualTo(4);
        assertThat(count("select count(*) from notifications where target_id=? and recipient_id=?",first,m.parent().accountId())).isEqualTo(1);
        assertThat(count("select count(*) from session_schedule_history where session_id=?",m.sessionId())).isZero();
    }

    @Test void AC_UC08_01_conflict_rollback_keeps_old_schedule_and_receipt_outbox_history_absent() throws Exception {
        Made m=made();
        Instant occupied=m.start().plusSeconds(7*86400);
        UUID id=proposed(m,m.parent(),occupied);
        int before=count("select count(*) from outbox_events where aggregate_id=?",id);
        respond(m.tutor(),id,"accept",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
        assertThat(count("select count(*) from resource_bookings where session_id=? and active and lower(during)=?",m.sessionId(),java.sql.Timestamp.from(m.start()))).isEqualTo(2);
        assertThat(count("select count(*) from session_schedule_history where request_id=?",id)).isZero();
        assertThat(count("select count(*) from outbox_events where aggregate_id=?",id)).isEqualTo(before);
        assertThat(count("select count(*) from command_receipts where actor_id=? and command_type='ACCEPT_SCHEDULE_CHANGE'",m.tutor().accountId())).isZero();
        read(m.parent(),"/api/v1/schedule-change-requests/"+id).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("PENDING"));
    }

    @Test void AC_UC08_01_stale_missing_headers_expired_invalid_duration_and_unavailable_calendar() throws Exception {
        Made m=made(); UUID id=proposed(m,m.tutor(),m.start().plusSeconds(7200));
        respond(m.parent(),id,"accept",null,"\"1\"").andExpect(status().isBadRequest());
        respond(m.parent(),id,"accept",UUID.randomUUID().toString(),null).andExpect(status().isPreconditionRequired());
        respond(m.parent(),id,"accept",UUID.randomUUID().toString(),"\"2\"").andExpect(status().isPreconditionFailed());
        String invalid=input(m,"RESCHEDULE",m.start()).replace(m.start().plusSeconds(5400).toString(),m.start().plusSeconds(3600).toString());
        propose(m,m.parent(),UUID.randomUUID().toString(),invalid).andExpect(status().isUnprocessableContent());
        jdbc.sql("update calendars set effective=false where owner_kind='TUTOR' and owner_id=?").param(m.tutor().accountId()).update();
        respond(m.parent(),id,"accept",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
        jdbc.sql("update schedule_change_requests set created_at=now()-interval '49 hours',expires_at=now()-interval '1 hour' where id=?").param(id).update();
        respond(m.parent(),id,"accept",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("REQUEST_EXPIRED"));
    }

    @Test void AC_UC08_04_makeup_creates_linked_session_and_preserves_original() throws Exception {
        Made m=made();
        jdbc.sql("update lesson_sessions set state='CANCELLED' where id=?").param(m.sessionId()).update();
        UUID id=UUID.fromString(JsonPath.read(propose(m,m.parent(),UUID.randomUUID().toString(),input(m,"MAKEUP",m.start().plusSeconds(7200)))
                .andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id"));
        respond(m.tutor(),id,"accept",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isOk()).andExpect(jsonPath("$.state").value("APPLIED"));
        assertThat(count("select count(*) from lesson_sessions where makeup_for_id=? and state='SCHEDULED'",m.sessionId())).isEqualTo(1);
        assertThat(count("select count(*) from lesson_sessions where id=? and state='CANCELLED'",m.sessionId())).isEqualTo(1);
        assertThat(count("select count(*) from resource_bookings where session_id=? and active",m.sessionId())).isZero();
    }

    @Test void AC_UC08_01_expiry_is_visible_and_allows_new_request_but_old_session_revision_does_not() throws Exception {
        Made m=made(); UUID old=proposed(m,m.parent(),m.start().plusSeconds(7200));
        jdbc.sql("update schedule_change_requests set created_at=now()-interval '49 hours',expires_at=now()-interval '1 hour' where id=?").param(old).update();
        read(m.parent(),"/api/v1/schedule-change-requests/"+old).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("EXPIRED"));
        UUID fresh=proposed(m,m.parent(),m.start().plusSeconds(10800));
        assertThat(count("select count(*) from schedule_change_requests where id=? and state='EXPIRED'",old)).isEqualTo(1);
        jdbc.sql("update lesson_sessions set revision=revision+1 where id=?").param(m.sessionId()).update();
        respond(m.tutor(),fresh,"accept",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isPreconditionFailed());
        propose(m,m.tutor(),UUID.randomUUID().toString(),input(m,"RESCHEDULE",m.start().plusSeconds(7200))).andExpect(status().isPreconditionFailed());
        assertThat(count("select count(*) from session_schedule_history where session_id=?",m.sessionId())).isZero();
    }

    @Test void AC_UC08_01_write_roles_unauthenticated_and_current_access_on_replay() throws Exception {
        Made m=made(); String body=input(m,"RESCHEDULE",m.start().plusSeconds(7200));
        propose(m,null,UUID.randomUUID().toString(),body).andExpect(status().isUnauthorized());
        for (Actor.Role role:List.of(Actor.Role.STUDENT,Actor.Role.ADMIN)) {
            Actor actor=newActor(role);
            propose(m,actor,UUID.randomUUID().toString(),body).andExpect(status().isForbidden());
        }
        String key=UUID.randomUUID().toString();
        UUID id=UUID.fromString(JsonPath.read(propose(m,m.parent(),key,body).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id"));
        for (Actor.Role role:List.of(Actor.Role.STUDENT,Actor.Role.ADMIN)) {
            for (String action:List.of("accept","reject","cancel")) respond(newActor(role),id,action,UUID.randomUUID().toString(),"\"1\"").andExpect(status().isForbidden());
        }
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(m.parent().accountId()).update();
        propose(m,m.parent(),key,body).andExpect(status().isNotFound());
        read(m.parent(),"/api/v1/schedule-change-requests/"+id).andExpect(status().isNotFound());
    }
}
