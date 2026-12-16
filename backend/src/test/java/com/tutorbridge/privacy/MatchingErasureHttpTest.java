package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.tutorbridge.HttpTest;
import com.tutorbridge.Contract;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.Embeddings;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.privacy.internal.ErasureRestoreGate;
import com.tutorbridge.privacy.internal.PrivacyPurgeService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;
import java.util.UUID;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.support.TransactionTemplate;

class MatchingErasureHttpTest extends HttpTest {
    record Data(UUID parent, UUID student, UUID tutor, UUID profile, UUID need, UUID version,
            UUID offer, UUID classroom, UUID run, UUID calendar) {}
    @Autowired TransactionTemplate tx;
    @Autowired PrivacyPurgeService purge;
    @Autowired ErasureRestoreGate gate;
    @Autowired Embeddings embeddings;
    private final java.util.List<UUID> requests=new java.util.ArrayList<>();

    @AfterEach void removeTestRequests() {
        tx.executeWithoutResult(s -> {
            for (UUID request:requests) {
                UUID ledger=jdbc.sql("select deletion_ledger_id from privacy_requests where id=?").param(request).query(UUID.class).single();
                for (String table:java.util.List.of("privacy_request_sources","privacy_request_classes","privacy_store_tasks","privacy_minimal_holds"))
                    jdbc.sql("delete from "+table+" where request_id=?").param(request).update();
                jdbc.sql("delete from privacy_ledger_exports where deletion_ledger_id=?").param(ledger).update();
                jdbc.sql("delete from privacy_requests where id=?").param(request).update();
                jdbc.sql("delete from deletion_ledger where id=?").param(ledger).update();
                jdbc.sql("delete from privacy_creation_intents where id=?").param(request).update();
            }
        });
    }

    @BeforeEach void divisions() {
        jdbc.sql("insert into admin_divisions(code,name,level,catalog_version) values ('99','Synthetic','PROVINCE','test') on conflict do nothing").update();
        jdbc.sql("insert into admin_divisions(code,name,level,province_code,catalog_version) values ('99001','Synthetic','WARD','99','test') on conflict do nothing").update();
    }

