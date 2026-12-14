package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.Cursor;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import tools.jackson.databind.json.JsonMapper;

class AuditHttpTest extends HttpTest {
    Actor auditor, other;
    UUID object;
    String type;
    final Instant at = Instant.parse("2026-12-01T10:00:00Z");

    @BeforeEach void setup() {
        auditor = newActor(Actor.Role.ADMIN);
        other = newActor(Actor.Role.PARENT);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'AUDIT',?)")
                .params(auditor.accountId(),auditor.accountId()).update();
        object = UUID.randomUUID();
        type = "TEST_" + object;
    }

    @Test void AC_UC14_03_audit_requires_live_AUDIT_and_audits_each_successful_read() throws Exception {
        request(null,get(path())).andExpect(status().isUnauthorized());
        for (var actor : List.of(other,newActor(Actor.Role.TUTOR),newActor(Actor.Role.STUDENT),newActor(Actor.Role.ADMIN)))
            request(actor,get(path())).andExpect(status().isForbidden());
        var support = newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'SUPPORT',?)")
                .params(support.accountId(),support.accountId()).update();
        request(support,get(path())).andExpect(status().isForbidden());
        request(auditor,get(path()).param("objectType",type)).andExpect(status().isOk())
                .andExpect(header().string("Cache-Control","private, no-store"))
                .andExpect(jsonPath("$.items").isEmpty()).andExpect(jsonPath("$.nextCursor").isEmpty());
        assertThat(readCount()).isEqualTo(1);
        var read = jdbc.sql("select trace_id from audit_events where actor_id=? and event_type='AUDIT_LOG_READ'")
                .param(auditor.accountId()).query(String.class).single();
        assertThat(read).isNotBlank();
        jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and capability='AUDIT'")
                .param(auditor.accountId()).update();
        request(auditor,get(path()).param("cursor",new Cursor(at,object).encode())).andExpect(status().isForbidden());
        assertThat(readCount()).isEqualTo(1);
        jdbc.sql("update admin_assignments set revoked_at=null where account_id=? and capability='AUDIT'")
                .param(auditor.accountId()).update();
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(auditor.accountId()).update();
        request(auditor,get(path())).andExpect(status().isForbidden());
        assertThat(readCount()).isEqualTo(1);
    }

    @Test void AC_UC14_03_each_filter_is_exact_and_combines_without_exposing_payload() throws Exception {
        UUID target = event(other.accountId(),type,"TEST_EVENT",object,"test-trace",at);
        event(auditor.accountId(),type,"OTHER_EVENT",UUID.randomUUID(),"other-trace",at.minusSeconds(1));
        var filters = Map.of("actorId",other.accountId().toString(),"objectType",type,
                "objectId",object.toString(),"eventType","TEST_EVENT","traceId","test-trace",
                "from",at.toString(),"to",at.toString());
        // The object type scopes fixtures for filters whose natural match is not unique across tests.
        for (var filter : filters.entrySet()) {
            var builder=get(path()).param(filter.getKey(),filter.getValue());
            if (!filter.getKey().equals("objectType")) builder.param("objectType",type);
            var response = request(auditor,builder)
                    .andExpect(status().isOk()).andReturn().getResponse();
            var items = JsonMapper.builder().build().readTree(response.getContentAsString()).get("items");
            assertThat(items.toString()).contains(target.toString());
            assertThat(items.size()).isEqualTo(List.of("objectType","to").contains(filter.getKey()) ? 2 : 1);
        }
        var combined = get(path());
        filters.forEach(combined::param);
        request(auditor,combined).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(target.toString()))
                .andExpect(jsonPath("$.items[0].reason").isEmpty())
                .andExpect(jsonPath("$.items[0].objectVersion").isEmpty())
                .andExpect(jsonPath("$.items[0].commandId").doesNotExist())
                .andExpect(jsonPath("$.items[0].payload").doesNotExist());
        for (var filter : Map.of("actorId",UUID.randomUUID().toString(),"objectType",type+"_missing",
                "objectId",UUID.randomUUID().toString(),"eventType","MISSING_EVENT","traceId","missing-trace",
                "from",at.plusSeconds(1).toString(),"to",at.minusSeconds(2).toString()).entrySet()) {
            var builder=get(path()).param(filter.getKey(),filter.getValue());
            if (!filter.getKey().equals("objectType")) builder.param("objectType",type);
            request(auditor,builder).andExpect(status().isOk()).andExpect(jsonPath("$.items").isEmpty());
        }
    }

    @Test void AC_UC14_03_keyset_paging_breaks_time_ties_and_keeps_filters_and_permissions() throws Exception {
        var ids = new java.util.HashSet<String>();
        for (int i=0;i<5;i++) ids.add(event(other.accountId(),type,"PAGE",object,"paging",at).toString());
        String cursor=null;
        var seen=new java.util.ArrayList<String>();
        int pages=0;
        do {
            var builder=get(path()).param("objectType",type).param("limit","2");
            if (cursor!=null) builder.param("cursor",cursor);
            var response=request(auditor,builder).andExpect(status().isOk()).andReturn().getResponse();
            var body=JsonMapper.builder().build().readTree(response.getContentAsString());
            body.get("items").forEach(item -> seen.add(item.get("id").asString()));
            cursor=body.get("nextCursor").isNull() ? null : body.get("nextCursor").asString();
            pages++;
            assertThat(pages).isLessThanOrEqualTo(3);
        } while (cursor!=null);
        assertThat(seen).hasSize(5).doesNotHaveDuplicates().containsExactlyInAnyOrderElementsOf(ids);
        assertThat(readCount()).isEqualTo(3);
    }

    @Test void AC_UC14_03_invalid_filters_and_paging_are_rejected_without_audit() throws Exception {
        for (var parameter : List.of("objectType","eventType","traceId"))
            request(auditor,get(path()).param(parameter,"x".repeat(101))).andExpect(status().isUnprocessableContent());
        for (var limit : List.of("0","51","-1"))
            request(auditor,get(path()).param("limit",limit)).andExpect(status().isUnprocessableContent());
        request(auditor,get(path()).param("cursor","invalid")).andExpect(status().isUnprocessableContent());
        request(auditor,get(path()).param("cursor","x".repeat(501))).andExpect(status().isUnprocessableContent());
        request(auditor,get(path()).param("from",at.plusSeconds(1).toString()).param("to",at.toString()))
                .andExpect(status().isUnprocessableContent());
        for (var parameter : List.of("actorId","objectId","from","to","limit"))
            request(auditor,get(path()).param(parameter,"invalid")).andExpect(status().isBadRequest());
        assertThat(readCount()).isZero();
    }

    @Test void AC_UC14_03_default_and_maximum_HTTP_page_sizes_match_contract() throws Exception {
        for (int i=0;i<51;i++) event(other.accountId(),type,"PAGE",object,"page-size",at);
        request(auditor,get(path()).param("objectType",type)).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(20)).andExpect(jsonPath("$.nextCursor").isString());
        request(auditor,get(path()).param("objectType",type).param("limit","50")).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(50)).andExpect(jsonPath("$.nextCursor").isString());
    }

    private UUID event(UUID actor,String objectType,String eventType,UUID objectId,String trace,Instant time) {
        UUID id=UUID.randomUUID();
        jdbc.sql("insert into audit_events(id,actor_id,event_type,object_type,object_id,outcome,trace_id,created_at) values (?,?,?,?,?,'DONE',?,?)")
                .params(id,actor,eventType,objectType,objectId,trace,java.sql.Timestamp.from(time)).update();
        return id;
    }
    private int readCount() {
        return jdbc.sql("select count(*) from audit_events where actor_id=? and event_type='AUDIT_LOG_READ'")
                .param(auditor.accountId()).query(Integer.class).single();
    }
    private static String path() { return "/api/v1/admin/audit"; }
    private ResultActions request(Actor actor,MockHttpServletRequestBuilder builder) throws Exception {
        if (actor!=null) builder.with(sessions().as(actor));
        return mvc.perform(builder).andExpect(Contract.matches());
    }
}
