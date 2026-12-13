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
import java.util.ArrayList;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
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
    final List<Actor> staffActors=new ArrayList<>();
    static final String BODY="{\"category\":\"ACCOUNT\",\"description\":\"Yêu cầu hỗ trợ thử nghiệm\"}";

    @BeforeEach void setup() {
        parent=newActor(Actor.Role.PARENT);
        stranger=newActor(Actor.Role.PARENT);
    }

    @AfterEach void revokeTestStaff() {
        for (Actor actor : staffActors) {
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null")
                    .param(actor.accountId()).update();
        }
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

    @Test void AC_UC14_03_capability_queues_and_filters_never_widen_access() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), support=staff("SUPPORT"), other=staff("SUPPORT");
        String mine=createId(), theirs=createId(), unassigned=createId();
        assign(manager,mine,support,1,key()).andExpect(status().isOk());
        assign(manager,theirs,other,1,key()).andExpect(status().isOk());
        request(support,get("/api/v1/support/cases?queue=ASSIGNED_TO_ME")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].id").value(mine));
        request(support,get("/api/v1/support/cases?queue=ASSIGNED_TO_ME").param("assigneeId",other.accountId().toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(manager,get("/api/v1/support/cases?queue=UNASSIGNED")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items[*].id").value(org.hamcrest.Matchers.hasItem(unassigned)))
                .andExpect(jsonPath("$.items[*].id").value(org.hamcrest.Matchers.not(org.hamcrest.Matchers.hasItem(mine))));
        String page=request(manager,get("/api/v1/support/cases?queue=ALL&limit=1")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1)).andReturn().getResponse().getContentAsString();
        request(manager,get("/api/v1/support/cases?queue=ALL&limit=1").param("cursor",(String)JsonPath.read(page,"$.nextCursor")))
                .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(org.hamcrest.Matchers.not((String)JsonPath.read(page,"$.items[0].id"))));
        request(support,get("/api/v1/support/cases?queue=ALL")).andExpect(status().isForbidden());
        request(support,get("/api/v1/support/cases?queue=UNASSIGNED")).andExpect(status().isForbidden());
        request(manager,get("/api/v1/support/cases?queue=ASSIGNED_TO_ME")).andExpect(status().isForbidden());
        request(support,get("/api/v1/support/cases/"+theirs)).andExpect(status().isNotFound());
        request(manager,get("/api/v1/support/cases/"+theirs)).andExpect(status().isNotFound());
        revoke(support,"SUPPORT");
        request(support,get("/api/v1/support/cases/"+mine)).andExpect(status().isNotFound());
    }

    @Test void AC_UC14_03_staff_directory_is_live_bounded_and_manager_only() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), a=staff("SUPPORT"), b=staff("SUPPORT"), revoked=staff("SUPPORT");
        revoke(revoked,"SUPPORT");
        request(a,get("/api/v1/admin/support-staff")).andExpect(status().isForbidden());
        List<String> seen=new ArrayList<>();
        String cursor=null;
        do {
            var next=get("/api/v1/admin/support-staff?limit=1");
            if (cursor!=null) next.param("cursor",cursor);
            String page=request(manager,next).andExpect(status().isOk())
                    .andExpect(jsonPath("$.items.length()").value(1)).andReturn().getResponse().getContentAsString();
            seen.add(JsonPath.read(page,"$.items[0].accountId"));
            cursor=JsonPath.read(page,"$.nextCursor");
        } while (cursor!=null);
        assertThat(seen).doesNotHaveDuplicates().contains(a.accountId().toString(),b.accountId().toString())
                .doesNotContain(revoked.accountId().toString(),manager.accountId().toString());
        request(manager,get("/api/v1/admin/support-staff?limit=51")).andExpect(status().isUnprocessableContent());
        request(manager,get("/api/v1/admin/support-staff?cursor=bad")).andExpect(status().isUnprocessableContent());
        revoke(manager,"MANAGE_SUPPORT");
        request(manager,get("/api/v1/admin/support-staff")).andExpect(status().isForbidden());
    }

    @Test void AC_UC14_03_assignment_is_receipted_audited_and_checks_current_staff() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), support=staff("SUPPORT"), other=staff("SUPPORT");
        String id=createId(), k=key();
        assign(support,id,support,1,key()).andExpect(status().isForbidden());
        assign(manager,id,parent,1,key()).andExpect(status().isUnprocessableContent());
        assign(manager,id,support,1,k).andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        assign(manager,id,support,1,k).andExpect(status().isOk());
        assign(manager,id,other,1,k).andExpect(status().isConflict());
        assign(manager,id,other,1,key()).andExpect(status().isPreconditionFailed());
        assertThat(count("audit_events","object_id",id)).isEqualTo(1);
        assertThat(count("support_case_events","case_id",id)).isEqualTo(1);
        assertThat(count("outbox_events","aggregate_id",id)).isEqualTo(1);
        assign(manager,id,other,2,key()).andExpect(status().isOk());
        assertThat(jdbc.sql("select previous_assignee_id from support_case_events where case_id=? and revision=3")
                .param(UUID.fromString(id)).query(UUID.class).single()).isEqualTo(support.accountId());
        assertThat(jdbc.sql("select assignee_id from support_case_events where case_id=? and revision=3")
                .param(UUID.fromString(id)).query(UUID.class).single()).isEqualTo(other.accountId());
        request(support,get("/api/v1/support/cases/"+id)).andExpect(status().isNotFound());
        revoke(other,"SUPPORT");
        assign(manager,id,other,3,key()).andExpect(status().isUnprocessableContent());
        revoke(manager,"MANAGE_SUPPORT");
        assign(manager,id,support,1,k).andExpect(status().isForbidden());
    }

    @Test void AC_UC14_03_assigned_messages_hide_internal_content_and_recheck_replay_access() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), support=staff("SUPPORT"), other=staff("SUPPORT");
        String id=createId(); assign(manager,id,support,1,key()).andExpect(status().isOk());
        String k=key(), body="{\"text\":\"Ghi chú riêng thử nghiệm\",\"audience\":\"INTERNAL_SUPPORT\"}";
        var response=append(support,id,2,k,body).andExpect(status().isCreated()).andReturn().getResponse();
        String operation=response.getHeader("X-Operation-Id");
        request(parent,get("/api/v1/support/cases/"+id+"/messages")).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        request(manager,get("/api/v1/support/cases/"+id+"/messages")).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1));
        append(manager,id,3,key(),"{\"text\":\"Không được gửi thay người xử lý\"}").andExpect(status().isNotFound());
        append(support,id,3,key(),"{\"text\":\"Phản hồi công khai thử\"}").andExpect(status().isCreated());
        assertThat(jdbc.sql("select count(*) from outbox_events where aggregate_id=? and payload->>'recipientId'=?")
                .params(UUID.fromString(id),parent.accountId().toString()).query(Integer.class).single()).isEqualTo(1);
        assign(manager,id,other,4,key()).andExpect(status().isOk());
        append(support,id,2,k,body).andExpect(status().isNotFound());
        request(support,get("/api/v1/operations/"+operation)).andExpect(status().isOk())
                .andExpect(jsonPath("$.resultId").isEmpty()).andExpect(jsonPath("$.resultType").isEmpty());
    }

    @Test void AC_UC14_04_transitions_require_assigned_support_and_preserve_resolution_history() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), support=staff("SUPPORT"), other=staff("SUPPORT");
        String id=createId(); assign(manager,id,support,1,key()).andExpect(status().isOk());
        transition(manager,id,2,key(),"IN_PROGRESS",null).andExpect(status().isForbidden());
        transition(other,id,2,key(),"IN_PROGRESS",null).andExpect(status().isForbidden());
        transition(parent,id,2,key(),"IN_PROGRESS",null).andExpect(status().isForbidden());
        transition(support,id,2,key(),"RESOLVED","Thử").andExpect(status().isConflict());
        String k=key();
        transition(support,id,2,k,"IN_PROGRESS",null).andExpect(status().isOk());
        transition(support,id,2,k,"IN_PROGRESS",null).andExpect(status().isOk());
        transition(support,id,2,key(),"WAITING_INFO",null).andExpect(status().isPreconditionFailed());
        transition(support,id,3,key(),"RESOLVED",null).andExpect(status().isUnprocessableContent());
        transition(support,id,3,key(),"WAITING_INFO",null).andExpect(status().isOk());
        transition(support,id,4,key(),"IN_PROGRESS",null).andExpect(status().isOk());
        transition(support,id,5,key(),"RESOLVED","Kết quả lần một").andExpect(status().isOk());
        transition(support,id,6,key(),"IN_PROGRESS",null).andExpect(status().isOk());
        transition(support,id,7,key(),"RESOLVED","Kết quả lần hai").andExpect(status().isOk());
        transition(support,id,8,key(),"CLOSED",null).andExpect(status().isOk()).andExpect(jsonPath("$.resolution").value("Kết quả lần hai"));
        transition(support,id,9,key(),"IN_PROGRESS",null).andExpect(status().isConflict());
        assertThat(jdbc.sql("select result from support_case_events where case_id=? and to_state='RESOLVED' order by revision")
                .param(UUID.fromString(id)).query(String.class).list()).containsExactly("Kết quả lần một","Kết quả lần hai");
        assertThat(count("audit_events","object_id",id)).isEqualTo(8);
        assertThat(count("outbox_events","aggregate_id",id)).isEqualTo(8);
    }

    @Test void AC_UC14_03_concurrent_assignment_has_one_winner_and_revocation_blocks_transition_replay() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), support=staff("SUPPORT"); String id=createId();
        var results=Concurrently.atOnce(2,i -> assign(manager,id,support,1,key()).andReturn().getResponse().getStatus());
        assertThat(results).containsExactlyInAnyOrder(200,412);
        String k=key(); transition(support,id,2,k,"IN_PROGRESS",null).andExpect(status().isOk());
        revoke(support,"SUPPORT");
        transition(support,id,2,k,"IN_PROGRESS",null).andExpect(status().isForbidden());
        assertThat(count("audit_events","object_id",id)).isEqualTo(2);
    }

    @Test void AC_UC14_04_concurrent_transitions_emit_one_audit_and_notification_and_handlers_dedupe() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), support=staff("SUPPORT"); String id=createId();
        assign(manager,id,support,1,key()).andExpect(status().isOk());
        transition(support,id,2,key(),"IN_PROGRESS",null).andExpect(status().isOk());
        var results=Concurrently.atOnce(2,i -> transition(support,id,3,key(),"RESOLVED","Kết quả thử")
                .andReturn().getResponse().getStatus());
        assertThat(results).containsExactlyInAnyOrder(200,412);
        assertThat(count("audit_events","object_id",id)).isEqualTo(3);
        var events=jdbc.sql("""
                select id,aggregate_type,aggregate_id,event_type,payload::text as payload,dedupe_key,attempts
                from outbox_events where aggregate_id=?
                """).param(UUID.fromString(id)).query(ClaimedEvent.class).list();
        assertThat(events).hasSize(3);
        for (var event : events) {
            assertThat(event.payload()).doesNotContain("Kết quả thử","Lý do thử nghiệm");
            var handler=handlers.stream().filter(h -> h.eventType().equals(event.eventType())).findFirst().orElseThrow();
            handler.handle(event); handler.handle(event);
        }
        assertThat(count("notifications","target_id",id)).isEqualTo(3);
    }

    @Test void AC_UC14_03_admin_commands_require_headers_valid_input_and_active_assignee() throws Exception {
        Actor manager=staff("MANAGE_SUPPORT"), support=staff("SUPPORT"); String id=createId();
        String body="{\"assigneeId\":\""+support.accountId()+"\"}";
        request(manager,post("/api/v1/admin/cases/"+id+"/assign").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isBadRequest());
        request(manager,post("/api/v1/admin/cases/"+id+"/assign").header("Idempotency-Key",key())
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isPreconditionRequired());
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(support.accountId()).update();
        assign(manager,id,support,1,key()).andExpect(status().isUnprocessableContent());
        transition(manager,id,1,key(),"IN_PROGRESS",null).andExpect(status().isForbidden());
        assertThat(count("support_case_events","case_id",id)).isZero();
        assertThat(count("audit_events","object_id",id)).isZero();
        assertThat(count("outbox_events","aggregate_id",id)).isZero();
    }

    private Actor staff(String capability) {
        Actor actor=newActor(Actor.Role.ADMIN);
        staffActors.add(actor);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,?,?)")
                .params(actor.accountId(),capability,actor.accountId()).update();
        return actor;
    }
    private void revoke(Actor actor,String capability) {
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability=?")
                .params(actor.accountId(),capability).update();
    }
    private int count(String table,String column,String id) {
        return jdbc.sql("select count(*) from "+table+" where "+column+"=?").param(UUID.fromString(id)).query(Integer.class).single();
    }
    private ResultActions assign(Actor actor,String id,Actor assignee,long revision,String k) throws Exception {
        return request(actor,post("/api/v1/admin/cases/"+id+"/assign").header("Idempotency-Key",k)
                .header("If-Match","\""+revision+"\"").contentType(MediaType.APPLICATION_JSON)
                .content("{\"assigneeId\":\""+assignee.accountId()+"\"}"));
    }
    private ResultActions transition(Actor actor,String id,long revision,String k,String state,String result) throws Exception {
        return request(actor,post("/api/v1/admin/cases/"+id+"/transition").header("Idempotency-Key",k)
                .header("If-Match","\""+revision+"\"").contentType(MediaType.APPLICATION_JSON)
                .content("{\"state\":\""+state+"\",\"reason\":\"Lý do thử nghiệm\""+(result==null ? "" : ",\"result\":\""+result+"\"")+"}"));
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
