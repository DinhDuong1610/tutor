package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Contract;
import com.tutorbridge.Concurrently;
import com.tutorbridge.HttpTest;
import com.tutorbridge.PostgresTestSupport;
import com.tutorbridge.classes.api.NeedEmbeddingTasks;
import com.tutorbridge.classes.api.TutorTeachingModes;
import com.tutorbridge.platform.api.Actor;
import java.time.Instant;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.transaction.support.TransactionTemplate;

/** CR-017 M1. Real PostgreSQL, synthetic families; test adapters stand in for M2/M3 only. */
@Import(TutorCalendarReplayHttpTest.MovableClockConfig.class)
class MatchingM1HttpTest extends HttpTest {
    @Autowired TutorCalendarReplayHttpTest.MovableClock clock;
    @Autowired TransactionTemplate tx;
    @Autowired org.springframework.context.ApplicationContext context;
    @AfterEach void reset() { clock.reset(); }

    @Test void CR017_catalog_pages_are_scoped_and_do_not_expose_coordinates() throws Exception {
        Actor parent = newActor(Actor.Role.PARENT);
        String first = mvc.perform(get("/api/v1/admin-divisions?limit=1").with(sessions().as(parent)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.catalogVersion").value("demo-1"))
                .andExpect(jsonPath("$.items[0].code").value("01"))
                .andExpect(jsonPath("$.items[0].latitude").doesNotExist())
                .andReturn().getResponse().getContentAsString();
        String cursor = JsonPath.read(first,"$.nextCursor");
        mvc.perform(get("/api/v1/admin-divisions").param("cursor",cursor).param("limit","1")
                        .with(sessions().as(parent)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.items[0].code").value("79"))
                .andExpect(jsonPath("$.nextCursor").isEmpty());
        mvc.perform(get("/api/v1/admin-divisions?provinceCode=01").with(sessions().as(parent)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.items[0].code").value("00001"))
                .andExpect(jsonPath("$.items[0].provinceCode").value("01"));
        mvc.perform(get("/api/v1/admin-divisions?provinceCode=99").with(sessions().as(parent)))
                .andExpect(status().isNotFound()).andExpect(Contract.matches());
        mvc.perform(get("/api/v1/admin-divisions?provinceCode=01").param("cursor",cursor)
                        .with(sessions().as(parent)))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        mvc.perform(get("/api/v1/admin-divisions?limit=51").with(sessions().as(parent)))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        mvc.perform(get("/api/v1/admin-divisions")).andExpect(status().isUnauthorized()).andExpect(Contract.matches());
    }

    @Test void CR017_catalog_resource_import_is_idempotent_and_does_not_invent_centroids() throws Exception {
        var loader=context.getBean("divisionCatalogLoader",org.springframework.boot.ApplicationRunner.class);
        long before=jdbc.sql("select count(*) from admin_divisions where catalog_version='demo-1'").query(Long.class).single();
        loader.run(new org.springframework.boot.DefaultApplicationArguments());
        loader.run(new org.springframework.boot.DefaultApplicationArguments());
        assertThat(before).isEqualTo(5);
        assertThat(jdbc.sql("select count(*) from admin_divisions where catalog_version='demo-1'").query(Long.class).single()).isEqualTo(before);
        // Provinces and the synthetic test ward 00001 carry no centroid; only rows copied from vn2025-v520.csv do.
        assertThat(jdbc.sql("select code from admin_divisions where catalog_version='demo-1' and latitude is null and longitude is null order by code")
                .query(String.class).list()).containsExactly("00001","01","79");
        assertThat(jdbc.sql("select latitude||','||longitude from admin_divisions where code='00004'").query(String.class).single())
                .isEqualTo("21.03853,105.83806");
    }

    private UUID student(Actor parent) {
        UUID student = UUID.randomUUID();
        jdbc.sql("insert into students(id,parent_id,display_name) values (?,?,'Synthetic student')")
                .params(student,parent.accountId()).update();
        return student;
    }

    private String draft(String extras) {
        return """
                {"goal":"Cung co kien thuc phuong trinh bac nhat mot an","budgetVndSession":200000,
                "durationMinutes":90,"frequencyPer7Days":1,"cycleStartDate":"%s"%s}
                """.formatted(LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1),extras);
    }

    private String create(Actor parent, UUID student, String body) throws Exception {
        return mvc.perform(post("/api/v1/students/"+student+"/needs").with(sessions().as(parent))
                        .header("Idempotency-Key",UUID.randomUUID()).contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isCreated()).andExpect(Contract.matches())
                .andReturn().getResponse().getContentAsString();
    }

    private ResultActions confirm(Actor actor, UUID need, String key, String revision) throws Exception {
        return mvc.perform(post("/api/v1/needs/"+need+"/confirm").with(sessions().as(actor))
                .header("Idempotency-Key",key).header("If-Match",revision)
                .contentType(MediaType.APPLICATION_JSON).content("{\"confirmed\":true}"))
                .andExpect(Contract.matches());
    }

    @Test void CR017_in_person_requires_a_ward_at_confirmation_and_rejects_unknown_or_province_codes() throws Exception {
        Actor parent = newActor(Actor.Role.PARENT);
        for (String mode : List.of("IN_PERSON","BOTH")) {
            String created = create(parent,student(parent),draft(",\"teachingMode\":\""+mode+"\""));
            UUID need = UUID.fromString(JsonPath.read(created,"$.id"));
            confirm(parent,need,UUID.randomUUID().toString(),"\"1\"")
                    .andExpect(status().isUnprocessableContent()).andExpect(jsonPath("$.fields[0].path").value("wardCode"));
            assertThat(jdbc.sql("select status from learning_needs where id=?").param(need).query(String.class).single())
                    .isEqualTo("DRAFT");
        }
        for (String ward : List.of("01","99999")) {
            mvc.perform(post("/api/v1/students/"+student(parent)+"/needs").with(sessions().as(parent))
                            .header("Idempotency-Key",UUID.randomUUID()).contentType(MediaType.APPLICATION_JSON)
                            .content(draft(",\"teachingMode\":\"IN_PERSON\",\"wardCode\":\""+ward+"\"")))
                    .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        }
        assertThat(jdbc.sql("select count(*) from embedding_tasks t join need_versions v on v.id=t.subject_id join learning_needs n on n.id=v.need_id where v.confirmed_at is null").query(Integer.class).single()).isZero();
    }

    @Test void CR017_new_fields_roundtrip_update_confirmation_and_embedding_are_versioned_and_private() throws Exception {
        Actor parent = newActor(Actor.Role.PARENT), other = newActor(Actor.Role.PARENT);
        UUID student = student(parent);
        String created = create(parent,student,draft("""
                ,"teachingMode":"BOTH","wardCode":"00001","learningGoals":["FOUNDATION","CONSOLIDATE"],
                "curriculum":"CANH_DIEU","teachingStyles":["PATIENT_EXPLAINING"],
                "tutorGenderRequired":"FEMALE","criminalRecordRequired":true
                """));
        UUID need = UUID.fromString(JsonPath.read(created,"$.id"));
        UUID version = UUID.fromString(JsonPath.read(created,"$.versionId"));
        assertThat(JsonPath.<String>read(created,"$.draft.teachingMode")).isEqualTo("BOTH");
        assertThat(JsonPath.<List<String>>read(created,"$.draft.learningGoals")).containsExactly("FOUNDATION","CONSOLIDATE");
        assertThat(JsonPath.<String>read(created,"$.draft.curriculum")).isEqualTo("CANH_DIEU");
        assertThat(JsonPath.<List<String>>read(created,"$.draft.teachingStyles")).containsExactly("PATIENT_EXPLAINING");
        assertThat(JsonPath.<String>read(created,"$.draft.tutorGenderRequired")).isEqualTo("FEMALE");
        assertThat(JsonPath.<Boolean>read(created,"$.draft.criminalRecordRequired")).isTrue();
        new OfferHttpFixture(mvc,jdbc,tx,a->sessions().as(a),this::newActor)
                .calendar("STUDENT",student,LocalDate.now(ZoneId.of("Asia/Ho_Chi_Minh")).plusDays(1));
        String key=UUID.randomUUID().toString();
        confirm(other,need,key,"\"1\"").andExpect(status().isNotFound());
        confirm(parent,need,key,"\"99\"").andExpect(status().isPreconditionFailed());
        confirm(parent,need,key,"\"1\"").andExpect(status().isOk())
                .andExpect(jsonPath("$.draft.wardCode").value("00001"));
        confirm(parent,need,key,"\"1\"").andExpect(status().isOk());
        assertThat(jdbc.sql("select count(*) from embedding_tasks where subject_id=?").param(version).query(Integer.class).single()).isEqualTo(1);
        mvc.perform(get("/api/v1/needs/"+need).with(sessions().as(other)))
                .andExpect(status().isNotFound()).andExpect(Contract.matches());
        mvc.perform(patch("/api/v1/needs/"+need).with(sessions().as(parent))
                        .header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"2\"")
                        .contentType(MediaType.APPLICATION_JSON).content(draft("")))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.draft.teachingMode").value("ONLINE"))
                .andExpect(jsonPath("$.draft.learningGoals").isEmpty())
                .andExpect(jsonPath("$.draft.criminalRecordRequired").value(false));
        assertThat(jdbc.sql("select teaching_mode from need_versions where id=?").param(version).query(String.class).single())
                .isEqualTo("BOTH");
    }

    @Test void CR017_legacy_need_reads_online_and_new_criteria_validate() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT);
        var fx=new OfferHttpFixture(mvc,jdbc,tx,a->sessions().as(a),this::newActor);
        var need=fx.need(parent,OfferHttpFixture.farCycle());
        mvc.perform(get("/api/v1/needs/"+need.id()).with(sessions().as(parent)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.draft.teachingMode").value("ONLINE"));
        for (String extra:List.of(",\"learningGoals\":[\"UNKNOWN\"]",
                ",\"learningGoals\":[\"FOUNDATION\",\"FOUNDATION\"]",",\"teachingStyles\":[\"UNKNOWN\"]",
                ",\"tutorGenderRequired\":\"UNKNOWN\"",",\"curriculum\":\"UNKNOWN\"",
                ",\"criminalRecordRequired\":null")) {
            mvc.perform(post("/api/v1/students/"+student(parent)+"/needs").with(sessions().as(parent))
                            .header("Idempotency-Key",UUID.randomUUID()).contentType(MediaType.APPLICATION_JSON).content(draft(extra)))
                    .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        }
    }

    private ResultActions confirmCalendar(Actor actor,String key) throws Exception {
        return mvc.perform(post("/api/v1/me/tutor-calendar/confirmation").with(sessions().as(actor))
                .header("Idempotency-Key",key)).andExpect(Contract.matches());
    }

    @Test void CR017_calendar_confirmation_replays_original_time_after_new_confirmation_and_replacement() throws Exception {
        Actor tutor=newActor(Actor.Role.TUTOR);
        var fx=new OfferHttpFixture(mvc,jdbc,tx,a->sessions().as(a),this::newActor);
        UUID calendar=fx.calendar("TUTOR",tutor.accountId(),OfferHttpFixture.farCycle());
        Instant first=Instant.parse("2026-12-16T03:00:00Z");
        clock.set(first);
        String key=UUID.randomUUID().toString();
        confirmCalendar(tutor,key).andExpect(status().isOk()).andExpect(jsonPath("$.confirmedAt").value(first.toString()));
        clock.set(first.plusSeconds(3600));
        confirmCalendar(tutor,UUID.randomUUID().toString()).andExpect(status().isOk());
        assertThat(jdbc.sql("select confirmed_at from calendars where id=?").param(calendar).query(OffsetDateTime.class).single().toInstant())
                .isEqualTo(first.plusSeconds(3600));
        mvc.perform(put("/api/v1/me/tutor-calendar").with(sessions().as(tutor))
                        .header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"1\"")
                        .contentType(MediaType.APPLICATION_JSON).content("{\"timezone\":\"Asia/Ho_Chi_Minh\",\"windows\":[]}"))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.confirmedAt").value(first.plusSeconds(3600).toString()));
        mvc.perform(get("/api/v1/me/tutor-calendar").with(sessions().as(tutor)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.confirmedAt").value(first.plusSeconds(3600).toString()));
        confirmCalendar(tutor,key).andExpect(status().isOk()).andExpect(jsonPath("$.confirmedAt").value(first.toString()));
        assertThat(jdbc.sql("select confirmed_at from calendars where owner_id=? and effective")
                .param(tutor.accountId()).query(OffsetDateTime.class).single().toInstant()).isEqualTo(first.plusSeconds(3600));
        jdbc.sql("update accounts set status='LOCKED' where id=?").param(tutor.accountId()).update();
        confirmCalendar(tutor,key).andExpect(status().isForbidden());
    }

    @Test void CR017_calendar_confirmation_checks_auth_role_key_and_missing_calendar() throws Exception {
        confirmCalendar(newActor(Actor.Role.TUTOR),UUID.randomUUID().toString()).andExpect(status().isNotFound());
        confirmCalendar(newActor(Actor.Role.PARENT),UUID.randomUUID().toString()).andExpect(status().isForbidden());
        mvc.perform(post("/api/v1/me/tutor-calendar/confirmation")).andExpect(status().isUnauthorized()).andExpect(Contract.matches());
        mvc.perform(post("/api/v1/me/tutor-calendar/confirmation").with(sessions().as(newActor(Actor.Role.TUTOR))))
                .andExpect(status().isBadRequest()).andExpect(Contract.matches());
    }

    @Test void CR017_confirmation_and_replacement_wait_on_the_same_database_resource_lock() throws Exception {
        Actor tutor=newActor(Actor.Role.TUTOR);
        new OfferHttpFixture(mvc,jdbc,tx,a->sessions().as(a),this::newActor)
                .calendar("TUTOR",tutor.accountId(),OfferHttpFixture.farCycle());
        String key=UUID.randomUUID().toString();
        try (var gate=java.sql.DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),
                "tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            gate.setAutoCommit(false);
            int gatePid;
            try (var statement=gate.createStatement(); var result=statement.executeQuery("select pg_backend_pid()")) {
                result.next(); gatePid=result.getInt(1);
            }
            try (var hold=gate.prepareStatement("select pg_advisory_xact_lock(hashtextextended(?,0))")) {
                hold.setString(1,"TUTOR:"+tutor.accountId()); hold.execute();
            }
            var confirmed=Concurrently.supply(() -> {
                try { return confirmCalendar(tutor,key).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(); }
                catch (Exception e) { throw new IllegalStateException(e); }
            });
            var replaced=Concurrently.supply(() -> {
                try {
                    return mvc.perform(put("/api/v1/me/tutor-calendar").with(sessions().as(tutor))
                                    .header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"1\"")
                                    .contentType(MediaType.APPLICATION_JSON)
                                    .content("{\"timezone\":\"Asia/Ho_Chi_Minh\",\"windows\":[]}"))
                            .andExpect(status().isOk()).andExpect(Contract.matches()).andReturn().getResponse().getStatus();
                } catch (Exception e) { throw new IllegalStateException(e); }
            });
            await().atMost(Duration.ofSeconds(4)).pollInterval(Duration.ofMillis(20)).until(() ->
                    jdbc.sql("select count(*) from pg_stat_activity where wait_event='advisory' and ?=any(pg_blocking_pids(pid))")
                            .param(gatePid).query(Integer.class).single()>=2);
            assertThat(confirmed.isDone()).isFalse();
            assertThat(replaced.isDone()).isFalse();
            gate.commit();
            String original=confirmed.get(10,TimeUnit.SECONDS);
            assertThat(replaced.get(10,TimeUnit.SECONDS)).isEqualTo(200);
            assertThat(confirmCalendar(tutor,key).andReturn().getResponse().getContentAsString()).isEqualTo(original);
            assertThat(jdbc.sql("select count(*) from calendars where owner_id=?").param(tutor.accountId()).query(Integer.class).single())
                    .isEqualTo(2);
            assertThat(jdbc.sql("""
                    select count(*) from tutor_calendar_confirmations t join calendars c on c.id=t.calendar_id where c.owner_id=?
                    """).param(tutor.accountId()).query(Integer.class).single()).isEqualTo(1);
        }
    }

    private OfferHttpFixture.Scenario matchingScenario(OfferHttpFixture fx) throws Exception {
        Actor parent=newActor(Actor.Role.PARENT);
        LocalDate start=OfferHttpFixture.farCycle();
        var need=fx.need(parent,start);
        var tutor=fx.tutor("Synthetic tutor",start);
        jdbc.sql("update calendars set confirmed_at=now() where id=?").param(tutor.calendarId()).update();
        return new OfferHttpFixture.Scenario(parent,need,fx.run(parent,need,tutor));
    }

    @Test void CR017_offer_defaults_to_online_for_both_and_rejects_incompatible_need_mode() throws Exception {
        var fx=new OfferHttpFixture(mvc,jdbc,tx,a->sessions().as(a),this::newActor);
        var s=matchingScenario(fx);
        String input=OfferHttpFixture.input(s.need(),s.candidate());
        fx.send(s.parent(),s.need().id(),UUID.randomUUID().toString(),"\"2\"",
                        input.replace("\"acceptUnchangedTerms\":true","\"acceptUnchangedTerms\":true,\"teachingMode\":\"IN_PERSON\""))
                .andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select count(*) from class_offers where need_id=?").param(s.need().id()).query(Integer.class).single()).isZero();
        jdbc.sql("update need_versions set teaching_mode='BOTH',ward_code='00001' where id=?").param(s.need().versionId()).update();
        fx.send(s).andExpect(status().isCreated()).andExpect(jsonPath("$.location.teachingMode").value("ONLINE"))
                .andExpect(jsonPath("$.location.wardCode").doesNotExist()).andExpect(jsonPath("$.travelBufferMinutes").doesNotExist());
    }

    @Test void CR017_offer_location_visible_to_parties_and_copied_to_class_including_replay() throws Exception {
        var fx=new OfferHttpFixture(mvc,jdbc,tx,a->sessions().as(a),this::newActor);
        var scenario=matchingScenario(fx);
        // Synthetic existing need, before sending the first offer. No historical offer terms are changed.
        jdbc.sql("update need_versions set teaching_mode='BOTH',ward_code='00001' where id=?")
                .param(scenario.need().versionId()).update();
        jdbc.sql("update tutor_profiles set teaching_mode='BOTH',base_ward_code='00001',teaching_area_kind='RADIUS',radius_km=10,travel_buffer_minutes=45 where id=?")
                .param(scenario.candidate().tutor().profileId()).update();
        String input=OfferHttpFixture.input(scenario.need(),scenario.candidate()).replace(
                "\"acceptUnchangedTerms\":true","\"acceptUnchangedTerms\":true,\"teachingMode\":\"IN_PERSON\"");
        String sendKey=UUID.randomUUID().toString();
        var sent=fx.send(scenario.parent(),scenario.need().id(),sendKey,"\"2\"",input)
                .andExpect(status().isCreated()).andExpect(jsonPath("$.location.wardName").value("Phường tổng hợp 00001 (chỉ dùng cho test)"))
                .andExpect(jsonPath("$.location.teachingMode").value("IN_PERSON"))
                .andExpect(jsonPath("$.travelBufferMinutes").value(45));
        UUID offer=OfferHttpFixture.id(sent);
        // M6: the pending offer is a snapshot, even if the profile buffer changes before acceptance.
        jdbc.sql("update tutor_profiles set travel_buffer_minutes=120 where id=?")
                .param(scenario.candidate().tutor().profileId()).update();
        for (Actor party:List.of(scenario.parent(),scenario.candidate().tutor().actor())) {
            fx.read(party,offer).andExpect(status().isOk()).andExpect(jsonPath("$.location.wardCode").value("00001"))
                    .andExpect(jsonPath("$.travelBufferMinutes").value(45));
            fx.list(party,"").andExpect(status().isOk()).andExpect(jsonPath("$.items[0].location.wardCode").value("00001"));
        }
        fx.read(newActor(Actor.Role.PARENT),offer).andExpect(status().isNotFound());
        fx.read(newActor(Actor.Role.TUTOR),offer).andExpect(status().isNotFound());
        String key=UUID.randomUUID().toString();
        var accepted=mvc.perform(post("/api/v1/offers/"+offer+"/accept").with(sessions().as(scenario.candidate().tutor().actor()))
                        .header("Idempotency-Key",key).header("If-Match","\"1\"").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"acceptUnchangedTerms\":true}"))
                .andExpect(status().isCreated()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.location.wardName").value("Phường tổng hợp 00001 (chỉ dùng cho test)"));
        String classId=JsonPath.read(accepted.andReturn().getResponse().getContentAsString(),"$.id");
        assertThat(jdbc.sql("select travel_buffer_minutes from classes where id=?").param(UUID.fromString(classId))
                .query(Integer.class).single()).isEqualTo(45);
        mvc.perform(get("/api/v1/classes/"+classId).with(sessions().as(scenario.parent())))
                .andExpect(status().isOk()).andExpect(Contract.matches()).andExpect(jsonPath("$.location.teachingMode").value("IN_PERSON"));
        fx.send(scenario.parent(),scenario.need().id(),sendKey,"\"2\"",input).andExpect(status().isCreated())
                .andExpect(jsonPath("$.location.wardName").value("Phường tổng hợp 00001 (chỉ dùng cho test)"));
        fx.send(scenario.parent(),scenario.need().id(),sendKey,"\"2\"",input.replace("IN_PERSON","ONLINE"))
                .andExpect(status().isConflict());
    }
    @Test void M13_catalog_codes_returns_wards_and_provinces_with_scoped_pagination() throws Exception {
        var actor=newActor(Actor.Role.PARENT);
        var result=mvc.perform(get("/api/v1/admin-divisions?codes=00001,79&limit=1").with(sessions().as(actor)))
                .andExpect(status().isOk()).andExpect(Contract.matches()).andExpect(jsonPath("$.items[0].code").value("00001"))
                .andReturn().getResponse().getContentAsString();
        String cursor=JsonPath.read(result,"$.nextCursor");
        mvc.perform(get("/api/v1/admin-divisions?codes=79,00001&limit=1").param("cursor",cursor).with(sessions().as(actor)))
                .andExpect(status().isOk()).andExpect(Contract.matches()).andExpect(jsonPath("$.items[0].code").value("79"));
        mvc.perform(get("/api/v1/admin-divisions?codes=01,79").param("cursor",cursor).with(sessions().as(actor)))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        mvc.perform(get("/api/v1/admin-divisions?provinceCode=01&codes=00001").with(sessions().as(actor)))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        mvc.perform(get("/api/v1/admin-divisions?codes=01,01").with(sessions().as(actor)))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
        mvc.perform(get("/api/v1/admin-divisions?codes=00001,99999").with(sessions().as(actor)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].code").value("00001"));
        mvc.perform(get("/api/v1/admin-divisions?codes=bad").with(sessions().as(actor)))
                .andExpect(status().isUnprocessableContent()).andExpect(Contract.matches());
    }
    @Test void M13_offer_both_is_rejected_without_writes() throws Exception {
        var fx=new OfferHttpFixture(mvc,jdbc,tx,a->sessions().as(a),this::newActor);
        var s=fx.scenario();
        jdbc.sql("update need_versions set teaching_mode='BOTH',ward_code='00001' where id=?").param(s.need().versionId()).update();
        String input=OfferHttpFixture.input(s.need(),s.candidate()).replace("\"acceptUnchangedTerms\":true","\"acceptUnchangedTerms\":true,\"teachingMode\":\"BOTH\"");
        fx.send(s.parent(),s.need().id(),UUID.randomUUID().toString(),"\"2\"",input).andExpect(status().isUnprocessableContent());
        assertThat(jdbc.sql("select count(*) from class_offers where need_id=?").param(s.need().id()).query(Integer.class).single()).isZero();
    }
}