    private Data data() {
        return tx.execute(transaction -> {
        var f=new OfferFixture(jdbc,tx);
        var student=f.student(); var tutor=f.tutor(); var need=f.need(student);
        UUID offer=UUID.randomUUID(), classroom=UUID.randomUUID(), run=UUID.randomUUID();
        UUID calendar=jdbc.sql("select id from calendars where owner_kind='TUTOR' and owner_id=?").param(tutor.id()).query(UUID.class).single();
        jdbc.sql("""
                update need_versions set teaching_mode='IN_PERSON',ward_code='99001',learning_goals='{FOUNDATION}',
                curriculum='CANH_DIEU',teaching_styles='{PATIENT_EXPLAINING}',tutor_gender_required='FEMALE',criminal_record_required=true
                where id=?
                """).param(need.versionId()).update();
        jdbc.sql("insert into matching_runs(id,need_version_id,mode,algorithm_version,config_version,status,expires_at) values (?,?,'B','test','test','COMPLETED',now()+interval '1 day')")
                .params(run,need.versionId()).update();
        jdbc.sql("""
                insert into matching_candidates(run_id,tutor_id,profile_id,tutor_calendar_id,rank,e,a,score,quoted_price,hard_filters_passed,
                  m,v,d,distance_km,reason_items) values (?,?,?,?,1,1,1,1,100000,true,1,1,1,2,'[{"code":"DISTANCE"}]')
                """).params(run,tutor.id(),tutor.profileId(),calendar).update();
        jdbc.sql("""
                insert into class_offers(id,need_id,need_version_id,tutor_id,profile_id,tutor_calendar_id,student_calendar_id,run_id,
                  state,goal_snapshot,duration_minutes,frequency,cycle_start_date,rate_vnd_60,price_vnd_session,sent_at,expires_at,teaching_mode,ward_code)
                select ?,n.id,v.id,?,?,?,v.student_calendar_id,?,'ACCEPTED',v.goal,90,1,v.start_date,100000,150000,now(),now()+interval '48 hours','IN_PERSON','99001'
                from learning_needs n join need_versions v on v.need_id=n.id where v.id=?
                """).params(offer,tutor.id(),tutor.profileId(),calendar,run,need.versionId()).update();
        for (int n=0;n<4;n++) {
            var start=f.sessionStart(18,0).plusWeeks(n);
            jdbc.sql("insert into offer_sessions values (?,?,tstzrange(?,?,'[)'))")
                    .params(offer,n+1,start,start.plusMinutes(90)).update();
        }
        jdbc.sql("""
                insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session,teaching_mode,ward_code)
                values (?,?,?,?,?,'WAITING',90,150000,'IN_PERSON','99001')
                """).params(classroom,need.id(),offer,student.id(),tutor.id()).update();
        jdbc.sql("insert into need_hidden_tutors values (?,?,now())").params(need.id(),tutor.id()).update();
        jdbc.sql("insert into matching_events(run_id,tutor_id,event_type,object_id,created_at) values (?,?,'PROFILE_VIEWED',?,now())")
                .params(run,tutor.id(),run).update();
        jdbc.sql("insert into tutor_profile_embeddings(profile_id,config_version,content_sha256,embedding) select ?,'e5s-v1',repeat('a',64),array_fill(0.1::real,array[384])::vector")
                .param(tutor.profileId()).update();
        jdbc.sql("insert into need_version_embeddings(need_version_id,config_version,content_sha256,embedding) select ?,'e5s-v1',repeat('a',64),array_fill(0.1::real,array[384])::vector")
                .param(need.versionId()).update();
        UUID historical=UUID.randomUUID();
        jdbc.sql("""
                insert into need_versions(id,need_id,version,goal,teaching_mode,ward_code,learning_goals)
                values (?,?,2,'Synthetic historical goal','BOTH','99001','{ADVANCED}')
                """).params(historical,need.id()).update();
        jdbc.sql("insert into need_version_embeddings(need_version_id,config_version,content_sha256,embedding) select ?,'e5s-v1',repeat('a',64),array_fill(0.1::real,array[384])::vector")
                .param(historical).update();
        jdbc.sql("""
                insert into embedding_tasks(id,subject_kind,subject_id,config_version,content_sha256,state,lease_token,lease_until,deadline_at,attempts,created_at,updated_at)
                values (?,'NEED_VERSION',?,'e5s-v1',repeat('a',64),'LEASED',1,now()+interval '1 minute',now()+interval '2 minutes',1,now(),now())
                """).params(UUID.randomUUID(),historical).update();
        for (var subject:java.util.Map.of("NEED_VERSION",need.versionId(),"TUTOR_PROFILE",tutor.profileId()).entrySet()) {
            jdbc.sql("insert into embedding_tasks(id,subject_kind,subject_id,config_version,content_sha256,created_at,updated_at) values (?,?,?,'e5s-v1',repeat('a',64),now(),now())")
                    .params(UUID.randomUUID(),subject.getKey(),subject.getValue()).update();
        }
        UUID receipt=UUID.randomUUID();
        jdbc.sql("""
                insert into command_receipts(id,actor_id,command_type,idempotency_key,payload_sha256,state,expires_at)
                values (?,?,'CONFIRM_CALENDAR',?,repeat('a',64),'SUCCEEDED',now()+interval '7 days')
                """).params(receipt,tutor.id(),UUID.randomUUID().toString()).update();
        jdbc.sql("insert into tutor_calendar_confirmations values (?,?,now())").params(receipt,calendar).update();
        jdbc.sql("update calendars set confirmed_at=now() where id=?").param(calendar).update();
        return new Data(student.parentId(),student.id(),tutor.id(),tutor.profileId(),need.id(),need.versionId(),offer,classroom,run,calendar);
        });
    }

    private UUID erase(UUID account, Actor.Role role) throws Exception {
        String token=UUID.randomUUID().toString();
        String digest=HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        jdbc.sql("insert into auth_challenges(id,account_id,purpose,token_digest,expires_at) values (?,?,'REAUTH',?,now()+interval '5 minutes')")
                .params(UUID.randomUUID(),account,digest).update();
        var response=mvc.perform(post("/api/v1/privacy/requests")
                .with(sessions().as(new Actor(account,role,UUID.randomUUID())))
                .header("Idempotency-Key",UUID.randomUUID().toString()).contentType("application/json")
                .content("{\"scope\":\"ACCOUNT\",\"subjectId\":\""+account+"\",\"reauthToken\":\""+token+"\"}"))
                .andExpect(Contract.matches()).andExpect(status().isAccepted()).andReturn().getResponse();
        UUID request=UUID.fromString(com.jayway.jsonpath.JsonPath.read(response.getContentAsString(),"$.id"));
        requests.add(request);
        return request;
    }

