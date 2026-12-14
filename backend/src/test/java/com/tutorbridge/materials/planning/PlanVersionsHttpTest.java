package com.tutorbridge.materials.planning;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.*;
import java.util.*;
import java.util.concurrent.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.web.servlet.ResultActions;

class PlanVersionsHttpTest extends HttpTest {
    @Autowired AcceptOffer accept;
    @Autowired org.springframework.transaction.support.TransactionTemplate tx;
    @Autowired List<OutboxHandler> handlers;
    @Autowired org.springframework.context.ApplicationContext context;
    Actor tutor,parent;
    UUID classId,session,source,segment;
    @BeforeEach void setup() {
        var f=new OfferFixture(jdbc,tx); var n=f.need(f.student()); var t=f.tutor();
        tutor=new Actor(t.id(),Actor.Role.TUTOR,UUID.randomUUID());
        parent=new Actor(n.student().parentId(),Actor.Role.PARENT,UUID.randomUUID());
        classId=accept.accept(t.id(),f.offer(n,t),1,UUID.randomUUID().toString()).id();
        session=jdbc.sql("select id from lesson_sessions where class_id=? order by id limit 1").param(classId).query(UUID.class).single();
        UUID material=UUID.randomUUID(); source=UUID.randomUUID(); segment=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic source')").params(material,classId,parent.accountId()).update();
        jdbc.sql("""
            insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,state,
                teacher_reviewed_at,extracted_characters,pdf_pages,created_at,expires_at,filename,permission_basis)
            values (?,?,?,1,?,'application/pdf',10,?,'READY',now(),50,1,now(),now()+interval '60 seconds','test.pdf','Synthetic test')
            """).params(source,material,classId,source.toString(),"a".repeat(64)).update();
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable) values (?,?,?,1,'Page 1','Synthetic algebra evidence',true)")
                .params(segment,source,classId).update();
        jdbc.sql("insert into material_grants(id,material_version_id,class_id,audience,capability,basis,granted_by) values (?,?,?,'CLASS_MEMBERS','READ_DERIVATIVE','Synthetic test',?)")
                .params(UUID.randomUUID(),source,classId,parent.accountId()).update();
    }
    String path() { return "/api/v1/classes/"+classId+"/sessions/"+session; }
    String body(boolean cited) {
        return """
            {"title":"Synthetic lesson","goal":"Synthetic goal","activities":[{"ordinal":1,"kind":"PRACTICE","content":"Synthetic activity","minutes":90}],
            "homework":"Synthetic homework","privateDraftAnswer":"Private synthetic answer","citations":%s}
            """.formatted(cited?"""
                [{"materialVersionId":"%s","segmentId":"%s","materialTitle":"Synthetic source","locator":"Page 1","excerpt":"Synthetic algebra evidence","activityOrdinal":1}]
                """.formatted(source,segment):"[]");
    }
    ResultActions create(Actor actor,String key,String body) throws Exception {
        return mvc.perform(post(path()+"/plan-versions").with(sessions().as(actor)).header("Idempotency-Key",key)
                .contentType("application/json").content(body)).andExpect(Contract.matches());
    }
    UUID id(ResultActions result) throws Exception { return UUID.fromString(com.jayway.jsonpath.JsonPath.read(result.andReturn().getResponse().getContentAsString(),"$.id")); }
    ResultActions read(Actor actor,UUID id) throws Exception {
        return mvc.perform(get("/api/v1/plan-versions/"+id).with(sessions().as(actor))).andExpect(Contract.matches());
    }
    ResultActions update(UUID id,long revision,String key,String body) throws Exception {
        return mvc.perform(patch("/api/v1/plan-versions/"+id).with(sessions().as(tutor)).header("If-Match","\""+revision+"\"")
                .header("Idempotency-Key",key).contentType("application/json").content(body)).andExpect(Contract.matches());
    }
    @Test void AC_UC11_04_manual_draft_without_AI_replay_and_revision() throws Exception {
        String key=UUID.randomUUID().toString(); var created=create(tutor,key,body(false)).andExpect(status().isCreated())
                .andExpect(header().string("ETag","\"1\"")); UUID id=id(created);
        assertThat(id(create(tutor,key,body(false)).andExpect(status().isCreated()))).isEqualTo(id);
        create(tutor,key,body(false).replace("Synthetic lesson","Different title")).andExpect(status().isConflict());
        String updateKey=UUID.randomUUID().toString(); String changed=body(false).replace("Synthetic lesson","Updated lesson");
        update(id,1,updateKey,changed).andExpect(status().isOk()).andExpect(jsonPath("$.revision").value(2));
        update(id,1,updateKey,changed).andExpect(status().isOk());
        update(id,1,UUID.randomUUID().toString(),changed).andExpect(status().isPreconditionFailed());
        read(tutor,id).andExpect(status().isOk()).andExpect(jsonPath("$.title").value("Updated lesson"));
        assertThat(jdbc.sql("select count(*) from plan_versions where class_id=?").param(classId).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void INV_01_04_private_draft_rejects_parent_outsider_admin_and_anonymous() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isCreated()));
        read(parent,id).andExpect(status().isNotFound());
        read(newActor(Actor.Role.TUTOR),id).andExpect(status().isNotFound());
        read(newActor(Actor.Role.ADMIN),id).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/plan-versions/"+id)).andExpect(Contract.matches()).andExpect(status().isUnauthorized());
        create(parent,UUID.randomUUID().toString(),body(false)).andExpect(status().isNotFound());
    }
    @Test void AC_UC11_01_citations_must_be_usable_same_source_and_exact_locator() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        read(tutor,id).andExpect(status().isOk()).andExpect(jsonPath("$.citations[0].excerpt").value("Synthetic algebra evidence"));
        read(tutor,id).andExpect(status().isOk()).andExpect(jsonPath("$.citations[0].materialTitle").value("Synthetic source"));
        create(tutor,UUID.randomUUID().toString(),body(true).replace("Page 1","Page 2")).andExpect(status().isUnprocessableContent());
        jdbc.sql("update source_segments set usable=false where id=?").param(segment).update();
        create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("SOURCE_SEGMENT_NOT_USABLE"));
        assertThat(jdbc.sql("select count(*) from plan_versions where class_id=?").param(classId).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC11_citation_title_comes_from_current_source_metadata_not_client_input() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(true).replace("Synthetic source","Untrusted title"))
                .andExpect(status().isCreated()).andExpect(jsonPath("$.citations[0].materialTitle").value("Synthetic source")));
        jdbc.sql("update materials set title='Updated source title' where id=(select material_id from material_versions where id=?)")
                .param(source).update();
        read(tutor,id).andExpect(status().isOk()).andExpect(jsonPath("$.citations[0].materialTitle").value("Updated source title"));
    }
    @Test void AC_UC11_01_citation_after_first_200_segments_supports_full_publication_lifecycle() throws Exception {
        jdbc.sql("""
            insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable)
            select gen_random_uuid(),cast(? as uuid),cast(? as uuid),n,'Page '||n,'Synthetic algebra evidence',true from generate_series(2,201) n
            """).params(source,classId).update();
        UUID late=jdbc.sql("select id from source_segments where material_version_id=? and ordinal=201").param(source).query(UUID.class).single();
        String cited=body(true).replace(segment.toString(),late.toString()).replace("Page 1","Page 201");
        UUID id=id(create(tutor,UUID.randomUUID().toString(),cited).andExpect(status().isCreated()));
        read(tutor,id).andExpect(status().isOk()).andExpect(jsonPath("$.citations[0].segmentId").value(late.toString()));
        update(id,1,UUID.randomUUID().toString(),cited).andExpect(status().isOk());
        approve(id,2,UUID.randomUUID().toString(),review()).andExpect(status().isOk());
        publish(id,planRevision(id),UUID.randomUUID().toString()).andExpect(status().isOk());
        publication(parent).andExpect(status().isOk()).andExpect(jsonPath("$.citations[0].locator").value("Page 201"));
        jdbc.sql("update source_segments set usable=false where id=?").param(late).update();
        create(tutor,UUID.randomUUID().toString(),cited).andExpect(status().isUnprocessableContent())
                .andExpect(jsonPath("$.code").value("SOURCE_SEGMENT_NOT_USABLE"));
        assertThat(jdbc.sql("select count(*) from plan_versions where class_id=?").param(classId).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC11_01_missing_or_other_source_segment_is_invalid_and_rolls_back() throws Exception {
        create(tutor,UUID.randomUUID().toString(),body(true).replace(segment.toString(),UUID.randomUUID().toString()))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("PLAN_CITATION_INVALID"));
        UUID otherSource=UUID.randomUUID(),foreign=UUID.randomUUID();
        jdbc.sql("""
            insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,state,
                teacher_reviewed_at,extracted_characters,pdf_pages,created_at,expires_at,filename,permission_basis)
            select ?,material_id,class_id,2,? ,media_type,size_bytes,sha256,state,
                teacher_reviewed_at,extracted_characters,pdf_pages,created_at,expires_at,filename,permission_basis
            from material_versions where id=?
            """).params(otherSource,otherSource.toString(),source).update();
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable) values (?,?,?,1,'Page 1','Synthetic algebra evidence',true)")
                .params(foreign,otherSource,classId).update();
        create(tutor,UUID.randomUUID().toString(),body(true).replace(segment.toString(),foreign.toString()))
                .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.code").value("PLAN_CITATION_INVALID"));
        assertThat(jdbc.sql("select count(*) from lesson_plans where class_id=?").param(classId).query(Integer.class).single()).isZero();
    }
    @Test void INV_42_43_removed_citation_keeps_dependency_and_revocation_blocks_read_and_replay() throws Exception {
        String key=UUID.randomUUID().toString(); UUID id=id(create(tutor,key,body(true)).andExpect(status().isCreated()));
        update(id,1,UUID.randomUUID().toString(),body(false)).andExpect(status().isOk());
        assertThat(jdbc.sql("select count(*) from plan_dependencies where plan_version_id=?").param(id).query(Integer.class).single()).isEqualTo(1);
        jdbc.sql("update material_versions set access_epoch=access_epoch+1 where id=?").param(source).update();
        read(tutor,id).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SOURCE_REVOKED"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Synthetic lesson"))));
        create(tutor,key,body(true)).andExpect(status().isConflict());
    }
    @Test void INV_81_list_is_scoped_paginated_and_no_parent_drafts() throws Exception {
        create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isCreated());
        create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isCreated());
        var first=mvc.perform(get(path()+"/plan-versions?limit=1").with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.nextCursor").isString());
        String cursor=com.jayway.jsonpath.JsonPath.read(first.andReturn().getResponse().getContentAsString(),"$.nextCursor");
        mvc.perform(get(path()+"/plan-versions").param("limit","1").param("cursor",cursor).with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk()).andExpect(jsonPath("$.nextCursor").value(org.hamcrest.Matchers.nullValue()));
        mvc.perform(get(path()+"/plan-versions").with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
    }
    ResultActions approve(UUID id,long revision,String key,String review) throws Exception {
        return mvc.perform(post("/api/v1/plan-versions/"+id+"/approve").with(sessions().as(tutor))
                .header("If-Match","\""+revision+"\"").header("Idempotency-Key",key).contentType("application/json").content(review))
                .andExpect(Contract.matches());
    }
    String review() { return "{\"checkedMath\":true,\"checkedSources\":true,\"checkedDuration\":true,\"resolvedWarnings\":true}"; }
    long planRevision(UUID id) { return jdbc.sql("select p.revision from lesson_plans p join plan_versions v on v.plan_id=p.id where v.id=?").param(id).query(Long.class).single(); }
    ResultActions publish(UUID id,long revision,String key) throws Exception {
        return mvc.perform(post(path()+"/publication").with(sessions().as(tutor)).header("If-Match","\""+revision+"\"")
                .header("Idempotency-Key",key).contentType("application/json").content("{\"planVersionId\":\""+id+"\"}"))
                .andExpect(Contract.matches());
    }
    ResultActions publication(Actor actor) throws Exception {
        return mvc.perform(get(path()+"/publication").with(sessions().as(actor))).andExpect(Contract.matches());
    }
    @Test void AC_UC11_03_exact_approval_publication_and_private_answer_never_leaks() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        publication(parent).andExpect(status().isNotFound());
        publish(id,planRevision(id),UUID.randomUUID().toString()).andExpect(status().isConflict());
        approve(id,1,UUID.randomUUID().toString(),review().replace("\"checkedMath\":true","\"checkedMath\":false"))
                .andExpect(status().isUnprocessableContent());
        String key=UUID.randomUUID().toString();
        approve(id,1,key,review()).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("APPROVED"));
        approve(id,1,key,review()).andExpect(status().isOk());
        update(id,2,UUID.randomUUID().toString(),body(true)).andExpect(status().isConflict());
        long revision=planRevision(id); String publishKey=UUID.randomUUID().toString();
        publish(id,revision,publishKey).andExpect(status().isOk()).andExpect(jsonPath("$.publicationRevision").value(1));
        publish(id,revision,publishKey).andExpect(status().isOk());
        publication(parent).andExpect(status().isOk()).andExpect(jsonPath("$.planVersionId").value(id.toString()))
                .andExpect(jsonPath("$.privateDraftAnswer").doesNotExist()).andExpect(jsonPath("$.citations[0].excerpt").doesNotExist())
                .andExpect(jsonPath("$.citations[0].segmentId").doesNotExist());
        publication(newActor(Actor.Role.TUTOR)).andExpect(status().isNotFound());
        publication(newActor(Actor.Role.ADMIN)).andExpect(status().isNotFound());
        assertThat(jdbc.sql("select count(*) from outbox_events where event_type='PLAN_PUBLISHED' and aggregate_id=?").param(id).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void AC_UC11_01_approval_rejects_wrong_minutes_and_unusable_segment() throws Exception {
        UUID wrong=id(create(tutor,UUID.randomUUID().toString(),body(false).replace("\"minutes\":90","\"minutes\":89")).andExpect(status().isCreated()));
        approve(wrong,1,UUID.randomUUID().toString(),review()).andExpect(status().isUnprocessableContent());
        UUID cited=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        jdbc.sql("update source_segments set usable=false where id=?").param(segment).update();
        approve(cited,1,UUID.randomUUID().toString(),review()).andExpect(status().isUnprocessableContent());
        read(tutor,wrong).andExpect(status().isOk()).andExpect(jsonPath("$.state").value("DRAFT"));
    }
    @Test void TX14_old_publication_survives_failed_replacement_and_new_version_inherits_hidden_dependencies() throws Exception {
        UUID first=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        approve(first,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk());
        publish(first,planRevision(first),UUID.randomUUID().toString()).andExpect(status().isOk());
        String next=body(false).replace("{\"title\"","{\"baseVersionId\":\""+first+"\",\"title\"");
        UUID second=id(create(tutor,UUID.randomUUID().toString(),next).andExpect(status().isCreated()));
        assertThat(jdbc.sql("select count(*) from plan_dependencies where plan_version_id=?").param(second).query(Integer.class).single()).isEqualTo(1);
        publish(second,planRevision(second),UUID.randomUUID().toString()).andExpect(status().isConflict());
        publication(parent).andExpect(status().isOk()).andExpect(jsonPath("$.planVersionId").value(first.toString()));
        approve(second,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk());
        publish(second,1,UUID.randomUUID().toString()).andExpect(status().isPreconditionFailed());
        publish(second,planRevision(second),UUID.randomUUID().toString()).andExpect(status().isOk()).andExpect(jsonPath("$.publicationRevision").value(2));
        jdbc.sql("update material_versions set access_epoch=access_epoch+1 where id=?").param(source).update();
        publication(parent).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SOURCE_REVOKED"))
                .andExpect(jsonPath("$.activities").doesNotExist());
    }
    @Test void TX12_two_API_commands_really_overlap_and_only_one_revision_commits() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isCreated()));
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select id from classes where id=? for update").param(classId).query(UUID.class).single(); locked.countDown();
                try { if(!release.await(30,TimeUnit.SECONDS)) throw new IllegalStateException("test lock timeout"); }
                catch(InterruptedException ex) { throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(15,TimeUnit.SECONDS)).isTrue();
            Callable<Integer> command=()->update(id,1,UUID.randomUUID().toString(),body(false)).andReturn().getResponse().getStatus();
            var first=pool.submit(command); var second=pool.submit(command);
            try { awaitWaiters(2); } finally { release.countDown(); }
            holder.get(15,TimeUnit.SECONDS);
            assertThat(List.of(first.get(15,TimeUnit.SECONDS),second.get(15,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,412);
        }
        assertThat(jdbc.sql("select revision from plan_versions where id=?").param(id).query(Long.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select count(*) from command_receipts where actor_id=? and command_type='UPDATE_PLAN_DRAFT'").param(tutor.accountId()).query(Integer.class).single()).isEqualTo(1);
    }
    void awaitWaiters(int count) throws Exception {
        long until=System.nanoTime()+TimeUnit.SECONDS.toNanos(15); int waiters=0;
        while(System.nanoTime()<until) {
            waiters=jdbc.sql("select count(*) from pg_stat_activity where datname=current_database() and wait_event_type='Lock' and query like '%classes%'").query(Integer.class).single();
            if(waiters>=count) break; Thread.sleep(20);
        }
        assertThat(waiters).as("independent HTTP transactions overlap on a PostgreSQL row lock").isGreaterThanOrEqualTo(count);
    }
    @Test void TX14_two_publications_overlap_and_only_one_pointer_event_and_receipt_commit() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isCreated()));
        approve(id,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk()); long revision=planRevision(id);
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select id from classes where id=? for update").param(classId).query(UUID.class).single(); locked.countDown();
                try { if(!release.await(30,TimeUnit.SECONDS)) throw new IllegalStateException("test lock timeout"); }
                catch(InterruptedException ex) { throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(15,TimeUnit.SECONDS)).isTrue();
            Callable<Integer> command=()->publish(id,revision,UUID.randomUUID().toString()).andReturn().getResponse().getStatus();
            var anotherInstance=context.getAutowireCapableBeanFactory().createBean(com.tutorbridge.materials.planning.internal.PlanPublications.class);
            assertThat(anotherInstance).isNotSameAs(context.getBean(com.tutorbridge.materials.planning.internal.PlanPublications.class));
            var first=pool.submit(command);
            var second=pool.submit(()->{
                try {
                    anotherInstance.publish(tutor,classId,session,new IdempotencyKey(UUID.randomUUID().toString()),
                            new WritePrecondition.Expected(revision),new com.tutorbridge.materials.planning.internal.PlanPublications.Publish(id));
                    return 200;
                } catch(ApiException ex) { return ex.status().value(); }
            });
            try { awaitWaiters(2); } finally { release.countDown(); }
            holder.get(15,TimeUnit.SECONDS);
            assertThat(List.of(first.get(15,TimeUnit.SECONDS),second.get(15,TimeUnit.SECONDS))).containsExactlyInAnyOrder(200,412);
        }
        assertThat(jdbc.sql("select count(*) from plan_publications where class_id=?").param(classId).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from outbox_events where event_type='PLAN_PUBLISHED' and aggregate_id=?").param(id).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from command_receipts where actor_id=? and command_type='PUBLISH_PLAN_VERSION'").param(tutor.accountId()).query(Integer.class).single()).isEqualTo(1);
    }
    @Test void INV_61_ended_class_blocks_new_writes_but_allows_publication_during_read_window() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isCreated()));
        approve(id,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk());
        publish(id,planRevision(id),UUID.randomUUID().toString()).andExpect(status().isOk());
        jdbc.sql("update classes set status='ENDED',ended_at=now() where id=?").param(classId).update();
        create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isConflict());
        publish(id,planRevision(id),UUID.randomUUID().toString()).andExpect(status().isConflict());
        publication(parent).andExpect(status().isOk());
        jdbc.sql("update classes set ended_at=now()-interval '91 days' where id=?").param(classId).update();
        publication(parent).andExpect(status().isNotFound());
    }
    @Test void TX12_invalid_final_citation_rolls_back_receipt_plan_and_content() throws Exception {
        String key=UUID.randomUUID().toString();
        create(tutor,key,body(true).replace("Synthetic algebra evidence","Not in source")).andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select count(*) from lesson_plans where class_id=?").param(classId).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from command_receipts where actor_id=? and idempotency_key=?").params(tutor.accountId(),key).query(Integer.class).single()).isZero();
        create(tutor,key,body(true)).andExpect(status().isCreated());
    }
    ResultActions revokeSource() throws Exception { return revokeSource(1); }
    ResultActions revokeSource(long revision) throws Exception {
        return mvc.perform(post("/api/v1/material-versions/"+source+"/revoke").with(sessions().as(tutor))
                .header("If-Match","\""+revision+"\"").header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json")
                .content("{\"reason\":\"Synthetic withdrawal\"}")).andExpect(Contract.matches());
    }
    void tutorOwnedSource() {
        // UC10: R0 uploads belong to the tutor. The other fixtures exercise a grantee's reads.
        jdbc.sql("update materials set owner_id=? where id=(select material_id from material_versions where id=?)")
                .params(tutor.accountId(),source).update();
    }
    @Test void INV_42_43_45_owner_drafts_with_old_epoch_are_hidden_after_temporary_download_grant_revocation() throws Exception {
        tutorOwnedSource();
        // Reproduce demo smoke: temporary DOWNLOAD_ORIGINAL grant, plans, then revoke that grant.
        var granted=mvc.perform(post("/api/v1/material-versions/"+source+"/grants").with(sessions().as(tutor))
                .header("If-Match","\"1\"").header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json")
                .content("{\"audience\":\"CLASS_MEMBERS\",\"capability\":\"DOWNLOAD_ORIGINAL\",\"basis\":\"Synthetic smoke grant\"}"))
                .andExpect(Contract.matches()).andExpect(status().isCreated());
        UUID grant=id(granted);
        UUID draft=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        UUID approved=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        approve(approved,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk());
        // Manual plans remain readable without USE_AI before the epoch changes.
        for(UUID plan:List.of(draft,approved)) read(tutor,plan).andExpect(status().isOk());
        mvc.perform(delete("/api/v1/material-versions/"+source+"/grants/"+grant).with(sessions().as(tutor))
                .header("If-Match","\"2\"").header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json")
                .content("{\"reason\":\"Synthetic smoke cleanup\"}"))
                .andExpect(Contract.matches()).andExpect(status().isOk());
        for(UUID plan:List.of(draft,approved)) read(tutor,plan).andExpect(status().isConflict())
                .andExpect(header().string("Cache-Control","private, no-store"))
                .andExpect(jsonPath("$.code").value("SOURCE_REVOKED"))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Synthetic lesson"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Synthetic algebra evidence"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Private synthetic answer"))))
                .andExpect(jsonPath("$.activities").doesNotExist())
                .andExpect(jsonPath("$.citations").doesNotExist()).andExpect(jsonPath("$.privateDraftAnswer").doesNotExist());
        assertThat(jdbc.sql("select access_epoch from material_versions where id=?").param(source).query(Long.class).single()).isEqualTo(3);
        assertThat(jdbc.sql("select state from material_versions where id=?").param(source).query(String.class).single()).isEqualTo("READY");
        assertThat(jdbc.sql("select reason_code from revocation_ledger where material_version_id=? and new_epoch=3").param(source).query(String.class).single()).isEqualTo("GRANT_REVOKED");
        assertThat(jdbc.sql("select source_affected from plan_versions where id=?").param(draft).query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("select source_affected from plan_versions where id=?").param(approved).query(Boolean.class).single()).isFalse();
        assertThat(jdbc.sql("select count(*) from plan_dependencies where plan_version_id in (?,?) and source_epoch=2")
                .params(draft,approved).query(Integer.class).single()).isEqualTo(2);
        // A fresh manual version uses the current epoch; old approved content stays immutable.
        UUID fresh=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        read(tutor,fresh).andExpect(status().isOk()).andExpect(jsonPath("$.citations[0].materialTitle").value("Synthetic source"));
        assertThat(jdbc.sql("select revision from plan_versions where id=?").param(approved).query(Long.class).single()).isEqualTo(2);
        // Any grant change also increments access_epoch conservatively (grantMaterial contract).
        mvc.perform(post("/api/v1/material-versions/"+source+"/grants").with(sessions().as(tutor))
                .header("If-Match","\"3\"").header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json")
                .content("{\"audience\":\"CLASS_MEMBERS\",\"capability\":\"READ_DERIVATIVE\",\"basis\":\"Synthetic grant change\"}"))
                .andExpect(Contract.matches()).andExpect(status().isCreated());
        read(tutor,fresh).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SOURCE_REVOKED"));
    }
    @Test void INV_43_TX09_real_revoke_after_publication_preserves_approved_content_and_blocks_all_projections() throws Exception {
        tutorOwnedSource();
        UUID published=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        approve(published,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk());
        publish(published,planRevision(published),UUID.randomUUID().toString()).andExpect(status().isOk());
        UUID draft=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        revokeSource().andExpect(status().isOk()).andExpect(jsonPath("$.affectedPlanVersionIds",org.hamcrest.Matchers.hasItems(published.toString(),draft.toString())));
        assertThat(jdbc.sql("select source_affected from plan_versions where id=?").param(draft).query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("select revision from plan_versions where id=?").param(published).query(Long.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select cited_excerpt from plan_citations where plan_version_id=?").param(published).query(String.class).single()).isEqualTo("Synthetic algebra evidence");
        publication(parent).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SOURCE_REVOKED"));
        publication(tutor).andExpect(status().isConflict());
        read(tutor,published).andExpect(status().isConflict());
        read(tutor,draft).andExpect(status().isConflict());
    }
    @Test void TX09_TX14_real_revoke_and_publish_overlap_on_postgres_and_serialize_safely() throws Exception {
        tutorOwnedSource();
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(true)).andExpect(status().isCreated()));
        approve(id,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk()); long revision=planRevision(id);
        var locked=new CountDownLatch(1); var release=new CountDownLatch(1);
        try(var pool=Executors.newFixedThreadPool(3)) {
            var holder=pool.submit(()->tx.executeWithoutResult(s->{
                jdbc.sql("select id from classes where id=? for update").param(classId).query(UUID.class).single(); locked.countDown();
                try { if(!release.await(30,TimeUnit.SECONDS)) throw new IllegalStateException("test lock timeout"); }
                catch(InterruptedException ex) { throw new IllegalStateException(ex); }
            }));
            assertThat(locked.await(15,TimeUnit.SECONDS)).isTrue();
            var publish=pool.submit(()->publish(id,revision,UUID.randomUUID().toString()).andReturn().getResponse().getStatus());
            var revoke=pool.submit(()->revokeSource().andReturn().getResponse().getStatus());
            try { awaitWaiters(2); } finally { release.countDown(); }
            holder.get(15,TimeUnit.SECONDS); int result=publish.get(15,TimeUnit.SECONDS);
            assertThat(result).isIn(200,409); assertThat(revoke.get(15,TimeUnit.SECONDS)).isEqualTo(200);
            publication(parent).andExpect(result==200?status().isConflict():status().isNotFound());
        }
        assertThat(jdbc.sql("select state from material_versions where id=?").param(source).query(String.class).single()).isEqualTo("REVOKED");
    }
    @Test void UC15_publication_notification_deduplicates_and_evaluation_payload_has_no_private_content() throws Exception {
        UUID id=id(create(tutor,UUID.randomUUID().toString(),body(false)).andExpect(status().isCreated()));
        approve(id,1,UUID.randomUUID().toString(),review()).andExpect(status().isOk());
        publish(id,planRevision(id),UUID.randomUUID().toString()).andExpect(status().isOk());
        var event=jdbc.sql("""
            select id,aggregate_type,aggregate_id,event_type,payload::text,dedupe_key,1 attempts from outbox_events where aggregate_id=? and event_type='PLAN_PUBLISHED'
            """).param(id).query(OutboxQueue.ClaimedEvent.class).single();
        var handler=handlers.stream().filter(h->h.eventType().equals("PLAN_PUBLISHED")).findFirst().orElseThrow();
        handler.handle(event); handler.handle(event);
        assertThat(jdbc.sql("select count(*) from notifications where recipient_id=? and event_id=?").params(parent.accountId(),event.id()).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select target_id from notifications where recipient_id=? and event_id=?").params(parent.accountId(),event.id()).query(UUID.class).single()).isEqualTo(session);
        var events=jdbc.sql("select payload::text from outbox_events where aggregate_id=? and event_type like 'evaluation.plan.%'")
                .param(UUID.fromString(com.jayway.jsonpath.JsonPath.read(read(tutor,id).andReturn().getResponse().getContentAsString(),"$.planId"))).query(String.class).list();
        assertThat(events).hasSize(2).allSatisfy(p->assertThat(p).doesNotContain("Synthetic","Private",parent.accountId().toString(),tutor.accountId().toString()));
    }
    @Test void S2_4_list_skips_epoch_mismatched_version_and_returns_only_fresh_version() throws Exception {
        tutorOwnedSource();
        UUID oldDraft=id(create(tutor,UUID.randomUUID().toString(),
                body(true).replace("Synthetic lesson","Stale epoch lesson").replace("Private synthetic answer","Stale private answer"))
                .andExpect(status().isCreated()));
        // Advance access_epoch without revoking the material itself (same mechanism as grant creation/revocation).
        var granted=mvc.perform(post("/api/v1/material-versions/"+source+"/grants").with(sessions().as(tutor))
                .header("If-Match","\"1\"").header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json")
                .content("{\"audience\":\"CLASS_MEMBERS\",\"capability\":\"DOWNLOAD_ORIGINAL\",\"basis\":\"Synthetic grant\"}"))
                .andExpect(Contract.matches()).andExpect(status().isCreated());
        UUID grant=id(granted);
        mvc.perform(delete("/api/v1/material-versions/"+source+"/grants/"+grant).with(sessions().as(tutor))
                .header("If-Match","\"2\"").header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json")
                .content("{\"reason\":\"Synthetic grant cleanup\"}"))
                .andExpect(Contract.matches()).andExpect(status().isOk());
        UUID freshDraft=id(create(tutor,UUID.randomUUID().toString(),
                body(true).replace("Synthetic lesson","Fresh epoch lesson"))
                .andExpect(status().isCreated()));
        mvc.perform(get(path()+"/plan-versions").with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(freshDraft.toString()))
                .andExpect(jsonPath("$.items[0].title").value("Fresh epoch lesson"))
                .andExpect(jsonPath("$.nextCursor").value(org.hamcrest.Matchers.nullValue()))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString(oldDraft.toString()))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Stale epoch lesson"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Stale private answer"))));
        read(tutor,oldDraft).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SOURCE_REVOKED"));
        mvc.perform(get(path()+"/plan-versions").with(sessions().as(parent))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        mvc.perform(get(path()+"/plan-versions").with(sessions().as(newActor(Actor.Role.TUTOR)))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        mvc.perform(get(path()+"/plan-versions").with(sessions().as(newActor(Actor.Role.ADMIN)))).andExpect(Contract.matches()).andExpect(status().isNotFound());
        mvc.perform(get(path()+"/plan-versions")).andExpect(Contract.matches()).andExpect(status().isUnauthorized());
    }
    @Test void S2_4_list_preserves_original_cursor_and_reads_valid_items_after_skipped_ones() throws Exception {
        tutorOwnedSource();
        UUID oldestManual=id(create(tutor,UUID.randomUUID().toString(),
                body(false).replace("Synthetic lesson","Oldest manual lesson")).andExpect(status().isCreated()));
        UUID middleRevoked=id(create(tutor,UUID.randomUUID().toString(),
                body(true).replace("Synthetic lesson","Middle revoked lesson").replace("Private synthetic answer","Middle private answer"))
                .andExpect(status().isCreated()));
        jdbc.sql("update material_versions set access_epoch=access_epoch+1,revision=revision+1 where id=?").param(source).update();
        UUID newestValid=id(create(tutor,UUID.randomUUID().toString(),
                body(true).replace("Synthetic lesson","Newest valid lesson")).andExpect(status().isCreated()));
        jdbc.sql("update plan_versions set created_at=now()-interval '3 minutes' where id=?").param(oldestManual).update();
        jdbc.sql("update plan_versions set created_at=now()-interval '2 minutes' where id=?").param(middleRevoked).update();
        jdbc.sql("update plan_versions set created_at=now()-interval '1 minute' where id=?").param(newestValid).update();
        var page1=mvc.perform(get(path()+"/plan-versions?limit=2").with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(newestValid.toString()))
                .andExpect(jsonPath("$.nextCursor").isString())
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Middle revoked lesson"))))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("Middle private answer"))));
        String cursor1=com.jayway.jsonpath.JsonPath.read(page1.andReturn().getResponse().getContentAsString(),"$.nextCursor");
        mvc.perform(get(path()+"/plan-versions").param("limit","2").param("cursor",cursor1).with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(oldestManual.toString()))
                .andExpect(jsonPath("$.nextCursor").value(org.hamcrest.Matchers.nullValue()));
        // Now revoke the source completely: the two newest items become SOURCE_REVOKED ahead of oldestManual.
        revokeSource(2).andExpect(status().isOk());
        var emptyPage1=mvc.perform(get(path()+"/plan-versions?limit=1").with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk()).andExpect(jsonPath("$.items.length()").value(0)).andExpect(jsonPath("$.nextCursor").isString());
        String c1=com.jayway.jsonpath.JsonPath.read(emptyPage1.andReturn().getResponse().getContentAsString(),"$.nextCursor");
        var emptyPage2=mvc.perform(get(path()+"/plan-versions").param("limit","1").param("cursor",c1).with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0)).andExpect(jsonPath("$.nextCursor").isString());
        String c2=com.jayway.jsonpath.JsonPath.read(emptyPage2.andReturn().getResponse().getContentAsString(),"$.nextCursor");
        mvc.perform(get(path()+"/plan-versions").param("limit","1").param("cursor",c2).with(sessions().as(tutor)))
                .andExpect(Contract.matches()).andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(oldestManual.toString()))
                .andExpect(jsonPath("$.nextCursor").value(org.hamcrest.Matchers.nullValue()));
    }
    @Test void S2_4_list_reads_later_source_backed_version_after_skipping_earlier_revoked_item() throws Exception {
        tutorOwnedSource();
        UUID secondMaterial=UUID.randomUUID(),secondSource=UUID.randomUUID(),secondSegment=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Second synthetic source')")
                .params(secondMaterial,classId,tutor.accountId()).update();
        jdbc.sql("""
            insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,state,
                teacher_reviewed_at,extracted_characters,pdf_pages,created_at,expires_at,filename,permission_basis)
            values (?,?,?,1,?,'application/pdf',10,?,'READY',now(),50,1,now(),now()+interval '60 seconds','second.pdf','Synthetic test')
            """).params(secondSource,secondMaterial,classId,secondSource.toString(),"b".repeat(64)).update();
        jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable) values (?,?,?,1,'Page 1','Second source evidence',true)")
                .params(secondSegment,secondSource,classId).update();
        String validBody=body(true).replace(source.toString(),secondSource.toString()).replace(segment.toString(),secondSegment.toString())
                .replace("Synthetic algebra evidence","Second source evidence").replace("Synthetic lesson","Older source-backed lesson");
        UUID olderValid=id(create(tutor,UUID.randomUUID().toString(),validBody).andExpect(status().isCreated()));
        UUID newerRevoked=id(create(tutor,UUID.randomUUID().toString(),body(true).replace("Synthetic lesson","Newer revoked lesson"))
                .andExpect(status().isCreated()));
        jdbc.sql("update plan_versions set created_at=now()-interval '2 minutes' where id=?").param(olderValid).update();
        jdbc.sql("update plan_versions set created_at=now()-interval '1 minute' where id=?").param(newerRevoked).update();
        revokeSource().andExpect(status().isOk());
        mvc.perform(get(path()+"/plan-versions").with(sessions().as(tutor))).andExpect(Contract.matches())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].id").value(olderValid.toString()))
                .andExpect(jsonPath("$.items[0].citations[0].materialTitle").value("Second synthetic source"));
    }
}
