package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.platform.api.Actor;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class TravelBufferHttpTest extends ClassCommandHttpSupport {
    private UUID inPersonOffer(OfferFixture f, OfferFixture.Tutor tutor, int hour, int minute, Integer buffer) {
        return inPersonOffer(f,tutor,hour,minute,buffer,"00001");
    }

    private UUID inPersonOffer(OfferFixture f, OfferFixture.Tutor tutor, int hour, int minute, Integer buffer, String ward) {
        var need = f.need(f.student());
        return tx.execute(st -> {
            UUID run = UUID.randomUUID(), offer = UUID.randomUUID();
            jdbc.sql("""
                    insert into matching_runs(id,need_version_id,mode,algorithm_version,config_version,status,expires_at)
                    values (?,?,'B','test','test','COMPLETED',now()+interval '1 day')
                    """).params(run, need.versionId()).update();
            jdbc.sql("""
                    insert into class_offers(id,need_id,need_version_id,tutor_id,profile_id,tutor_calendar_id,
                        student_calendar_id,run_id,state,goal_snapshot,duration_minutes,frequency,cycle_start_date,
                        rate_vnd_60,price_vnd_session,sent_at,expires_at,teaching_mode,ward_code,travel_buffer_minutes)
                    select ?,?,?,?,?,tc.id,sc.id,?,'PENDING',repeat('Synthetic goal ',5),90,1,?,100000,150000,
                        now(),now()+interval '48 hours','IN_PERSON',?,?
                    from calendars tc, calendars sc where tc.owner_kind='TUTOR' and tc.owner_id=? and tc.effective
                        and sc.owner_kind='STUDENT' and sc.owner_id=? and sc.effective
                    """).params(offer, need.id(), need.versionId(), tutor.id(), tutor.profileId(), run,
                            f.cycleStart(), ward, buffer, tutor.id(), need.student().id()).update();
            for (int i = 0; i < 4; i++) {
                OffsetDateTime at = f.sessionStart(hour, minute).plusWeeks(i);
                jdbc.sql("insert into offer_sessions(offer_id,ordinal,during) values (?,?,tstzrange(?,?,'[)'))")
                        .params(offer, i + 1, at, at.plusMinutes(90)).update();
            }
            return offer;
        });
    }

    private Actor actor(OfferFixture.Tutor tutor) {
        return new Actor(tutor.id(), Actor.Role.TUTOR, UUID.randomUUID());
    }

    private org.springframework.test.web.servlet.ResultActions acceptHttp(Actor tutor, UUID offer, String key) throws Exception {
        return command(tutor, "/api/v1/offers/" + offer + "/accept", key, "\"1\"", "{\"acceptUnchangedTerms\":true}");
    }

    private Made madeInPerson(OfferFixture f, OfferFixture.Tutor tutor) {
        UUID offer = inPersonOffer(f, tutor, 18, 0, 30);
        UUID classId = accept.accept(tutor.id(), offer, 1, UUID.randomUUID().toString()).id();
        UUID sessionId = jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal limit 1")
                .param(classId).query(UUID.class).single();
        UUID parent = jdbc.sql("select parent_id from students where id=(select student_id from classes where id=?)")
                .param(classId).query(UUID.class).single();
        return new Made(classId, sessionId, new Actor(parent, Actor.Role.PARENT, UUID.randomUUID()), actor(tutor),
                f.sessionStart(18,0).toInstant());
    }

    @Test void INV39_TX05_online_neighbour_rejected_atomically_then_same_ward_accepted_with_replay() throws Exception {
        var f = new OfferFixture(jdbc, tx);
        var tutor = f.tutor();
        Made m = madeInPerson(f, tutor);
        var need = f.need(f.student());
        UUID online = f.offer(need, tutor, f.sessionStart(19, 59));
        String key = UUID.randomUUID().toString();
        acceptHttp(actor(tutor), online, key).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
        assertThat(count("select count(*) from classes where accepted_offer_id=?", online)).isZero();
        assertThat(count("select count(*) from class_offers where id=? and state='PENDING' and revision=1", online)).isEqualTo(1);
        assertThat(count("select count(*) from command_receipts where actor_id=? and idempotency_key=?",tutor.id(),key)).isZero();
        UUID sameWard = inPersonOffer(f, tutor, 19, 30, 30);
        String acceptedKey = UUID.randomUUID().toString();
        acceptHttp(actor(tutor), sameWard, acceptedKey).andExpect(status().isCreated());
        acceptHttp(actor(tutor), sameWard, acceptedKey).andExpect(status().isCreated());
        assertThat(count("select count(*) from classes where accepted_offer_id=?", sameWard)).isEqualTo(1);
        assertThat(count("select count(*) from resource_bookings where session_id=? and active",m.sessionId())).isEqualTo(2);
    }

    @Test void INV39_TX05_exact_buffer_boundary_is_allowed() throws Exception {
        var f = new OfferFixture(jdbc, tx);
        var tutor = f.tutor();
        madeInPerson(f,tutor);
        UUID online=f.offer(f.need(f.student()),tutor,f.sessionStart(20,0));
        acceptHttp(actor(tutor),online,UUID.randomUUID().toString()).andExpect(status().isCreated());
    }

    @Test void INV39_TX05_conflict_only_at_last_session_leaves_no_partial_class_bookings_or_receipt() throws Exception {
        var f=new OfferFixture(jdbc,tx);
        var tutor=f.tutor();
        UUID online=f.offer(f.need(f.student()),tutor,java.util.List.of(f.sessionStart(22,0),
                f.sessionStart(22,0).plusWeeks(1),f.sessionStart(22,0).plusWeeks(2),f.sessionStart(19,59).plusWeeks(3)));
        accept.accept(tutor.id(),online,1,UUID.randomUUID().toString());
        UUID person=inPersonOffer(f,tutor,18,0,30);
        String key=UUID.randomUUID().toString();
        acceptHttp(actor(tutor),person,key).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
        assertThat(count("select count(*) from classes where accepted_offer_id=?",person)).isZero();
        assertThat(count("select count(*) from command_receipts where actor_id=? and idempotency_key=?",tutor.id(),key)).isZero();
        assertThat(count("select count(*) from outbox_events where aggregate_id=?",person)).isZero();
        assertThat(count("select count(*) from resource_bookings where resource_kind='TUTOR' and resource_id=? and active",tutor.id())).isEqualTo(4);
    }

    @Test void INV39_TX05_concurrent_adjacent_online_and_in_person_accepts_share_database_resource_lock() throws Exception {
        var f=new OfferFixture(jdbc,tx);
        var tutor=f.tutor();
        UUID person=inPersonOffer(f,tutor,18,0,30);
        UUID online=f.offer(f.need(f.student()),tutor,f.sessionStart(19,30));
        try (var gate=java.sql.DriverManager.getConnection(com.tutorbridge.PostgresTestSupport.jdbcUrl(),
                "tutorbridge_app",com.tutorbridge.PostgresTestSupport.APP_PASSWORD)) {
            gate.setAutoCommit(false);
            int pid;
            try (var stmt=gate.createStatement(); var rs=stmt.executeQuery("select pg_backend_pid()")) {
                rs.next(); pid=rs.getInt(1);
            }
            try (var hold=gate.prepareStatement("select pg_advisory_xact_lock(hashtextextended(?,0))")) {
                hold.setString(1,"TUTOR:"+tutor.id()); hold.execute();
            }
            var a=com.tutorbridge.Concurrently.supply(() -> concurrentAccept(actor(tutor),person));
            var b=com.tutorbridge.Concurrently.supply(() -> concurrentAccept(actor(tutor),online));
            org.awaitility.Awaitility.await().atMost(java.time.Duration.ofSeconds(4)).pollInterval(java.time.Duration.ofMillis(20))
                    .until(() -> jdbc.sql("select count(*) from pg_stat_activity where wait_event='advisory' and ?=any(pg_blocking_pids(pid))")
                            .param(pid).query(Integer.class).single()>=2);
            assertThat(a.isDone()).isFalse(); assertThat(b.isDone()).isFalse();
            gate.commit();
            assertThat(java.util.List.of(a.get(10,java.util.concurrent.TimeUnit.SECONDS),b.get(10,java.util.concurrent.TimeUnit.SECONDS)))
                    .containsExactlyInAnyOrder(201,409);
        }
        assertThat(count("select count(*) from classes where tutor_id=?",tutor.id())).isEqualTo(1);
        assertThat(count("select count(*) from resource_bookings where resource_kind='TUTOR' and resource_id=? and active",tutor.id())).isEqualTo(4);
    }

    private int concurrentAccept(Actor tutor, UUID offer) {
        try {
            var response=acceptHttp(tutor,offer,UUID.randomUUID().toString());
            int status=response.andReturn().getResponse().getStatus();
            if (status==409) response.andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
            return status;
        } catch (Exception e) { throw new IllegalStateException(e); }
    }

    @Test void INV39_TX05_different_ward_requires_travel_and_legacy_offer_reads_current_profile_buffer() throws Exception {
        var f = new OfferFixture(jdbc,tx);
        var tutor=f.tutor();
        jdbc.sql("insert into admin_divisions(code,name,level,province_code,catalog_version) values ('00002','Synthetic ward','WARD','01','demo-1') on conflict do nothing").update();
        madeInPerson(f,tutor);
        UUID offer=inPersonOffer(f,tutor,19,59,30,"00002");
        acceptHttp(actor(tutor),offer,UUID.randomUUID().toString()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
        jdbc.sql("update accounts set display_name='Synthetic tutor' where id=?").param(tutor.id()).update();
        jdbc.sql("update tutor_profiles set travel_buffer_minutes=60 where id=?").param(tutor.profileId()).update();
        UUID legacy=inPersonOffer(f,tutor,20,0,null,"00002");
        acceptHttp(actor(tutor),legacy,UUID.randomUUID().toString()).andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
    }

    @Test void INV39_matching_a_and_sessions_use_buffered_free_time_with_same_ward_exception() throws Exception {
        var f=new OfferFixture(jdbc,tx);
        var tutor=f.tutor();
        madeInPerson(f,tutor);
        jdbc.sql("update accounts set display_name='Synthetic tutor' where id=?").param(tutor.id()).update();
        jdbc.sql("update calendars set confirmed_at=now() where owner_kind='TUTOR' and owner_id=?").param(tutor.id()).update();
        jdbc.sql("update tutor_profiles set teaching_mode='BOTH',base_ward_code='00001',teaching_area_kind='LIST',teaching_division_codes=ARRAY['00001'] where id=?")
                .param(tutor.profileId()).update();
        var student=f.student();
        var need=f.need(student);
        for (int i=0;i<4;i++) {
            var at=f.sessionStart(19,30).plusWeeks(i);
            jdbc.sql("""
                    insert into availability_windows(id,calendar_id,during,kind)
                    select ?,id,tstzrange(?,?,'[)'),'PREFERRED' from calendars where owner_kind='STUDENT' and owner_id=? and effective
                    """).params(UUID.randomUUID(),at,at.plusMinutes(90),student.id()).update();
        }
        Actor parent=new Actor(student.parentId(),Actor.Role.PARENT,UUID.randomUUID());
        String online=matching(parent,need);
        String filter="$.candidates[?(@.tutor.tutorId == '"+tutor.id()+"')]";
        java.util.List<Double> onlineA=JsonPath.read(online,filter+".scores.a");
        assertThat(onlineA).containsExactly(0.0);
        java.util.List<String> onlineSessions=JsonPath.read(online,filter+".commonSchedule[*].start");
        assertThat(onlineSessions).doesNotContain(f.sessionStart(19,30).toInstant().toString());
        jdbc.sql("update need_versions set teaching_mode='IN_PERSON',ward_code='00001' where id=?").param(need.versionId()).update();
        String same=matching(parent,need);
        java.util.List<Double> sameA=JsonPath.read(same,filter+".scores.a");
        assertThat(sameA).containsExactly(1.0);
        java.util.List<String> sameSessions=JsonPath.read(same,filter+".commonSchedule[*].start");
        assertThat(sameSessions).contains(f.sessionStart(19,30).toInstant().toString());
        assertThat(JsonPath.<String>read(same,"$.algorithmVersion")).isEqualTo(JsonPath.<String>read(online,"$.algorithmVersion"));
    }

    private String matching(Actor parent, OfferFixture.Need need) throws Exception {
        return command(parent,"/api/v1/needs/"+need.id()+"/matching-runs",UUID.randomUUID().toString(),"\"1\"",
                "{\"mode\":\"B\",\"needVersionId\":\""+need.versionId()+"\",\"fallbackExplicitlyChosen\":true}")
                .andExpect(status().isAccepted()).andReturn().getResponse().getContentAsString();
    }

    @Test void INV39_TX18_reschedule_rejects_online_gap_and_preserves_session_booking_request_receipt_and_outbox() throws Exception {
        exerciseChange(false, false);
    }

    @Test void INV39_TX18_reschedule_same_ward_touching_is_allowed() throws Exception {
        exerciseChange(false, true);
    }

    @Test void INV39_TX18_makeup_rejects_online_gap_without_partial_session() throws Exception {
        exerciseChange(true, false);
    }

    @Test void INV39_TX18_makeup_same_ward_touching_is_allowed() throws Exception {
        exerciseChange(true, true);
    }

    private void exerciseChange(boolean makeup, boolean sameWard) throws Exception {
        var f = new OfferFixture(jdbc, tx);
        var tutor = f.tutor();
        Made m=madeInPerson(f,tutor);
        UUID neighbour = sameWard ? inPersonOffer(f,tutor,21,0,30)
                : f.offer(f.need(f.student()),tutor,f.sessionStart(21,0));
        accept.accept(tutor.id(),neighbour,1,UUID.randomUUID().toString());
        if (makeup) {
            command(m.parent(),"/api/v1/sessions/"+m.sessionId()+"/cancel",UUID.randomUUID().toString(),"\"1\"",
                    "{\"reason\":\"Synthetic cancellation\"}").andExpect(status().isOk());
        }
        Instant proposed = f.sessionStart(19,30).toInstant();
        String body = input(m,makeup?"MAKEUP":"RESCHEDULE",proposed);
        if (makeup) body = body.replace("\"originalSessionRevision\":1", "\"originalSessionRevision\":2");
        UUID request=UUID.fromString(JsonPath.read(command(m.parent(),"/api/v1/classes/"+m.classId()+"/schedule-change-requests",
                UUID.randomUUID().toString(),makeup?"\"2\"":"\"1\"",body).andExpect(status().isCreated())
                .andReturn().getResponse().getContentAsString(),"$.id"));
        int events=count("select count(*) from outbox_events where aggregate_id=?",request);
        String key=UUID.randomUUID().toString();
        var response=respond(m.tutor(),request,"accept",key,"\"1\"");
        if (sameWard) {
            response.andExpect(status().isOk()).andExpect(jsonPath("$.state").value("APPLIED"));
            respond(m.tutor(),request,"accept",key,"\"1\"").andExpect(status().isOk());
            assertThat(count("select count(*) from lesson_sessions where class_id=?",m.classId())).isEqualTo(makeup?5:4);
        } else {
            response.andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
            assertThat(count("select count(*) from lesson_sessions where class_id=?",m.classId())).isEqualTo(4);
            assertThat(count("select count(*) from lesson_sessions where id=? and lower(during)=?",m.sessionId(),java.sql.Timestamp.from(m.start()))).isEqualTo(1);
            assertThat(count("select count(*) from resource_bookings where session_id=? and active",m.sessionId())).isEqualTo(makeup?0:2);
            assertThat(count("select count(*) from schedule_change_requests where id=? and state='PENDING' and revision=1",request)).isEqualTo(1);
            assertThat(count("select count(*) from session_schedule_history where request_id=?",request)).isZero();
            assertThat(count("select count(*) from outbox_events where aggregate_id=?",request)).isEqualTo(events);
            assertThat(count("select count(*) from command_receipts where actor_id=? and idempotency_key=?",tutor.id(),key)).isZero();
        }
    }

    @Test void INV39_changed_profile_buffer_does_not_change_confirmed_class_during_reschedule() throws Exception {
        var f = new OfferFixture(jdbc,tx);
        var tutor=f.tutor();
        jdbc.sql("update accounts set display_name='Synthetic tutor' where id=?").param(tutor.id()).update();
        Made m=madeInPerson(f,tutor);
        UUID online=f.offer(f.need(f.student()),tutor,f.sessionStart(21,30));
        accept.accept(tutor.id(),online,1,UUID.randomUUID().toString());
        jdbc.sql("update tutor_profiles set travel_buffer_minutes=120 where id=?").param(tutor.profileId()).update();
        UUID request=proposed(m,m.parent(),f.sessionStart(19,30).toInstant());
        respond(m.tutor(),request,"accept",UUID.randomUUID().toString(),"\"1\"").andExpect(status().isOk());
        assertThat(jdbc.sql("select travel_buffer_minutes from classes where id=?").param(m.classId()).query(Integer.class).single()).isEqualTo(30);
    }

    @Test void INV39_legacy_class_null_snapshot_uses_current_profile_buffer() throws Exception {
        var f=new OfferFixture(jdbc,tx);
        var tutor=f.tutor();
        jdbc.sql("update accounts set display_name='Synthetic tutor' where id=?").param(tutor.id()).update();
        jdbc.sql("update tutor_profiles set travel_buffer_minutes=120 where id=?").param(tutor.profileId()).update();
        UUID offer=inPersonOffer(f,tutor,18,0,null), classId=UUID.randomUUID();
        // A historical class with an unknown buffer, as V68 leaves it; do not fabricate its snapshot.
        tx.executeWithoutResult(st -> {
            jdbc.sql("""
                    insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,
                        duration_minutes,price_vnd_session,teaching_mode,ward_code)
                    select ?,o.need_id,o.id,n.student_id,o.tutor_id,'WAITING',90,150000,'IN_PERSON','00001'
                    from class_offers o join learning_needs n on n.id=o.need_id where o.id=?
                    """).params(classId,offer).update();
            jdbc.sql("""
                    insert into lesson_sessions(id,class_id,ordinal,during,state)
                    select gen_random_uuid(),?,ordinal,during,'SCHEDULED' from offer_sessions where offer_id=?
                    """).params(classId,offer).update();
        });
        UUID session=jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal limit 1")
                .param(classId).query(UUID.class).single();
        UUID parent=jdbc.sql("select s.parent_id from classes c join students s on s.id=c.student_id where c.id=?")
                .param(classId).query(UUID.class).single();
        Made legacy=new Made(classId,session,new Actor(parent,Actor.Role.PARENT,UUID.randomUUID()),actor(tutor),f.sessionStart(18,0).toInstant());
        // Exact two-hour gap for this neighbour; moving the legacy class by two hours would remove it.
        UUID online=f.offer(f.need(f.student()),tutor,f.sessionStart(21,30));
        accept.accept(tutor.id(),online,1,UUID.randomUUID().toString());
        UUID request=proposed(legacy,legacy.parent(),f.sessionStart(19,30).toInstant());
        respond(legacy.tutor(),request,"accept",UUID.randomUUID().toString(),"\"1\"")
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("SCHEDULE_CONFLICT"));
        assertThat(count("select count(*) from classes where id=? and travel_buffer_minutes is null",classId)).isEqualTo(1);
    }
}
