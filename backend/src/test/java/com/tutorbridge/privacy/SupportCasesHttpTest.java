package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Contract;
import com.tutorbridge.Concurrently;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.OutboxHandler;
import com.tutorbridge.platform.api.OutboxQueue.ClaimedEvent;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

class SupportCasesHttpTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired List<OutboxHandler> handlers;
    Actor parent;
    Actor stranger;
    static final String BODY="{\"category\":\"ACCOUNT\",\"description\":\"Yêu cầu hỗ trợ thử nghiệm\"}";

    @BeforeEach void setup() {
        parent=newActor(Actor.Role.PARENT);
        stranger=newActor(Actor.Role.PARENT);
    }

    @Test void AC_UC14_03_create_get_replay_and_different_payload() throws Exception {
        String key=key();
        var first=create(parent,key,BODY).andExpect(status().isCreated()).andExpect(header().string("ETag","\"1\""))
                .andExpect(jsonPath("$.reporterId").value(parent.accountId().toString()))
                .andExpect(jsonPath("$.state").value("NEW")).andReturn().getResponse();
        String id=JsonPath.read(first.getContentAsString(),"$.id");
        create(parent,key,BODY).andExpect(status().isCreated()).andExpect(jsonPath("$.id").value(id))
                .andExpect(header().string("X-Operation-Id",first.getHeader("X-Operation-Id")));
        create(parent,key,BODY.replace("ACCOUNT","CLASS")).andExpect(status().isConflict());
        request(parent,get("/api/v1/support/cases/"+id)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","private, no-store"));
        assertThat(jdbc.sql("select count(*) from support_cases where reporter_id=?").param(parent.accountId()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_03_cross_family_cannot_read_or_append_or_list() throws Exception {
        String id=createId();
        request(stranger,get("/api/v1/support/cases/"+id)).andExpect(status().isNotFound());
        request(stranger,get("/api/v1/support/cases/"+id+"/messages")).andExpect(status().isNotFound());
        append(stranger,id,1,key(),"{\"text\":\"Không được gửi\"}").andExpect(status().isNotFound());
        request(stranger,get("/api/v1/support/cases")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(null,get("/api/v1/support/cases/"+id)).andExpect(status().isUnauthorized());
        assertThat(messageCount(id)).isZero();
    }

    @Test void AC_UC14_03_internal_messages_never_reach_reporter_even_with_cursor() throws Exception {
        String id=createId();
        append(parent,id,1,key(),"{\"text\":\"Tin công khai 1\"}").andExpect(status().isCreated());
        append(parent,id,2,key(),"{\"text\":\"Tin công khai 2\"}").andExpect(status().isCreated());
        jdbc.sql("insert into support_messages(id,case_id,author_id,audience,body) values (?,?,?,'INTERNAL_SUPPORT','Ghi chú nội bộ thử')")
                .params(UUID.randomUUID(),UUID.fromString(id),stranger.accountId()).update();
        String page=request(parent,get("/api/v1/support/cases/"+id+"/messages?limit=1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].audience").value("REPORTER_AND_SUPPORT"))
                .andReturn().getResponse().getContentAsString();
        String cursor=JsonPath.read(page,"$.nextCursor");
        request(parent,get("/api/v1/support/cases/"+id+"/messages").param("limit","1").param("cursor",cursor))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].audience").value("REPORTER_AND_SUPPORT"))
                .andExpect(jsonPath("$.nextCursor").isEmpty());
        append(parent,id,3,key(),"{\"text\":\"Nội bộ\",\"audience\":\"INTERNAL_SUPPORT\"}")
                .andExpect(status().isForbidden());
        assertThat(messageCount(id)).isEqualTo(3);
    }

    @Test void AC_UC14_04_append_is_idempotent_checks_revision_and_never_resolves() throws Exception {
        String id=createId(); String key=key(); String message="{\"text\":\"Bổ sung thử\"}";
        append(parent,id,1,key,message).andExpect(status().isCreated()).andExpect(header().string("ETag","\"2\""));
        append(parent,id,1,key,message).andExpect(status().isCreated()).andExpect(header().string("ETag","\"2\""));
        append(parent,id,1,key(),message).andExpect(status().isPreconditionFailed());
        append(parent,id,1,key,"{\"text\":\"Đổi nội dung\"}").andExpect(status().isConflict());
        request(parent,get("/api/v1/support/cases/"+id)).andExpect(status().isOk())
                .andExpect(jsonPath("$.revision").value(2)).andExpect(jsonPath("$.state").value("NEW"));
        assertThat(messageCount(id)).isEqualTo(1);
    }

    @Test void AC_UC14_03_message_notifies_assignee_once_and_errors_emit_nothing() throws Exception {
        String id=createId(); Actor support=newActor(Actor.Role.ADMIN);
        jdbc.sql("update support_cases set assignee_id=? where id=?").params(support.accountId(),UUID.fromString(id)).update();
        String k=key(); String message="{\"text\":\"Thông tin riêng thử\"}";
        append(parent,id,1,k,message).andExpect(status().isCreated());
        append(parent,id,1,k,message).andExpect(status().isCreated());
        append(parent,id,1,key(),message).andExpect(status().isPreconditionFailed());
        append(stranger,id,2,key(),message).andExpect(status().isNotFound());
        var events=jdbc.sql("""
                select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts
                from outbox_events where aggregate_id=?
                """).param(UUID.fromString(id)).query(ClaimedEvent.class).list();
        assertThat(events).hasSize(1);
        assertThat(events.getFirst().payload()).doesNotContain("Thông tin riêng");
        var handler=handlers.stream().filter(h -> h.eventType().equals("SUPPORT_MESSAGE_APPENDED")).findFirst().orElseThrow();
        handler.handle(events.getFirst()); handler.handle(events.getFirst());
        assertThat(jdbc.sql("select count(*) from notifications where target_id=? and recipient_id=?")
                .params(UUID.fromString(id),support.accountId()).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_03_list_defaults_to_mine_filters_and_pages_without_widening() throws Exception {
        createId(); createId(); create(stranger,key(),BODY).andExpect(status().isCreated());
        String body=request(parent,get("/api/v1/support/cases?limit=1&state=NEW")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].reporterId").value(parent.accountId().toString()))
                .andReturn().getResponse().getContentAsString();
        String cursor=JsonPath.read(body,"$.nextCursor"); String firstId=JsonPath.read(body,"$.items[0].id");
        request(parent,get("/api/v1/support/cases").param("limit","1").param("cursor",cursor)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].id").value(org.hamcrest.Matchers.not(firstId)))
                .andExpect(jsonPath("$.nextCursor").isEmpty());
        request(parent,get("/api/v1/support/cases?state=RESOLVED")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(parent,get("/api/v1/support/cases").param("assigneeId",stranger.accountId().toString())).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        for (String queue : new String[]{"ASSIGNED_TO_ME","UNASSIGNED","ALL"}) {
            request(parent,get("/api/v1/support/cases").param("queue",queue)).andExpect(status().isForbidden());
        }
    }

    @Test void AC_UC14_03_related_class_requires_current_membership_including_ended_class() throws Exception {
        var fixture=new OfferFixture(jdbc,tx); var need=fixture.need(fixture.student()); var tutor=fixture.tutor();
        UUID classId=accept.accept(tutor.id(),fixture.offer(need,tutor),1,key()).id();
        Actor owner=new Actor(need.student().parentId(),Actor.Role.PARENT,UUID.randomUUID());
        String input="{\"category\":\"CLASS\",\"description\":\"Hỗ trợ lớp thử\",\"relatedClassId\":\""+classId+"\"}";
        create(stranger,key(),input).andExpect(status().isNotFound());
        create(owner,key(),input).andExpect(status().isCreated());
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        create(owner,key(),input).andExpect(status().isCreated());
    }

    @Test void AC_UC14_03_validation_and_headers_fail_without_business_writes() throws Exception {
        request(parent,post("/api/v1/support/cases").contentType(MediaType.APPLICATION_JSON).content(BODY)).andExpect(status().isBadRequest());
        create(parent,key(),"{\"category\":\"X\",\"description\":\" \"}").andExpect(status().isUnprocessableContent());
        create(parent,key(),BODY.replace("ACCOUNT","x".repeat(101))).andExpect(status().isUnprocessableContent());
        request(parent,get("/api/v1/support/cases?limit=51")).andExpect(status().isUnprocessableContent());
        request(parent,get("/api/v1/support/cases?cursor=wrong")).andExpect(status().isUnprocessableContent());
        String id=createId();
        request(parent,post("/api/v1/support/cases/"+id+"/messages").header("Idempotency-Key",key())
                .contentType(MediaType.APPLICATION_JSON).content("{\"text\":\"Thử\"}")).andExpect(status().isPreconditionRequired());
        assertThat(messageCount(id)).isZero();
    }

    @Test void AC_UC14_03_concurrent_create_with_same_key_commits_one_case() {
        String k=key();
        var results=Concurrently.atOnce(2,i -> create(parent,k,BODY).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString());
        String id=JsonPath.read(results.getFirst(),"$.id");
        assertThat((String)JsonPath.read(results.getLast(),"$.id")).isEqualTo(id);
        assertThat(jdbc.sql("select count(*) from support_cases where reporter_id=?").param(parent.accountId())
                .query(Integer.class).single()).isEqualTo(1);
    }

    @Test void AC_UC14_04_concurrent_messages_with_one_revision_have_one_winner() throws Exception {
        String id=createId();
        var results=Concurrently.atOnce(2,i -> append(parent,id,1,key(),"{\"text\":\"Bổ sung đồng thời\"}")
                .andReturn().getResponse().getStatus());
        assertThat(results).containsExactlyInAnyOrder(201,412);
        assertThat(messageCount(id)).isEqualTo(1);
    }

    @Test void AC_UC14_03_admin_role_alone_does_not_grant_access() throws Exception {
        String id=createId(); Actor admin=newActor(Actor.Role.ADMIN);
        request(admin,get("/api/v1/support/cases/"+id)).andExpect(status().isNotFound());
        append(admin,id,1,key(),"{\"text\":\"Không được gửi\"}").andExpect(status().isNotFound());
        request(admin,get("/api/v1/support/cases?queue=ALL")).andExpect(status().isForbidden());
    }

    private int messageCount(String id) {
        return jdbc.sql("select count(*) from support_messages where case_id=?").param(UUID.fromString(id)).query(Integer.class).single();
    }
    private String createId() throws Exception {
        return JsonPath.read(create(parent,key(),BODY).andExpect(status().isCreated()).andReturn().getResponse().getContentAsString(),"$.id");
    }
    private ResultActions create(Actor actor, String key, String body) throws Exception {
        return request(actor,post("/api/v1/support/cases").header("Idempotency-Key",key).contentType(MediaType.APPLICATION_JSON).content(body));
    }
    private ResultActions append(Actor actor, String id, long revision, String key, String body) throws Exception {
        return request(actor,post("/api/v1/support/cases/"+id+"/messages").header("Idempotency-Key",key)
                .header("If-Match","\""+revision+"\"").contentType(MediaType.APPLICATION_JSON).content(body));
    }
    private ResultActions request(Actor actor, MockHttpServletRequestBuilder request) throws Exception {
        if (actor!=null) request.with(sessions().as(actor));
        return mvc.perform(request).andExpect(Contract.matches());
    }
    private static String key() { return UUID.randomUUID().toString(); }
}
