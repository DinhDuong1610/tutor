package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.planning.api.PlanTasks;
import com.tutorbridge.platform.api.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.context.*;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

class PlanningHttpTest extends HttpTest {
    static final String TOKEN=UUID.randomUUID().toString();
    @DynamicPropertySource static void auth(DynamicPropertyRegistry r) {
        // Hash raw UTF-8 bytes, not a JSON string.
        r.add("tutorbridge.internal.token-hashes",()->{
            try { return HexFormat.of().formatHex(java.security.MessageDigest.getInstance("SHA-256").digest(TOKEN.getBytes(java.nio.charset.StandardCharsets.UTF_8))); }
            catch(Exception ex) { throw new IllegalStateException(ex); }
        });
    }
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @Autowired PlanTasks tasks;
    @Autowired List<OutboxHandler> handlers;
    Actor tutor,parent;
    UUID classId,session,goal,source,segment;
    String policy;
    @BeforeEach void setup() {
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var t=f.tutor();
        tutor=new Actor(t.id(),Actor.Role.TUTOR,UUID.randomUUID());
        parent=new Actor(n.student().parentId(),Actor.Role.PARENT,UUID.randomUUID());
        classId=accept.accept(t.id(),f.offer(n,t),1,UUID.randomUUID().toString()).id();
        session=jdbc.sql("select id from lesson_sessions where class_id=? order by id limit 1").param(classId).query(UUID.class).single();
        goal=jdbc.sql("select id from class_goal_versions where class_id=? and status='EFFECTIVE'").param(classId).query(UUID.class).single();
        policy=UUID.randomUUID().toString();
        jdbc.sql("insert into ai_policies(version,enabled,provider,model,money_cap_vnd) values (?,true,'synthetic-test','test-model',100000)").param(policy).update();
        jdbc.sql("insert into budget_ledgers(policy_version) values (?)").param(policy).update();
        jdbc.sql("update ai_policy_head set policy_version=? where singleton").param(policy).update();
        UUID material=UUID.randomUUID(); source=UUID.randomUUID(); segment=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic source')").params(material,classId,parent.accountId()).update();
        jdbc.sql("""
            insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,state,
                teacher_reviewed_at,extracted_characters,pdf_pages,created_at,expires_at,filename,permission_basis)
            values (?,?,?,1,?,'application/pdf',10,?,'READY',now(),50,1,now(),now()+interval '60 seconds','test.pdf','Synthetic test')
            """).params(source,material,classId,source.toString(),"a".repeat(64)).update();
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable) values (?,?,?,1,'Page 1','Synthetic algebra evidence',true)")
                .params(segment,source,classId).update();
        grant("READ_DERIVATIVE","CLASS_MEMBERS"); grant("USE_AI","CLASS_TUTOR");
    }
    @AfterEach void cleanup() {
        jdbc.sql("update ai_jobs set state='CANCELLED',lease_until=null where class_id=? and state in ('QUEUED','RUNNING')").param(classId).update();
        jdbc.sql("update ai_policy_head set policy_version='UNCONFIGURED' where singleton").update();
    }
    void grant(String cap,String audience) {
        jdbc.sql("insert into material_grants(id,material_version_id,class_id,audience,capability,basis,granted_by) values (?,?,?,?,?,'Synthetic test',?)")
                .params(UUID.randomUUID(),source,classId,audience,cap,parent.accountId()).update();
    }
    String contextBody() {
        return """
            {"sessionId":"%s","goalVersionId":"%s","topic":"Synthetic algebra topic","sources":[{"materialVersionId":"%s","accessEpoch":1}],
            "eligibleLogVersionIds":[],"configVersion":"%s"}
            """.formatted(session,goal,source,policy);
    }
    ResultActions context(Actor actor,String key,String body) throws Exception {
        return mvc.perform(post("/api/v1/classes/"+classId+"/preparation-contexts").with(sessions().as(actor))
                .header("Idempotency-Key",key).contentType("application/json").content(body)).andExpect(Contract.matches());
    }
    UUID context() throws Exception { return id(context(tutor,UUID.randomUUID().toString(),contextBody()).andExpect(status().isCreated())); }
    UUID id(ResultActions result) throws Exception {
        return UUID.fromString(com.jayway.jsonpath.JsonPath.read(result.andReturn().getResponse().getContentAsString(),"$.id"));
    }
    ResultActions job(UUID context,String key) throws Exception {
        return mvc.perform(post("/api/v1/classes/"+classId+"/ai-jobs").with(sessions().as(tutor)).header("Idempotency-Key",key)
                .contentType("application/json").content("{\"contextId\":\""+context+"\"}")).andExpect(Contract.matches());
    }
    UUID queued() throws Exception { return id(job(context(),UUID.randomUUID().toString()).andExpect(status().isAccepted())); }
    ResultActions claim() throws Exception {
        return mvc.perform(post("/internal/v1/tasks/claim").header("Authorization","Bearer "+TOKEN).contentType("application/json")
                .content("{\"workerId\":\"ai.test\",\"kinds\":[\"PLAN_DRAFT\"]}")).andExpect(Contract.matchesInternal());
    }
    ResultActions internal(String method,UUID job,String suffix,String body) throws Exception {
        var request=request(org.springframework.http.HttpMethod.valueOf(method),"/internal/v1/tasks/"+job+suffix).header("Authorization","Bearer "+TOKEN);
        if(body!=null) request.contentType("application/json").content(body);
        return mvc.perform(request).andExpect(Contract.matchesInternal());
    }
    String output(long token) {
        return """
            {"fencingToken":%d,"providerRequestId":"test-request","costVnd":750,"title":"Synthetic lesson","goal":"Synthetic goal",
             "activities":[{"kind":"PRACTICE","content":"Synthetic algebra activity","minutes":90,"citedSegmentIds":["%s"]}]}
            """.formatted(token,segment);
    }
    String failure(String code,String cost) { return "{\"fencingToken\":1,\"code\":\""+code+"\",\"providerRequestId\":null,\"costVnd\":"+cost+"}"; }
    @Test void AC_UC11_context_pins_goal_and_replay_has_no_extra_snapshot_or_effect() throws Exception {
        String key=UUID.randomUUID().toString(); UUID context=id(context(tutor,key,contextBody()).andExpect(status().isCreated()));
        assertThat(id(context(tutor,key,contextBody()).andExpect(status().isCreated()))).isEqualTo(context);
        context(tutor,key,contextBody().replace("Synthetic algebra topic","Changed topic")).andExpect(status().isConflict());
        assertThat(jdbc.sql("select goal_version_id from preparation_contexts where id=?").param(context).query(UUID.class).single()).isEqualTo(goal);
        assertThat(jdbc.sql("select count(*) from preparation_contexts where class_id=?").param(classId).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void INV_01_context_rejects_parent_outsider_wrong_goal_and_duplicate_source() throws Exception {
        context(parent,UUID.randomUUID().toString(),contextBody()).andExpect(status().isNotFound());
        var f=new OfferFixture(jdbc,tx); var other=new Actor(f.tutor().id(),Actor.Role.TUTOR,UUID.randomUUID());
        context(other,UUID.randomUUID().toString(),contextBody()).andExpect(status().isNotFound());
        context(tutor,UUID.randomUUID().toString(),contextBody().replace(goal.toString(),UUID.randomUUID().toString())).andExpect(status().isUnprocessableContent());
        String src="{\"materialVersionId\":\""+source+"\",\"accessEpoch\":1}";
        context(tutor,UUID.randomUUID().toString(),contextBody().replace(src,src+","+src)).andExpect(status().isUnprocessableContent());
    }
    @Test void INV_45_manual_context_needs_no_AI_grant_but_job_does() throws Exception {
        jdbc.sql("update material_grants set revoked_at=now() where material_version_id=? and capability='USE_AI'").param(source).update();
        job(context(),UUID.randomUUID().toString()).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SOURCE_REVOKED"));
        assertThat(jdbc.sql("select count(*) from ai_jobs where class_id=?").param(classId).query(Integer.class).single()).isZero();
    }
    @Test void INV_45_source_owner_still_requires_an_explicit_USE_AI_grant() throws Exception {
        // DECISIONS S0 (câu hỏi S6): ownership never grants USE_AI implicitly.
        // This crosses the access port; fixing that port belongs to S0/S1, not planning.
        jdbc.sql("update materials set owner_id=? where id=(select material_id from material_versions where id=?)")
                .params(tutor.accountId(),source).update();
        jdbc.sql("update material_grants set revoked_at=now() where material_version_id=? and capability='USE_AI'").param(source).update();
        job(context(),UUID.randomUUID().toString()).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from ai_jobs where class_id=?").param(classId).query(Integer.class).single()).isZero();
    }
    @Test void AC_UC11_claim_context_submit_settle_and_exact_replay() throws Exception {
        UUID job=queued();
        claim().andExpect(status().isOk()).andExpect(jsonPath("$.taskId").value(job.toString()))
                .andExpect(jsonPath("$.planDraft.maxCostVnd").value(3000));
        internal("POST",job,"/heartbeat","{\"fencingToken\":1}").andExpect(status().isOk());
        internal("GET",job,"/plan-draft-context?fencingToken=1",null).andExpect(status().isOk())
                .andExpect(jsonPath("$.durationMinutes").value(90)).andExpect(jsonPath("$.sources[0].segmentId").value(segment.toString()))
                .andExpect(jsonPath("$.classGoal").isString()).andExpect(jsonPath("$.tutorId").doesNotExist());
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isNoContent());
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isNoContent());
        UUID draft=jdbc.sql("select id from plan_versions where class_id=? and origin='AI'").param(classId).query(UUID.class).single();
        String sourceTitle=jdbc.sql("select m.title from materials m join material_versions v on v.material_id=m.id where v.id=?")
                .param(source).query(String.class).single();
        assertThat(sourceTitle).isNotBlank();
        mvc.perform(get("/api/v1/plan-versions/"+draft).with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk()).andExpect(jsonPath("$.citations[0].materialTitle").value(sourceTitle));
        internal("POST",job,"/plan-draft",output(1).replace("Synthetic lesson","Changed lesson")).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from plan_versions where class_id=? and origin='AI' and status='DRAFT'").param(classId).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from outbox_events where event_type='evaluation.plan.draft.created' and aggregate_id in (select id from lesson_plans where class_id=?)")
                .param(classId).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select revision from lesson_plans where class_id=?").param(classId).query(Long.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select spent_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(750);
        assertThat(jdbc.sql("select reserved_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isZero();
        mvc.perform(get("/api/v1/ai-jobs/"+job).with(sessions().as(tutor))).andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.state").value("COMPLETED")).andExpect(jsonPath("$.resultPlanVersionId").isString());
    }
    @Test void TX11_invalid_citation_minutes_and_stale_fence_never_write_a_draft() throws Exception {
        UUID job=queued(); claim().andExpect(status().isOk());
        internal("POST",job,"/plan-draft",output(2)).andExpect(status().isConflict());
        internal("POST",job,"/plan-draft",output(1).replace("\"title\":\"Synthetic lesson\"","\"title\":\"\"")).andExpect(status().isUnprocessableContent());
        internal("POST",job,"/plan-draft",output(1).replace("\"minutes\":90","\"minutes\":89")).andExpect(status().isUnprocessableContent());
        internal("POST",job,"/plan-draft",output(1).replace(segment.toString(),UUID.randomUUID().toString())).andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select count(*) from plan_versions where class_id=?").param(classId).query(Integer.class).single()).isZero();
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isNoContent());
    }
    @Test void TX11_unknown_failure_keeps_reservation_and_known_failure_settles() throws Exception {
        UUID first=queued(); claim().andExpect(status().isOk());
        internal("PUT",first,"/plan-draft-failure",failure("PROVIDER_TIMEOUT","null")).andExpect(status().isNoContent());
        internal("PUT",first,"/plan-draft-failure",failure("PROVIDER_TIMEOUT","null")).andExpect(status().isNoContent());
        internal("PUT",first,"/plan-draft-failure",failure("PROVIDER_ERROR","0")).andExpect(status().isConflict());
        UUID second=queued(); claim().andExpect(status().isOk());
        internal("PUT",second,"/plan-draft-failure",failure("PROVIDER_ERROR","0")).andExpect(status().isNoContent());
        assertThat(jdbc.sql("select reserved_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(3000);
        assertThat(jdbc.sql("select state from ai_attempts where job_id=?").param(first).query(String.class).single()).isEqualTo("UNKNOWN");
    }
    @Test void TX11_timeout_releases_capacity_but_keeps_unknown_money_and_rejects_late_results() throws Exception {
        UUID job=queued(); claim().andExpect(status().isOk());
        jdbc.sql("update ai_jobs set lease_until=now()-interval '1 second' where id=?").param(job).update();
        assertThat(tasks.sweep()).isGreaterThanOrEqualTo(1);
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isConflict());
        claim().andExpect(status().isNoContent());
        assertThat(jdbc.sql("select state from ai_jobs where id=?").param(job).query(String.class).single()).isEqualTo("TIMED_OUT");
        assertThat(jdbc.sql("select reserved_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(3000);
    }
    @Test void TX11_revoked_source_blocks_context_submit_and_completed_result_read() throws Exception {
        UUID job=queued(); claim().andExpect(status().isOk());
        jdbc.sql("update material_versions set access_epoch=2 where id=?").param(source).update();
        internal("GET",job,"/plan-draft-context?fencingToken=1",null).andExpect(status().isConflict());
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isConflict());
        internal("PUT",job,"/plan-draft-failure",failure("SOURCE_REVOKED","0")).andExpect(status().isNoContent());
    }
    @Test void TX11_completed_result_and_replay_do_not_bypass_revocation() throws Exception {
        UUID job=queued(); claim().andExpect(status().isOk());
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isNoContent());
        jdbc.sql("update material_versions set access_epoch=2 where id=?").param(source).update();
        mvc.perform(get("/api/v1/ai-jobs/"+job).with(sessions().as(tutor))).andExpect(Contract.matches()).andExpect(status().isConflict());
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isConflict());
    }
    @Test void TX11_revised_base_draft_rejects_late_AI_result_without_overwriting() throws Exception {
        UUID c=context(),plan=UUID.randomUUID(),base=UUID.randomUUID();
        jdbc.sql("insert into lesson_plans(id,class_id,session_id) values (?,?,?)").params(plan,classId,session).update();
        jdbc.sql("insert into plan_versions(id,plan_id,class_id,version,context_id,origin,status,title,goal,created_by) values (?,?,?,1,?,'MANUAL','DRAFT','Synthetic','Synthetic goal',?)")
                .params(base,plan,classId,c,tutor.accountId()).update();
        UUID job=id(mvc.perform(post("/api/v1/classes/"+classId+"/ai-jobs").with(sessions().as(tutor)).header("Idempotency-Key",UUID.randomUUID())
                .contentType("application/json").content("{\"contextId\":\""+c+"\",\"basePlanVersionId\":\""+base+"\",\"basePlanRevision\":1}"))
                .andExpect(Contract.matches()).andExpect(status().isAccepted()));
        claim().andExpect(status().isOk());
        jdbc.sql("update plan_versions set revision=2,title='Edited by tutor' where id=?").param(base).update();
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from plan_versions where plan_id=?").param(plan).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select title from plan_versions where id=?").param(base).query(String.class).single()).isEqualTo("Edited by tutor");
    }
    @Test void TX11_minimized_context_removes_known_student_name_email_phone_and_labelled_address() throws Exception {
        UUID student=jdbc.sql("select student_id from classes where id=?").param(classId).query(UUID.class).single();
        jdbc.sql("update students set display_name='Synthetic Private Child' where id=?").param(student).update();
        jdbc.sql("update source_segments set text_content=? where id=?")
                .params("Synthetic Private Child; sample@example.test; +84 912 345 678\nĐịa chỉ: Synthetic street",segment).update();
        UUID job=queued(); claim().andExpect(status().isOk());
        String body=internal("GET",job,"/plan-draft-context?fencingToken=1",null).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        assertThat(body).doesNotContain("Synthetic Private Child","sample@example.test","912 345 678","Synthetic street");
    }
    @Test void TX11_running_limit_blocks_second_attempt_and_failed_attempt_releases_capacity() throws Exception {
        jdbc.sql("update ai_policies set global_running_limit=1,tutor_running_limit=1 where version=?").param(policy).update();
        UUID first=queued(),second=queued();
        var taken=claim().andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        UUID running=UUID.fromString(com.jayway.jsonpath.JsonPath.read(taken,"$.taskId"));
        assertThat(running).isIn(first,second);
        claim().andExpect(status().isNoContent());
        internal("PUT",running,"/plan-draft-failure",failure("PROVIDER_ERROR","0")).andExpect(status().isNoContent());
        claim().andExpect(status().isOk());
    }
    @Test void TX10_availability_ai_off_and_queued_timeout_do_not_spend_money() throws Exception {
        mvc.perform(get("/api/v1/classes/"+classId+"/ai-availability").with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.enabled").value(true));
        UUID job=queued();
        jdbc.sql("update ai_jobs set created_at=now()-interval '121 seconds',deadline_at=now()-interval '1 second' where id=?").param(job).update();
        tasks.sweep();
        assertThat(jdbc.sql("select count(*) from ai_attempts where job_id=?").param(job).query(Integer.class).single()).isZero();
        jdbc.sql("update ai_policies set enabled=false where version=?").param(policy).update();
        mvc.perform(get("/api/v1/classes/"+classId+"/ai-availability").with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.reasonCode").value("AI_DISABLED"));
        job(context(),UUID.randomUUID().toString()).andExpect(status().isConflict());
    }
    @Test void TX10_job_replay_counts_once_and_limit_rolls_back_both_quota_counters() throws Exception {
        UUID c=context(); String key=UUID.randomUUID().toString();
        UUID job=id(job(c,key).andExpect(status().isAccepted()));
        assertThat(id(job(c,key).andExpect(status().isAccepted()))).isEqualTo(job);
        for(int i=1;i<5;i++) job(c,UUID.randomUUID().toString()).andExpect(status().isAccepted());
        job(c,UUID.randomUUID().toString()).andExpect(status().isTooManyRequests());
        assertThat(jdbc.sql("select used from quota_counters where scope='TUTOR_DAY' and subject_id=?").param(tutor.accountId()).query(Integer.class).single()).isEqualTo(5);
    }
    @Test void TX11_withdrawn_log_blocks_provider_context_and_submit_but_keeps_the_snapshot() throws Exception {
        UUID log=UUID.randomUUID();
        jdbc.sql("insert into lesson_log_versions(id,session_id,class_id,version,professional_feedback) values (?,?,?,1,'Synthetic feedback')")
                .params(log,session,classId).update();
        jdbc.sql("insert into planning_log_projections(log_version_id,session_id,class_id,summary,confirmed_at) values (?,?,?,'Synthetic confirmed summary',now())")
                .params(log,session,classId).update();
        UUID c=id(context(tutor,UUID.randomUUID().toString(),contextBody().replace("\"eligibleLogVersionIds\":[]","\"eligibleLogVersionIds\":[\""+log+"\"]"))
                .andExpect(status().isCreated()));
        UUID job=id(job(c,UUID.randomUUID().toString()).andExpect(status().isAccepted())); claim().andExpect(status().isOk());
        jdbc.sql("update planning_log_projections set withdrawn_at=now() where log_version_id=?").param(log).update();
        internal("GET",job,"/plan-draft-context?fencingToken=1",null).andExpect(status().isConflict());
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isConflict());
        assertThat(jdbc.sql("select summary from context_logs where context_id=?").param(c).query(String.class).single()).isEqualTo("Synthetic confirmed summary");
        job(c,UUID.randomUUID().toString()).andExpect(status().isConflict());
    }
    @Test void TX11_cancel_fences_result_and_list_is_paginated_and_scoped() throws Exception {
        UUID first=queued(), second=queued(); claim().andExpect(status().isOk());
        String key=UUID.randomUUID().toString();
        for(int i=0;i<2;i++) mvc.perform(post("/api/v1/ai-jobs/"+first+"/cancel").with(sessions().as(tutor))
                .header("Idempotency-Key",key).contentType("application/json").content("{\"reason\":\"Synthetic cancellation\"}"))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("CANCELLED"));
        internal("POST",first,"/plan-draft",output(1)).andExpect(status().isConflict());
        mvc.perform(get("/api/v1/classes/"+classId+"/ai-jobs?limit=1").with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.nextCursor").isString());
        mvc.perform(get("/api/v1/ai-jobs/"+second).with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
    }
    @Test void TX10_concurrent_jobs_overlap_on_postgres_and_only_one_remaining_quota_commits() throws Exception {
        UUID c=context(); jdbc.sql("update ai_policies set class_day_limit=1 where version=?").param(policy).update();
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select policy_version from ai_policy_head where singleton for update").query(String.class).single(); locked.countDown();
                try { if(!release.await(20,TimeUnit.SECONDS)) throw new IllegalStateException("lock wait"); }
                catch(InterruptedException ex) { throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(10,TimeUnit.SECONDS)).isTrue();
            Callable<Integer> create=()->job(c,UUID.randomUUID().toString()).andReturn().getResponse().getStatus();
            var first=pool.submit(create); var second=pool.submit(create);
            try {
                long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(10); int waiters=0;
                while(System.nanoTime()<end) {
                    waiters=jdbc.sql("select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and (query like '%ai_policy_head%' or query like '%classes%')").query(Integer.class).single();
                    if(waiters>=2) break; Thread.sleep(20);
                }
                assertThat(waiters).as("both HTTP commands overlap on PostgreSQL locks").isGreaterThanOrEqualTo(2);
            } finally { release.countDown(); }
            holder.get(10,TimeUnit.SECONDS);
            assertThat(List.of(first.get(10,TimeUnit.SECONDS),second.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(202,429);
        }
        assertThat(jdbc.sql("select count(*) from ai_jobs where class_id=?").param(classId).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void TX11_two_workers_overlap_and_claim_an_attempt_only_once() throws Exception {
        UUID job=queued();
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select id from classes where id=? for update").param(classId).query(UUID.class).single(); locked.countDown();
                try { if(!release.await(20,TimeUnit.SECONDS)) throw new IllegalStateException("lock wait"); }
                catch(InterruptedException ex) { throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(10,TimeUnit.SECONDS)).isTrue();
            Callable<Integer> take=()->claim().andReturn().getResponse().getStatus();
            var first=pool.submit(take); var second=pool.submit(take);
            try {
                long end=System.nanoTime()+TimeUnit.SECONDS.toNanos(10); int waiters=0;
                while(System.nanoTime()<end) {
                    waiters=jdbc.sql("select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%classes%'").query(Integer.class).single();
                    if(waiters>=2) break; Thread.sleep(20);
                }
                assertThat(waiters).as("both workers wait on the same class").isGreaterThanOrEqualTo(2);
            } finally { release.countDown(); }
            holder.get(10,TimeUnit.SECONDS);
            assertThat(List.of(first.get(10,TimeUnit.SECONDS),second.get(10,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,204);
        }
        assertThat(jdbc.sql("select count(*) from ai_attempts where job_id=?").param(job).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select reserved_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(3000);
    }
    @Test void INV_61_class_ended_event_cancels_running_AI_once_and_preserves_unknown_provider_cost() throws Exception {
        UUID job=queued(); claim().andExpect(status().isOk());
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        var handler=handlers.stream().filter(h->h.eventType().equals("class.ended.materials")).findFirst().orElseThrow();
        var event=new OutboxQueue.ClaimedEvent(UUID.randomUUID(),"CLASS",classId,"class.ended.materials","{}","synthetic-event",1);
        handler.handle(event); handler.handle(event);
        assertThat(jdbc.sql("select state from ai_jobs where id=?").param(job).query(String.class).single()).isEqualTo("CANCELLED");
        assertThat(jdbc.sql("select state from ai_attempts where job_id=?").param(job).query(String.class).single()).isEqualTo("UNKNOWN");
        assertThat(jdbc.sql("select reserved_vnd from budget_ledgers where policy_version=?").param(policy).query(Long.class).single()).isEqualTo(3000);
        assertThat(jdbc.sql("select count(*) from outbox_events where event_type='AI_JOB_ENDED' and aggregate_id=?").param(job).query(Integer.class).single()).isEqualTo(1);
        internal("POST",job,"/plan-draft",output(1)).andExpect(status().isConflict());
        assertThat(jdbc.sql("select count(*) from plan_versions where class_id=?").param(classId).query(Integer.class).single()).isZero();
    }
    @Test void TX11_rejects_AI_output_exceeding_public_draft_citation_limit_without_partial_writes() throws Exception {
        UUID second=UUID.randomUUID(),third=UUID.randomUUID();
        for(var entry:List.of(Map.entry(second,2),Map.entry(third,3))) jdbc.sql("""
            insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable) values (?,?,?,?,?,'Synthetic evidence',true)
            """).params(entry.getKey(),source,classId,entry.getValue(),"Page "+entry.getValue()).update();
        UUID job=queued(); claim().andExpect(status().isOk());
        String activities=java.util.stream.IntStream.range(0,34).mapToObj(i->"""
            {"kind":"PRACTICE","content":"Synthetic activity","minutes":%d,"citedSegmentIds":["%s","%s","%s"]}
            """.formatted(i==33?24:2,segment,second,third)).collect(java.util.stream.Collectors.joining(","));
        String result="""
            {"fencingToken":1,"providerRequestId":"test-request","costVnd":750,"title":"Synthetic lesson","goal":"Synthetic goal","activities":[%s]}
            """.formatted(activities);
        internal("POST",job,"/plan-draft",result).andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select count(*) from plan_versions where class_id=?").param(classId).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select state from ai_jobs where id=?").param(job).query(String.class).single()).isEqualTo("RUNNING");
    }
}
