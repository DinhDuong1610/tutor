package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.access.api.RevocationImpact;
import com.tutorbridge.platform.api.Actor;
import java.util.UUID;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class PlanningRevocationTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired RevocationImpact impact;
    UUID source;
    UUID classroom;
    UUID plan;
    Actor tutor;

    @BeforeEach void seed() {
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var t=f.tutor();
        tutor=new Actor(t.id(),Actor.Role.TUTOR,UUID.randomUUID());
        classroom=accept.accept(t.id(),f.offer(n,t),1,UUID.randomUUID().toString()).id();
        UUID material=UUID.randomUUID(); source=UUID.randomUUID(); plan=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic revocation test')")
                .params(material,classroom,t.id()).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                  state,created_at,expires_at,filename,permission_basis,extracted_characters,pdf_pages,teacher_reviewed_at)
                values (?,?,?,1,?,'application/pdf',1,repeat('0',64),'READY',now(),now()+interval '60 seconds',
                  'synthetic.pdf','Synthetic',100,1,now())
                """).params(source,material,classroom,UUID.randomUUID().toString()).update();
        jdbc.sql("""
                insert into lesson_plans(id,class_id,session_id)
                select ?,?,id from lesson_sessions where class_id=? order by id limit 1
                """).params(plan,classroom,classroom).update();
        jdbc.sql("""
                insert into plan_versions(id,plan_id,class_id,version,origin,status,title,goal,created_by)
                select gen_random_uuid(),?,?,n,'MANUAL','DRAFT','Synthetic','Synthetic goal',?
                from generate_series(1,202) n
                """).params(plan,classroom,t.id()).update();
        jdbc.sql("""
                insert into plan_dependencies(plan_version_id,material_version_id,class_id,source_epoch)
                select id,?,class_id,1 from plan_versions where plan_id=? and version<=201
                """).params(source,plan).update();
    }

    @Test void TX09_marks_all_201_dependencies_and_returns_200_without_losing_atomicity() throws Exception {
        String key=UUID.randomUUID().toString();
        var request=post("/api/v1/material-versions/"+source+"/revoke").with(sessions().as(tutor))
                .header("Idempotency-Key",key).header("If-Match","\"1\"")
                .contentType("application/json").content("{\"reason\":\"Synthetic revocation\"}");
        String body=mvc.perform(request).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.affectedPlanVersionIds.length()").value(200))
                .andReturn().getResponse().getContentAsString();
        assertThat(jdbc.sql("select count(*) from plan_versions where plan_id=? and source_affected")
                .param(plan).query(Integer.class).single()).isEqualTo(201);
        assertThat(jdbc.sql("select source_affected from plan_versions where plan_id=? and version=202")
                .param(plan).query(Boolean.class).single()).isFalse();
        mvc.perform(request).andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(content().json(body));
    }

    @Test void INV_21_impact_rolls_back_with_callers_transaction() {
        tx.executeWithoutResult(s->{
            assertThat(impact.markAffected(source)).hasSize(200).containsExactlyElementsOf(
                    jdbc.sql("select plan_version_id from plan_dependencies where material_version_id=? order by plan_version_id limit 200")
                            .param(source).query(UUID.class).list());
            s.setRollbackOnly();
        });
        assertThat(jdbc.sql("select count(*) from plan_versions where plan_id=? and source_affected")
                .param(plan).query(Integer.class).single()).isZero();
    }
}