    @ParameterizedTest @ValueSource(booleans={false,true})
    void AC_UC16_04_CR017_account_erasure_removes_matching_data_and_preserves_other_family(boolean tutor) throws Exception {
        var subject=data(); var other=data();
        if (!tutor) jdbc.sql("""
                insert into matching_candidates(run_id,tutor_id,profile_id,tutor_calendar_id,rank,e,a,score,quoted_price,hard_filters_passed,
                  m,v,d,distance_km,reason_items,pinned_previous,history)
                values (?,?,?,?,6,1,1,1,100000,true,1,1,1,2,'[]',true,'SIBLING')
                """).params(subject.run(),other.tutor(),other.profile(),other.calendar()).update();
        UUID account=tutor ? subject.tutor() : subject.parent();
        UUID request=erase(account,tutor ? Actor.Role.TUTOR : Actor.Role.PARENT);
        assertThat(purge.sweep()).isGreaterThanOrEqualTo(6);
        assertThat(jdbc.sql("select state from privacy_requests where id=?").param(request).query(String.class).single()).isEqualTo("ACTIVE_STORES_PURGED");
        for (String table:java.util.List.of("class_offers","classes")) {
            UUID id=table.equals("classes") ? subject.classroom() : subject.offer();
            assertThat(count("select count(*) from "+table+" where id=? and ward_code is not null",id)).isZero();
        }
        assertThat(count("select count(*) from need_hidden_tutors where need_id=?",subject.need())).isZero();
        assertThat(count("select count(*) from matching_events where run_id=?",subject.run())).isZero();
        assertThat(count("select count(*) from matching_candidates where run_id=? and (distance_km is not null or reason_items is not null)",subject.run())).isZero();
        if (tutor) {
            assertThat(count("select count(*) from tutor_profile_embeddings where profile_id=?",subject.profile())).isZero();
            assertThat(count("select count(*) from embedding_tasks where subject_id=?",subject.profile())).isZero();
            assertThat(count("select count(*) from tutor_calendar_confirmations where calendar_id=?",subject.calendar())).isZero();
            assertThat(count("select count(*) from calendars where id=? and confirmed_at is not null",subject.calendar())).isZero();
            assertThat(count("select count(*) from need_version_embeddings where need_version_id=?",subject.version())).isEqualTo(1);
        } else {
            assertThat(count("select count(*) from need_version_embeddings where need_version_id=?",subject.version())).isZero();
            assertThat(count("select count(*) from need_version_embeddings e join need_versions v on v.id=e.need_version_id where v.need_id=?",subject.need())).isZero();
            assertThat(count("select count(*) from embedding_tasks t join need_versions v on t.subject_kind='NEED_VERSION' and v.id=t.subject_id where v.need_id=?",subject.need())).isZero();
            assertThat(count("select count(*) from embedding_tasks where subject_id=?",subject.version())).isZero();
            assertThat(count("select count(*) from need_versions where id=? and (ward_code is not null or cardinality(learning_goals)>0 or curriculum is not null or cardinality(teaching_styles)>0 or tutor_gender_required is not null or criminal_record_required)",subject.version())).isZero();
        }
        assertThat(count("select count(*) from need_version_embeddings where need_version_id=?",other.version())).isEqualTo(1);
        assertThat(count("select count(*) from tutor_profile_embeddings where profile_id=?",other.profile())).isEqualTo(1);
        assertThat(count("select count(*) from matching_events where run_id=?",other.run())).isEqualTo(2);
        assertThat(count("select count(*) from classes where id=? and ward_code='99001'",other.classroom())).isEqualTo(1);
        assertThat(count("select count(*) from privacy_store_tasks where request_id=? and state='SUCCEEDED' and evidence_ref is not null",request)).isEqualTo(6);
        assertThat(count("select count(*) from privacy_ledger_exports e join privacy_requests r on r.deletion_ledger_id=e.deletion_ledger_id where r.id=? and e.state='CONFIRMED'",request)).isEqualTo(1);
        assertThat(gate.ledger().read()).anyMatch(e -> e.type().equals("ACCOUNT") && e.subjectDigest().equals(gate.ledger().digest("ACCOUNT",account)));
        assertThat(purge.sweep()).isZero();
    }

