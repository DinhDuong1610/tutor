package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import com.tutorbridge.HttpTest;
import com.tutorbridge.Contract;
import com.tutorbridge.classes.internal.ClassesDemoSeed;
import com.tutorbridge.identity.internal.IdentityDemoSeed;
import com.tutorbridge.identity.internal.AccountSecrets;
import com.tutorbridge.identity.internal.PasswordHasher;
import com.tutorbridge.learning.internal.LearningDemoSeed;
import com.tutorbridge.platform.api.Actor;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

// The test JVM shares PostgreSQL: overdue demo logs must not leak into reminder tests.
@Transactional
class DemoSeedTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired tools.jackson.databind.ObjectMapper json;
    @Autowired Clock clock;
    @Autowired com.tutorbridge.identity.internal.VerificationDecisions decisions;
    @Autowired com.tutorbridge.classes.internal.CalendarService calendars;
    @Autowired com.tutorbridge.classes.internal.EmbeddingService embeddings;
    @Autowired com.tutorbridge.classes.internal.AdminDivisions divisions;
    @Autowired com.tutorbridge.classes.api.ClassAccess classAccess;
    @Autowired AccountSecrets secrets;
    @Autowired PasswordHasher hasher;
    @Autowired com.tutorbridge.platform.api.OutboxQueue outboxQueue;
    @Autowired com.tutorbridge.learning.internal.LessonLogNotifications logNotifications;
    @Autowired com.tutorbridge.materials.planning.internal.PlanVersions plans;
    @Autowired com.tutorbridge.materials.planning.internal.PlanPublications publications;
    @Autowired com.tutorbridge.platform.internal.NotificationService notificationService;
    @Autowired @org.springframework.beans.factory.annotation.Qualifier("planningPublishedNotification")
    com.tutorbridge.platform.api.OutboxHandler publicationNotifications;

    @Test void M9_seed_matching_attributes_verification_confirmation_and_real_embedding_queue_are_repeatable() {
        seedMatching();
        jdbc.sql("set constraints all immediate").update();
        for(String key:List.of("GS-1","GS-5","GS-6","GS-7")) {
            var profile=IdentityDemoSeed.id(key+"-profile");
            assertThat(jdbc.sql("select occupation is not null and gender_self_declared is not null and cardinality(curricula)>0 and cardinality(teaching_styles)>0 and cardinality(online_tools)>0 from tutor_profiles where id=?")
                    .param(profile).query(Boolean.class).single()).isTrue();
            assertThat(jdbc.sql("select count(*) from tutor_calendar_confirmations where calendar_id=?")
                    .param(IdentityDemoSeed.id(key+"-calendar")).query(Integer.class).single()).isEqualTo(1);
            assertThat(jdbc.sql("select confirmed_at from calendars where id=?").param(IdentityDemoSeed.id(key+"-calendar"))
                    .query(OffsetDateTime.class).single().toInstant()).isBeforeOrEqualTo(clock.instant());
            assertThat(jdbc.sql("select count(*) from embedding_tasks where subject_kind='TUTOR_PROFILE' and subject_id=? and state='QUEUED' and content_sha256<>repeat('0',64)")
                    .param(profile).query(Integer.class).single()).isEqualTo(1);
        }
        for(String key:List.of("GS-5","GS-6","GS-7")) {
            assertThat(jdbc.sql("select 'CRIMINAL_RECORD'=any(verified_kinds) from tutor_verifications where id=?")
                    .param(IdentityDemoSeed.id(key+"-verification")).query(Boolean.class).single()).isEqualTo(!key.equals("GS-7"));
            assertThat(jdbc.sql("select count(*) from audit_events where event_type='VERIFICATION_DECIDED' and object_id=?")
                    .param(IdentityDemoSeed.id(key+"-verification")).query(Integer.class).single()).isEqualTo(1);
        }
        for(String key:List.of("M9-in-person","M9-both")) {
            assertThat(jdbc.sql("select ward_code from need_versions where id=?").param(IdentityDemoSeed.id(key+"-version")).query(String.class).single()).isEqualTo("00001");
            assertThat(jdbc.sql("select count(*) from embedding_tasks where subject_kind='NEED_VERSION' and subject_id=? and state='QUEUED'")
                    .param(IdentityDemoSeed.id(key+"-version")).query(Integer.class).single()).isEqualTo(1);
        }
        assertThat(jdbc.sql("select count(*) from need_version_embeddings where need_version_id in (?,?)")
                .params(IdentityDemoSeed.id("M9-in-person-version"),IdentityDemoSeed.id("M9-both-version")).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from tutor_profile_embeddings where profile_id in (?,?,?)")
                .params(IdentityDemoSeed.id("GS-5-profile"),IdentityDemoSeed.id("GS-6-profile"),IdentityDemoSeed.id("GS-7-profile")).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select teaching_mode from need_versions where id=?").param(IdentityDemoSeed.id("M9-both-version")).query(String.class).single()).isEqualTo("BOTH");
        assertThat(jdbc.sql("select teaching_mode from need_versions where id=?").param(IdentityDemoSeed.id("UI-open-need-version")).query(String.class).single()).isEqualTo("ONLINE");
        var before=jdbc.sql("select * from tutor_calendar_confirmations order by receipt_id").query().listOfRows();
        var tasks=jdbc.sql("select * from embedding_tasks order by id").query().listOfRows();
        var profiles=jdbc.sql("select to_jsonb(p)::text from tutor_profiles p order by id").query(String.class).list();
        seedMatching();
        assertThat(jdbc.sql("select * from tutor_calendar_confirmations order by receipt_id").query().listOfRows()).isEqualTo(before);
        assertThat(jdbc.sql("select * from embedding_tasks order by id").query().listOfRows()).isEqualTo(tasks);
        assertThat(jdbc.sql("select to_jsonb(p)::text from tutor_profiles p order by id").query(String.class).list()).isEqualTo(profiles);
    }

    @Test void M9_matching_seed_excludes_outside_area_pending_vectors_and_hidden_tutor() throws Exception {
        seedMatching();
        // Controlled test geometry only, rolled back with this test. Production seed never invents coordinates.
        jdbc.sql("update admin_divisions set latitude=21,longitude=105 where code='00001'").update();
        var parent=new Actor(IdentityDemoSeed.id("PH-B"),Actor.Role.PARENT,UUID.randomUUID());
        var outsider=new Actor(IdentityDemoSeed.id("PH-A"),Actor.Role.PARENT,UUID.randomUUID());
        var need=IdentityDemoSeed.id("M9-in-person");
        var body=java.util.Map.of("mode","B","needVersionId",IdentityDemoSeed.id("M9-in-person-version"),"fallbackExplicitlyChosen",true);
        String uri="/api/v1/needs/"+need+"/matching-runs";
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(uri).with(sessions().as(outsider))
                .header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"1\"").contentType("application/json").content(json.writeValueAsString(body)))
                .andExpect(status().isNotFound()).andExpect(Contract.matches());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(uri).with(sessions().as(parent))
                .header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"1\"").contentType("application/json")
                .content(json.writeValueAsString(java.util.Map.of("mode","S","needVersionId",IdentityDemoSeed.id("M9-in-person-version")))))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.code").value("EMBEDDING_PENDING")).andExpect(Contract.matches());
        var run=matchingRun(parent,uri,body);
        assertThat(run.get("candidates").valueStream().map(c->c.at("/tutor/tutorId").asString()).toList())
                .contains(IdentityDemoSeed.id("GS-5").toString(),IdentityDemoSeed.id("GS-7").toString())
                .doesNotContain(IdentityDemoSeed.id("GS-6").toString(),IdentityDemoSeed.id("GS-1").toString());
        run.get("candidates").forEach(c->{
            assertThat(c.get("distanceKm").isNull()).isFalse();
            assertThat(c.get("distanceKm").asDouble()).isZero();
        });
        var both=matchingRun(parent,"/api/v1/needs/"+IdentityDemoSeed.id("M9-both")+"/matching-runs",
                java.util.Map.of("mode","B","needVersionId",IdentityDemoSeed.id("M9-both-version"),"fallbackExplicitlyChosen",true));
        assertThat(both.get("candidates").valueStream().map(c->c.at("/tutor/tutorId").asString()).toList())
                .contains(IdentityDemoSeed.id("GS-1").toString(),IdentityDemoSeed.id("GS-5").toString(),IdentityDemoSeed.id("GS-7").toString())
                .doesNotContain(IdentityDemoSeed.id("GS-6").toString());
        var online=matchingRun(outsider,"/api/v1/needs/"+IdentityDemoSeed.id("UI-open-need")+"/matching-runs",
                java.util.Map.of("mode","B","needVersionId",IdentityDemoSeed.id("UI-open-need-version"),"fallbackExplicitlyChosen",true));
        assertThat(online.get("candidates").isEmpty()).isFalse();
        online.get("candidates").forEach(c->assertThat(c.get("distanceKm").isNull()).isTrue());
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/needs/"+need+"/hidden-tutors")
                .with(sessions().as(parent)).header("Idempotency-Key",UUID.randomUUID()).contentType("application/json")
                .content(json.writeValueAsString(java.util.Map.of("tutorId",IdentityDemoSeed.id("GS-5")))))
                .andExpect(status().isNoContent()).andExpect(Contract.matches());
        assertThat(matchingRun(parent,uri,body).get("candidates").valueStream().map(c->c.at("/tutor/tutorId").asString()).toList())
                .doesNotContain(IdentityDemoSeed.id("GS-5").toString());
    }
    private tools.jackson.databind.JsonNode matchingRun(Actor parent,String uri,java.util.Map<String,?> body) throws Exception {
        var result=mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(uri).with(sessions().as(parent))
                .header("Idempotency-Key",UUID.randomUUID()).header("If-Match","\"1\"").contentType("application/json").content(json.writeValueAsString(body)))
                .andExpect(status().isAccepted()).andExpect(jsonPath("$.status").value("COMPLETED")).andExpect(Contract.matches()).andReturn();
        return json.readTree(result.getResponse().getContentAsString());
    }
    private void seedMatching() {
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,UUID.randomUUID().toString(),
                com.tutorbridge.identity.internal.Totp.base32(secret)).seed();
        new ClassesDemoSeed(jdbc,clock,calendars,embeddings,divisions).seed();
    }

    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"2026-12-14T23:45:00Z","2026-12-15T19:20:00Z"})
    void S4_8_future_manual_publication_and_mixed_read_inbox_are_repeatable(String instant) throws Exception {
        var fixed=Clock.fixed(java.time.Instant.parse(instant),java.time.ZoneOffset.UTC);
        var evaluationBefore=jdbc.sql("select count(*) from outbox_events where event_type like 'evaluation.%'").query(Integer.class).single();
        var publishedBefore=jdbc.sql("select count(*) from outbox_events where event_type='PLAN_PUBLISHED'").query(Integer.class).single();
        var jobsBefore=jdbc.sql("select count(*) from ai_jobs").query(Integer.class).single();
        var metricsBefore=jdbc.sql("select count(*) from evaluation_events").query(Integer.class).single();
        var previousRows=snapshotIds(List.of("plan_versions","plan_activities","notifications"));
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        new IdentityDemoSeed(jdbc,secrets,hasher,fixed,decisions,UUID.randomUUID().toString(),
                com.tutorbridge.identity.internal.Totp.base32(secret)).seed();
        new ClassesDemoSeed(jdbc,fixed,calendars,embeddings,divisions).seed();
        new LearningDemoSeed(jdbc,fixed,classAccess).seed();
        var planning=new com.tutorbridge.materials.planning.internal.PlanningDemoSeed(plans,publications);
        var platform=new com.tutorbridge.platform.internal.PlatformDemoSeed(jdbc,notificationService);
        planning.seed(); platform.seed();
        // The worker can redeliver log events and deliver the publication without duplicating inbox rows.
        for(var event:outboxQueue.claim(100,java.time.Duration.ofSeconds(30))) {
            if(event.eventType().equals("LESSON_LOG_PUBLISHED")) logNotifications.deliver(event);
            if(event.eventType().equals("PLAN_PUBLISHED")) publicationNotifications.handle(event);
        }
        jdbc.sql("set constraints all immediate").update();
        var family=new Actor(IdentityDemoSeed.id("PH-A"),Actor.Role.PARENT,UUID.randomUUID());
        var outsider=new Actor(IdentityDemoSeed.id("PH-B"),Actor.Role.PARENT,UUID.randomUUID());
        var tutor=new Actor(IdentityDemoSeed.id("GS-1"),Actor.Role.TUTOR,UUID.randomUUID());
        String url="/api/v1/classes/"+IdentityDemoSeed.id("L1")+"/sessions/"+IdentityDemoSeed.id("L1-session-7")+"/publication";
        for(var actor:List.of(family,tutor)) mvc.perform(get(url).with(sessions().as(actor)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.origin").value("MANUAL"))
                .andExpect(jsonPath("$.title").value("Vận dụng hằng đẳng thức đáng nhớ"))
                .andExpect(jsonPath("$.privateDraftAnswer").doesNotExist());
        mvc.perform(get(url).with(sessions().as(outsider))).andExpect(status().isNotFound()).andExpect(Contract.matches());
        var version=IdentityDemoSeed.id("L1-session-7-manual-version");
        mvc.perform(get("/api/v1/plan-versions/"+version).with(sessions().as(family)))
                .andExpect(status().isNotFound()).andExpect(Contract.matches());
        assertThat(jdbc.sql("select sum(minutes) from plan_activities where plan_version_id=?")
                .param(version).query(Integer.class).single()).isEqualTo(90);
        assertThat(jdbc.sql("select count(*) from lesson_sessions where class_id=? and lower(during)>?")
                .params(IdentityDemoSeed.id("L1"),OffsetDateTime.parse(instant)).query(Integer.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select upper(during) from lesson_sessions where id=?")
                .param(IdentityDemoSeed.id("L1-session-6")).query(OffsetDateTime.class).single().toInstant()).isBefore(fixed.instant());
        assertThat(jdbc.sql("select count(*) from offer_sessions o join lesson_sessions s on s.class_id=? and o.during && s.during where o.offer_id=?")
                .params(IdentityDemoSeed.id("L1"),IdentityDemoSeed.id("UI-pending-offer")).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select count(*) from notifications where recipient_id=? and read_at is not null")
                .param(family.accountId()).query(Integer.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select count(*) from notifications where recipient_id=? and read_at is null")
                .param(family.accountId()).query(Integer.class).single()).isEqualTo(4);
        mvc.perform(get("/api/v1/me/notifications").with(sessions().as(family)))
                .andExpect(status().isOk()).andExpect(Contract.matches());
        assertThat(jdbc.sql("select count(*) from notifications where recipient_id=?")
                .param(outsider.accountId()).query(Integer.class).single()).isZero();
        for(String query:List.of("select title||goal||homework from plan_versions", "select content from plan_activities",
                "select template_code from notifications")) assertThat(seedContent(query,previousRows))
                .isNotEmpty().allSatisfy(value->assertThat(value).doesNotContainPattern("(?i)demo|synthetic|test"));
        assertThat(jdbc.sql("select count(*) from outbox_events where event_type like 'evaluation.%'").query(Integer.class).single()).isEqualTo(evaluationBefore);
        assertThat(jdbc.sql("select count(*) from ai_jobs").query(Integer.class).single()).isEqualTo(jobsBefore);
        assertThat(jdbc.sql("select count(*) from evaluation_events").query(Integer.class).single()).isEqualTo(metricsBefore);
        var before=jdbc.sql("select * from plan_publications").query().listOfRows();
        var inbox=jdbc.sql("select * from notifications order by id").query().listOfRows();
        // A later user read must survive another seed, along with the original publication.
        var unread=jdbc.sql("select id from notifications where recipient_id=? and read_at is null order by id limit 1")
                .param(family.accountId()).query(UUID.class).single();
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/notifications/"+unread+"/read")
                .with(sessions().as(outsider)).header("Idempotency-Key","s4-other-family-read:"+unread))
                .andExpect(status().isNotFound()).andExpect(Contract.matches());
        notificationService.markRead(family,unread,new com.tutorbridge.platform.api.IdempotencyKey("s4-user-read:"+unread));
        var changed=jdbc.sql("select * from notifications order by id").query().listOfRows();
        assertThat(changed).isNotEqualTo(inbox);
        planning.seed(); platform.seed();
        assertThat(jdbc.sql("select * from plan_publications").query().listOfRows()).isEqualTo(before);
        assertThat(jdbc.sql("select * from notifications order by id").query().listOfRows()).isEqualTo(changed);
        assertThat(jdbc.sql("select count(*) from outbox_events where event_type='PLAN_PUBLISHED'").query(Integer.class).single()).isEqualTo(publishedBefore+1);
    }
    @Test void S4_7_seed_ai_admin_with_only_configure_ai_and_preserves_existing_credentials() {
        String password=UUID.randomUUID().toString();
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        var identity=new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,password,
                com.tutorbridge.identity.internal.Totp.base32(secret));
        identity.seed();
        UUID admin=IdentityDemoSeed.id("QT-AI");
        assertThat(jdbc.sql("select role from accounts where id=?").param(admin).query(String.class).single()).isEqualTo("ADMIN");
        assertThat(jdbc.sql("select display_name from accounts where id=?").param(admin).query(String.class).single()).isEqualTo("Đinh Hải Nam");
        byte[] email=jdbc.sql("select email_ciphertext from accounts where id=?").param(admin).query(byte[].class).single();
        assertThat(secrets.decryptEmail(admin,email)).isEqualTo("qt-ai@demo.test");
        var assignments=jdbc.sql("select account_id,capability from admin_assignments order by account_id,capability").query().listOfRows();
        assertThat(jdbc.sql("select capability from admin_assignments where account_id=?").param(admin).query(String.class).list())
                .containsExactly("CONFIGURE_AI");
        assertThat(jdbc.sql("select account_id from admin_assignments where capability='CONFIGURE_AI'").query(UUID.class).list())
                .containsExactly(admin);
        String hash=jdbc.sql("select password_hash from account_credentials where account_id=?").param(admin).query(String.class).single();
        assertThat(hasher.matches(password,hash)).isTrue();
        String enrollment=jdbc.sql("select secret_handle from admin_mfa_enrollments where account_id=?").param(admin).query(String.class).single();
        assertThat(secrets.decryptTotpSecret(admin,enrollment)).containsExactly(secret);
        byte[] replacement=new byte[20]; new java.security.SecureRandom().nextBytes(replacement);
        new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,UUID.randomUUID().toString(),
                com.tutorbridge.identity.internal.Totp.base32(replacement)).seed();
        assertThat(jdbc.sql("select count(*) from accounts where id=? or email_digest=?")
                .params(admin,secrets.emailDigest("qt-ai@demo.test")).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select password_hash from account_credentials where account_id=?").param(admin).query(String.class).single()).isEqualTo(hash);
        assertThat(jdbc.sql("select secret_handle from admin_mfa_enrollments where account_id=?").param(admin).query(String.class).single()).isEqualTo(enrollment);
        assertThat(jdbc.sql("select account_id,capability from admin_assignments order by account_id,capability").query().listOfRows())
                .isEqualTo(assignments);
    }
    @org.junit.jupiter.params.ParameterizedTest
    @org.junit.jupiter.params.provider.ValueSource(strings={"2026-12-14T23:45:00Z","2026-12-15T19:20:00Z"})
    void S4_6_seed_uses_vietnam_evenings_and_preserves_replaced_calendar(String instant) throws Exception {
        var fixed=Clock.fixed(java.time.Instant.parse(instant),java.time.ZoneOffset.UTC);
        var jobsBefore=jdbc.sql("select count(*) from ai_jobs").query(Integer.class).single();
        var metricsBefore=jdbc.sql("select count(*) from evaluation_events").query(Integer.class).single();
        var previousRows=snapshotIds(List.of("plan_versions","plan_activities","notifications"));
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        new IdentityDemoSeed(jdbc,secrets,hasher,fixed,decisions,UUID.randomUUID().toString(),
                com.tutorbridge.identity.internal.Totp.base32(secret)).seed();
        var seed=new ClassesDemoSeed(jdbc,fixed,calendars,embeddings,divisions);
        seed.seed();
        jdbc.sql("set constraints all immediate").update();
        var zone=java.time.ZoneId.of("Asia/Ho_Chi_Minh");
        var today=fixed.instant().atZone(zone).toLocalDate();
        for (String key:java.util.List.of("L1","L2","L-END")) {
            var starts=jdbc.sql("select lower(during) from lesson_sessions where class_id=? order by ordinal")
                    .param(IdentityDemoSeed.id(key)).query(OffsetDateTime.class).list();
            assertThat(starts).hasSize(8);
            var firstDate=today.minusDays(21).plusDays(key.equals("L1") ? 3 : key.equals("L-END") ? 1 : 0);
            for (int i=0;i<8;i++) {
                var local=starts.get(i).atZoneSameInstant(zone);
                assertThat(local.toLocalTime()).isEqualTo(java.time.LocalTime.of(18,0));
                assertThat(local.toLocalDate()).isEqualTo(firstDate.plusDays(i/2*7+i%2*3));
            }
            assertThat(jdbc.sql("select upper(during) at time zone 'Asia/Ho_Chi_Minh' from lesson_sessions where class_id=?")
                    .param(IdentityDemoSeed.id(key)).query(java.time.LocalDateTime.class).list())
                    .hasSize(8).allSatisfy(end->assertThat(end.toLocalTime()).isEqualTo(java.time.LocalTime.of(19,30)));
            assertThat(jdbc.sql("select lower(during) from offer_sessions where offer_id=? order by ordinal")
                    .param(IdentityDemoSeed.id(key+"-offer")).query(OffsetDateTime.class).list())
                    .containsExactlyElementsOf(starts);
        }
        var classStarts=jdbc.sql("select lower(during) from lesson_sessions where class_id in (?,?,?) order by id")
                .params(IdentityDemoSeed.id("L1"),IdentityDemoSeed.id("L2"),IdentityDemoSeed.id("L-END"))
                .query(OffsetDateTime.class).list();
        var offered=jdbc.sql("select lower(during) from offer_sessions where offer_id=? order by ordinal")
                .param(IdentityDemoSeed.id("UI-pending-offer")).query(OffsetDateTime.class).list();
        var candidates=jdbc.sql("select lower(during) from matching_candidate_sessions where run_id=? order by ordinal")
                .param(IdentityDemoSeed.id("UI-open-run")).query(OffsetDateTime.class).list();
        assertThat(candidates).containsExactlyElementsOf(offered);
        assertThat(offered).hasSize(8).allSatisfy(start->
                assertThat(start.atZoneSameInstant(zone).toLocalTime()).isEqualTo(java.time.LocalTime.of(18,0)));
        assertThat(jdbc.sql("select upper(during) at time zone 'Asia/Ho_Chi_Minh' from offer_sessions where offer_id=?")
                .param(IdentityDemoSeed.id("UI-pending-offer")).query(java.time.LocalDateTime.class).list())
                .allSatisfy(end->assertThat(end.toLocalTime()).isEqualTo(java.time.LocalTime.of(19,30)));
        assertThat(offered.getFirst().atZoneSameInstant(zone).toLocalDate()).isEqualTo(today.plusDays(2));
        var calendar=IdentityDemoSeed.id("GS-1-calendar");
        var windows=jdbc.sql("select lower(during) from availability_windows where calendar_id=? order by lower(during)")
                .param(calendar).query(OffsetDateTime.class).list();
        assertThat(windows).hasSize(84).allSatisfy(start->
                assertThat(start.atZoneSameInstant(zone).toLocalTime()).isEqualTo(java.time.LocalTime.of(18,0)));
        for (int day=0;day<56;day++) {
            assertThat(windows.get(day+28).atZoneSameInstant(zone).toLocalDate()).isEqualTo(today.plusDays(day));
        }
        // Every demo tutor is only available in the evening, so matching never proposes night-time sessions.
        for (String other:List.of("GS-2","GS-3","GS-4")) {
            assertThat(jdbc.sql("select lower(during) from availability_windows where calendar_id=?")
                    .param(IdentityDemoSeed.id(other+"-calendar")).query(OffsetDateTime.class).list())
                    .hasSize(84).allSatisfy(start->
                            assertThat(start.atZoneSameInstant(zone).toLocalTime()).isEqualTo(java.time.LocalTime.of(18,0)));
        }
        var tutor=new Actor(IdentityDemoSeed.id("GS-1"),Actor.Role.TUTOR,UUID.randomUUID());
        mvc.perform(get("/api/v1/me/tutor-calendar").with(sessions().as(tutor)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.windows.length()").value(84));
        jdbc.sql("update calendars set effective=false where id=?").param(calendar).update();
        UUID replacement=UUID.randomUUID();
        jdbc.sql("insert into calendars(id,owner_kind,owner_id,version,effective) values (?,'TUTOR',?,2,true)")
                .params(replacement,tutor.accountId()).update();
        jdbc.sql("set constraints all deferred").update();
        new ClassesDemoSeed(jdbc,Clock.offset(fixed,java.time.Duration.ofDays(30)),calendars,embeddings,divisions).seed();
        jdbc.sql("set constraints all immediate").update();
        assertThat(jdbc.sql("select id from calendars where owner_id=? and effective")
                .param(tutor.accountId()).query(UUID.class).single()).isEqualTo(replacement);
        assertThat(jdbc.sql("select lower(during) from availability_windows where calendar_id=? order by lower(during)")
                .param(calendar).query(OffsetDateTime.class).list()).containsExactlyElementsOf(windows);
        assertThat(jdbc.sql("select lower(during) from offer_sessions where offer_id=? order by ordinal")
                .param(IdentityDemoSeed.id("UI-pending-offer")).query(OffsetDateTime.class).list()).containsExactlyElementsOf(offered);
        assertThat(jdbc.sql("select lower(during) from lesson_sessions where class_id in (?,?,?) order by id")
                .params(IdentityDemoSeed.id("L1"),IdentityDemoSeed.id("L2"),IdentityDemoSeed.id("L-END"))
                .query(OffsetDateTime.class).list()).containsExactlyElementsOf(classStarts);
    }
    @Test void S4_5_seed_has_open_need_pending_offer_upcoming_and_awaiting_parent() throws Exception {
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        var identity=new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,UUID.randomUUID().toString(),
                com.tutorbridge.identity.internal.Totp.base32(secret));
        var classes=new ClassesDemoSeed(jdbc,clock,calendars,embeddings,divisions);
        var learning=new LearningDemoSeed(jdbc,clock,classAccess);
        identity.seed(); classes.seed(); learning.seed();
        // Force deferred schedule checks even though this test rolls back its outer transaction.
        jdbc.sql("set constraints all immediate").update();
        var parent=new Actor(IdentityDemoSeed.id("PH-A"),Actor.Role.PARENT,UUID.randomUUID());
        var tutor=new Actor(IdentityDemoSeed.id("GS-1"),Actor.Role.TUTOR,UUID.randomUUID());
        UUID need=IdentityDemoSeed.id("UI-open-need"), offer=IdentityDemoSeed.id("UI-pending-offer");
        mvc.perform(get("/api/v1/needs/"+need).with(sessions().as(parent)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.status").value("CONFIRMED"))
                .andExpect(jsonPath("$.studentId").value(IdentityDemoSeed.id("A2").toString()));
        mvc.perform(get("/api/v1/offers/"+offer).with(sessions().as(tutor)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.state").value("PENDING"))
                .andExpect(jsonPath("$.schedule.length()").value(8));
        mvc.perform(get("/api/v1/matching-runs/"+IdentityDemoSeed.id("UI-open-run")).with(sessions().as(parent)))
                .andExpect(status().isOk()).andExpect(Contract.matches())
                .andExpect(jsonPath("$.mode").value("B"))
                .andExpect(jsonPath("$.candidates[0].tutor.tutorId").value(tutor.accountId().toString()));
        var stranger=new Actor(IdentityDemoSeed.id("PH-B"),Actor.Role.PARENT,UUID.randomUUID());
        mvc.perform(get("/api/v1/needs/"+need).with(sessions().as(stranger)))
                .andExpect(status().isNotFound()).andExpect(Contract.matches());
        mvc.perform(get("/api/v1/offers/"+offer).with(sessions().as(stranger)))
                .andExpect(status().isNotFound()).andExpect(Contract.matches());
        OffsetDateTime now=clock.instant().atOffset(java.time.ZoneOffset.UTC);
        assertThat(jdbc.sql("select expires_at from class_offers where id=?").param(offer)
                .query(OffsetDateTime.class).single()).isAfter(now).isBeforeOrEqualTo(now.plusHours(48));
        assertThat(jdbc.sql("select count(*) from resource_bookings b join lesson_sessions s on s.id=b.session_id where s.class_id in (select id from classes where originating_need_id=?)")
                .param(need).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select s from matching_candidates where run_id=?")
                .param(IdentityDemoSeed.id("UI-open-run")).query(java.math.BigDecimal.class).optional()).isEmpty();
        assertThat(jdbc.sql("select count(*) from lesson_sessions where class_id=? and state='SCHEDULED' and lower(during)>? and lower(during)<?")
                .params(IdentityDemoSeed.id("L1"),now,now.plusDays(4)).query(Integer.class).single()).isPositive();
        assertThat(jdbc.sql("select count(*) from lesson_sessions where id=? and upper(during)<?")
                .params(IdentityDemoSeed.id("L1-session-4"),now).query(Integer.class).single()).isEqualTo(1);
        assertThat(jdbc.sql("select result_state from lesson_log_heads where session_id=?")
                .param(IdentityDemoSeed.id("L1-session-4")).query(String.class).single()).isEqualTo("AWAITING_PARENT");
        var starts=jdbc.sql("select lower(during) from lesson_sessions where class_id=? order by ordinal")
                .param(IdentityDemoSeed.id("L1")).query(OffsetDateTime.class).list();
        jdbc.sql("update class_offers set state='REJECTED',revision=2,reason_code='DECLINED',concluded_at=? where id=?")
                .params(now,offer).update();
        jdbc.sql("update learning_needs set status='CLOSED',revision=2 where id=?").param(need).update();
        var later=Clock.offset(clock,java.time.Duration.ofDays(30));
        jdbc.sql("set constraints all deferred").update();
        new ClassesDemoSeed(jdbc,later,calendars,embeddings,divisions).seed(); learning.seed();
        jdbc.sql("set constraints all immediate").update();
        assertThat(jdbc.sql("select state from class_offers where id=?").param(offer).query(String.class).single()).isEqualTo("REJECTED");
        assertThat(jdbc.sql("select status from learning_needs where id=?").param(need).query(String.class).single()).isEqualTo("CLOSED");
        assertThat(jdbc.sql("select lower(during) from lesson_sessions where class_id=? order by ordinal")
                .param(IdentityDemoSeed.id("L1")).query(OffsetDateTime.class).list()).isEqualTo(starts);
    }
    @Test void S8_1_seed_twice_preserves_credentials_results_and_two_family_permissions() throws Exception {
        String password=UUID.randomUUID().toString();
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        String base32=com.tutorbridge.identity.internal.Totp.base32(secret);
        var identity=new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,password,base32);
        var classes=new ClassesDemoSeed(jdbc,clock,calendars,embeddings,divisions);
        var learning=new LearningDemoSeed(jdbc,clock,classAccess);
        tx.executeWithoutResult(s->identity.seed());
        tx.executeWithoutResult(s->classes.seed());
        tx.executeWithoutResult(s->learning.seed());
        String hash=jdbc.sql("select password_hash from account_credentials where account_id=?").param(IdentityDemoSeed.id("PH-A")).query(String.class).single();
        String enrollment=jdbc.sql("select secret_handle from admin_mfa_enrollments where account_id=?").param(IdentityDemoSeed.id("QT-HT")).query(String.class).single();
        var another=new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,UUID.randomUUID().toString(),base32);
        tx.executeWithoutResult(s->another.seed());
        tx.executeWithoutResult(s->classes.seed());
        tx.executeWithoutResult(s->learning.seed());
        assertThat(hasher.matches(password,hash)).isTrue();
        assertThat(jdbc.sql("select password_hash from account_credentials where account_id=?").param(IdentityDemoSeed.id("PH-A")).query(String.class).single()).isEqualTo(hash);
        assertThat(jdbc.sql("select secret_handle from admin_mfa_enrollments where account_id=?").param(IdentityDemoSeed.id("QT-HT")).query(String.class).single()).isEqualTo(enrollment);
        assertThat(jdbc.sql("select count(*) from lesson_sessions where class_id=?").param(IdentityDemoSeed.id("L1")).query(Integer.class).single()).isEqualTo(8);
        assertThat(jdbc.sql("select result_state from lesson_log_heads where class_id=? order by result_state").param(IdentityDemoSeed.id("L1")).query(String.class).list())
                .containsExactlyInAnyOrder("COMPLETED","COMPLETED","ABSENT","DISPUTED","AWAITING_PARENT","AWAITING_TUTOR");
        for (String key:java.util.List.of("QT-HT","QT-HT2","QT-QL","QT-RT","QT-KT","QT-XM")) {
            assertThat(jdbc.sql("select count(*) from admin_assignments where account_id=?").param(IdentityDemoSeed.id(key)).query(Integer.class).single()).isEqualTo(1);
        }
        for (String key:java.util.List.of("PH-A","PH-B","GS-1","GS-2")) {
            var actor=new Actor(IdentityDemoSeed.id(key),key.startsWith("PH") ? Actor.Role.PARENT : Actor.Role.TUTOR,UUID.randomUUID());
            mvc.perform(get("/api/v1/classes/"+IdentityDemoSeed.id("L1")).with(sessions().as(actor)))
                    .andExpect(status().is(key.equals("PH-A") || key.equals("GS-1") ? 200 : 404)).andExpect(Contract.matches());
        }
    }

    @Test void S4_8_natural_content_two_grades_and_second_family_class_without_fabricated_ai() throws Exception {
        var previousRows=snapshotIds(List.of("accounts","students","tutor_profiles","need_versions","class_offers","class_goal_versions","class_end_records","lesson_log_versions","attendance_decisions"));
        var lessonPublishedBefore=jdbc.sql("select count(*) from outbox_events where event_type='LESSON_LOG_PUBLISHED'").query(Integer.class).single();
        var jobsBefore=jdbc.sql("select count(*) from ai_jobs").query(Integer.class).single();
        var metricsBefore=jdbc.sql("select count(*) from evaluation_events").query(Integer.class).single();
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        new IdentityDemoSeed(jdbc,secrets,hasher,clock,decisions,UUID.randomUUID().toString(),
                com.tutorbridge.identity.internal.Totp.base32(secret)).seed();
        var seed=new ClassesDemoSeed(jdbc,clock,calendars,embeddings,divisions);
        seed.seed(); new LearningDemoSeed(jdbc,clock,classAccess).seed();
        jdbc.sql("set constraints all immediate").update();
        assertThat(jdbc.sql("select grade from students where parent_id=? order by grade")
                .param(IdentityDemoSeed.id("PH-A")).query(Integer.class).list()).containsExactly(8,9);
        assertThat(jdbc.sql("select count(*) from classes where tutor_id=?")
                .param(IdentityDemoSeed.id("GS-1")).query(Integer.class).single()).isEqualTo(3);
        assertThat(jdbc.sql("select count(*) from classes where tutor_id=? and student_id=? and status='ACTIVE'")
                .params(IdentityDemoSeed.id("GS-1"),IdentityDemoSeed.id("B1")).query(Integer.class).single()).isEqualTo(1);
        for(String query:List.of("select display_name from accounts", "select display_name||short_goal from students",
                "select description from tutor_profiles", "select goal from need_versions", "select goal_snapshot from class_offers",
                "select goal from class_goal_versions", "select reason from class_end_records",
                "select professional_feedback||taught_content||next_plan from lesson_log_versions", "select note from attendance_decisions")) {
            assertThat(seedContent(query,previousRows)).isNotEmpty().allSatisfy(value->
                    assertThat(value).doesNotContainPattern("(?i)\\[demo\\]|demo|synthetic|test"));
        }
        assertThat(jdbc.sql("select count(*) from lesson_log_heads where class_id=? and result_state='COMPLETED'")
                .param(IdentityDemoSeed.id("L1")).query(Integer.class).single()).isEqualTo(2);
        assertThat(jdbc.sql("select count(*) from ai_jobs").query(Integer.class).single()).isEqualTo(jobsBefore);
        assertThat(jdbc.sql("select count(*) from evaluation_events").query(Integer.class).single()).isEqualTo(metricsBefore);
        for(var event:outboxQueue.claim(100,java.time.Duration.ofSeconds(30))) {
            if(event.eventType().equals("LESSON_LOG_PUBLISHED")) logNotifications.deliver(event);
        }
        assertThat(jdbc.sql("select count(*) from notifications where recipient_id=? and read_at is null")
                .param(IdentityDemoSeed.id("PH-A")).query(Integer.class).single()).isEqualTo(5);
        assertThat(jdbc.sql("select count(*) from notifications where recipient_id=?")
                .param(IdentityDemoSeed.id("PH-B")).query(Integer.class).single()).isZero();
        var tutor=new Actor(IdentityDemoSeed.id("GS-1"),Actor.Role.TUTOR,UUID.randomUUID());
        var family=new Actor(IdentityDemoSeed.id("PH-B"),Actor.Role.PARENT,UUID.randomUUID());
        var other=new Actor(IdentityDemoSeed.id("PH-A"),Actor.Role.PARENT,UUID.randomUUID());
        for(var actor:List.of(tutor,family,other)) mvc.perform(get("/api/v1/classes/"+IdentityDemoSeed.id("L3")).with(sessions().as(actor)))
                .andExpect(status().is(actor==other?404:200)).andExpect(Contract.matches());
        var before=jdbc.sql("select id,class_id,during from lesson_sessions order by id").query().listOfRows();
        jdbc.sql("set constraints all deferred").update(); seed.seed();
        jdbc.sql("set constraints all immediate").update();
        assertThat(jdbc.sql("select id,class_id,during from lesson_sessions order by id").query().listOfRows()).isEqualTo(before);
        new LearningDemoSeed(jdbc,clock,classAccess).seed();
        assertThat(jdbc.sql("select count(*) from outbox_events where event_type='LESSON_LOG_PUBLISHED'")
                .query(Integer.class).single()).isEqualTo(lessonPublishedBefore+5);
    }
    private java.util.Map<String,List<UUID>> snapshotIds(List<String> tables) {
        var result=new java.util.HashMap<String,List<UUID>>();
        for(String table:tables) result.put(table,jdbc.sql("select "+seedKey(table)+" from "+table).query(UUID.class).list());
        return result;
    }
    private String seedKey(String table) { return table.equals("class_end_records")?"class_id":"id"; }
    private List<String> seedContent(String query,java.util.Map<String,List<UUID>> previousRows) {
        String table=query.substring(query.lastIndexOf(" from ")+6);
        return jdbc.sql(query+" where not ("+seedKey(table)+"=any(?))").param(previousRows.get(table).toArray(UUID[]::new)).query(String.class).list();
    }
}