    @Test void AC_UC16_CR017_minimal_hold_preserves_case_but_removes_location_and_vectors() throws Exception {
        var subject=data();
        UUID support=UUID.randomUUID();
        jdbc.sql("insert into support_cases(id,reporter_id,class_id,category,description) values (?,?,?,'OTHER','Synthetic retained case')")
                .params(support,subject.parent(),subject.classroom()).update();
        UUID request=erase(subject.parent(),Actor.Role.PARENT);
        Actor admin=newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id,capability,granted_by) values (?,'PRIVACY',?)").params(admin.accountId(),admin.accountId()).update();
        try {
            long revision=jdbc.sql("select revision from privacy_requests where id=?").param(request).query(Long.class).single();
            mvc.perform(post("/api/v1/admin/privacy/"+request+"/hold").with(sessions().as(admin))
                    .header("Idempotency-Key",UUID.randomUUID().toString()).header("If-Match","\""+revision+"\"")
                    .contentType("application/json").content("{\"minimalScope\":\"Synthetic case\",\"reason\":\"Synthetic dispute\",\"reviewAt\":\""+java.time.Instant.now().plusSeconds(86400)+"\"}"))
                    .andExpect(Contract.matches()).andExpect(status().isCreated());
            purge.sweep();
            assertThat(jdbc.sql("select state from privacy_store_tasks where request_id=? and store='DB_CONTENT'").param(request).query(String.class).single()).isEqualTo("HELD_MINIMAL");
            assertThat(jdbc.sql("select description from support_cases where id=?").param(support).query(String.class).single()).isEqualTo("Synthetic retained case");
            assertThat(count("select count(*) from classes where id=? and ward_code is not null",subject.classroom())).isZero();
            assertThat(count("select count(*) from need_version_embeddings where need_version_id=?",subject.version())).isZero();
            assertThat(count("select count(*) from matching_events where run_id=?",subject.run())).isZero();
        } finally {
            jdbc.sql("update admin_assignments set revoked_at=now() where account_id=? and revoked_at is null").param(admin.accountId()).update();
        }
    }

    @Test void AC_UC16_CR017_scrub_requires_active_lease_and_preserves_agreed_terms() throws Exception {
        var subject=data();
        assertThatThrownBy(() -> embeddings.purgeForErasure(UUID.randomUUID()))
                .isInstanceOf(org.springframework.transaction.IllegalTransactionStateException.class);
        assertThatThrownBy(() -> jdbc.sql("select privacy_scrub_matching_data(?)").param(UUID.randomUUID()).query(Integer.class).single())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.sql("update class_offers set ward_code=null where id=?").param(subject.offer()).update())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThatThrownBy(() -> jdbc.sql("update classes set ward_code=null where id=?").param(subject.classroom()).update())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        UUID request=erase(subject.parent(),Actor.Role.PARENT);
        assertThatThrownBy(() -> jdbc.sql("select privacy_scrub_matching_data(?)").param(request).query(Integer.class).single())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
        assertThat(count("select count(*) from need_version_embeddings where need_version_id=?",subject.version())).isEqualTo(1);
        purge.sweep();
        assertThatThrownBy(() -> jdbc.sql("select privacy_scrub_matching_data(?)").param(request).query(Integer.class).single())
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    private int count(String sql,UUID id) { return jdbc.sql(sql).param(id).query(Integer.class).single(); }

    @Test void AC_UC16_CR017_purge_waits_for_inflight_embedding_scan_and_removes_its_last_task() throws Exception {
        var subject=data();
        UUID request=erase(subject.tutor(),Actor.Role.TUTOR);
        jdbc.sql("update privacy_requests set state='PURGING' where id=?").param(request).update();
        jdbc.sql("update privacy_store_tasks set state='RUNNING',attempts=1,lease_until=now()+interval '2 minutes' where request_id=? and store='DB_CONTENT'")
                .param(request).update();
        java.util.concurrent.CompletableFuture<Void> scrub;
        try (var scan=java.sql.DriverManager.getConnection(com.tutorbridge.PostgresTestSupport.jdbcUrl(),
                "tutorbridge_app",com.tutorbridge.PostgresTestSupport.APP_PASSWORD)) {
            scan.setAutoCommit(false);
            try (var statement=scan.prepareStatement("select pg_advisory_xact_lock(170062)")) { statement.execute(); }
            scrub=com.tutorbridge.Concurrently.run(() -> tx.executeWithoutResult(s -> embeddings.purgeForErasure(request)));
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(20)).until(() ->
                    jdbc.sql("select count(*) from pg_stat_activity where wait_event_type='Lock' and wait_event='advisory' and query like 'select privacy_scrub_matching_data%'")
                            .query(Integer.class).single()>0);
            // The scan resolved this content before the account was blocked, then enqueued it late.
            try (var insert=scan.prepareStatement("""
                    insert into tutorbridge.embedding_tasks(id,subject_kind,subject_id,config_version,content_sha256,created_at,updated_at)
                    values (?,'TUTOR_PROFILE',?,'e5s-v1',repeat('b',64),now(),now())
                    """)) {
                insert.setObject(1,UUID.randomUUID()); insert.setObject(2,subject.profile()); insert.executeUpdate();
            }
            scan.commit();
        }
        scrub.get(30,java.util.concurrent.TimeUnit.SECONDS);
        assertThat(count("select count(*) from embedding_tasks where subject_id=?",subject.profile())).isZero();
        assertThat(count("select count(*) from tutor_profile_embeddings where profile_id=?",subject.profile())).isZero();
        jdbc.sql("update privacy_store_tasks set state='PENDING',lease_until=null where request_id=? and store='DB_CONTENT'").param(request).update();
        purge.sweep();
    }
}
