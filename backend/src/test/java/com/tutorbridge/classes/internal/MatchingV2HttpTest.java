package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.OfferFixture;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Concurrently;
import com.tutorbridge.Contract;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.PostgresTestSupport;
import java.math.BigDecimal;
import java.sql.Connection;
import java.sql.DriverManager;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * createMatchingRun and getMatchingRun over HTTP (UC05, TX03, TB-17) with Đính's answers on #17. Real
 * PostgreSQL, every answer checked against the contract. Fake accounts and texts only.
 *
 * <p>The database is shared with other tests, whose tutors may be matchable. Each test therefore puts its
 * cycle in its own 28 days far ahead, where only its own tutors have free time.
 */
@org.springframework.context.annotation.Import(MatchingV2HttpTest.IdentityPort.class)
class MatchingV2HttpTest extends HttpTest {
    @org.springframework.boot.test.context.TestConfiguration(proxyBeanMethods=false)
    static class IdentityPort {
        @org.springframework.context.annotation.Bean
        @org.springframework.context.annotation.Primary
        com.tutorbridge.classes.api.EmbeddingsIdentity matchingTestIdentity(org.springframework.jdbc.core.simple.JdbcClient jdbc) {
            return new com.tutorbridge.classes.api.EmbeddingsIdentity() {
                public java.util.Optional<Profile> profile(UUID id) {
                    return jdbc.sql("select id,description from tutor_profiles where id=? and current and status='APPROVED'")
                            .param(id).query((r,n)->new Profile(r.getObject(1,UUID.class),r.getString(2),List.of())).optional();
                }
                public java.util.Optional<List<String>> familyNames(UUID id) { return java.util.Optional.of(List.of()); }
                public List<Profile> profiles(UUID after,int limit) { return List.of(); }
            };
        }
    }
    private List<String> previouslyActive;
    private String config;
    @org.junit.jupiter.api.BeforeEach void config() {
        previouslyActive=jdbc.sql("select version from embedding_configs where active").query(String.class).list();
        jdbc.sql("update embedding_configs set active=false where active").update();
        config="matching-test-"+UUID.randomUUID();
        jdbc.sql("insert into embedding_configs(version,model,dimensions,active) values (?,'synthetic-unit-vectors',3,true)")
                .param(config).update();
    }
    @org.junit.jupiter.api.AfterEach void restoreConfig() {
        jdbc.sql("update embedding_configs set active=false where active").update();
        for (String v:previouslyActive) jdbc.sql("update embedding_configs set active=true where version=?").param(v).update();
    }

    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private static final String DESCRIPTION = "Dạy đại số lớp 8 theo từng bước, có bài tập về nhà mỗi buổi học.";
    private static final AtomicInteger CYCLES = new AtomicInteger();

    @Autowired
    AcceptOffer acceptOffer;

    @Autowired
    TransactionTemplate tx;

    // ---------------------------------------------------------------- fixtures

    /** A cycle start far ahead and unused by any other test of this class. */
    private static LocalDate farCycle() {
        return LocalDate.now(VIETNAM).plusDays(6000L + 35L * CYCLES.getAndIncrement());
    }

    private static ZonedDateTime at(LocalDate day, int hour, int minute) {
        return day.atTime(hour, minute).atZone(VIETNAM);
    }

    private static OffsetDateTime utc(ZonedDateTime time) {
        return time.toOffsetDateTime().withOffsetSameInstant(ZoneOffset.UTC);
    }

    private record Window(ZonedDateTime start, ZonedDateTime end, String kind) {}

    /** One window from {@code from} to {@code to} o'clock on each of the 28 days from {@code first}. */
    private static List<Window> daily(LocalDate first, int from, int to, String kind) {
        return IntStream.range(0, 28)
                .mapToObj(i -> new Window(at(first.plusDays(i), from, 0), at(first.plusDays(i), to, 0), kind))
                .toList();
    }

    private static List<Window> plus(List<Window> a, List<Window> b) {
        List<Window> all = new ArrayList<>(a);
        all.addAll(b);
        return all;
    }

    private UUID calendar(String ownerKind, UUID ownerId, List<Window> windows) {
        jdbc.sql("update calendars set effective = false where owner_kind = ? and owner_id = ? and effective")
                .params(ownerKind, ownerId).update();
        int version = jdbc.sql("select coalesce(max(version), 0) + 1 from calendars where owner_kind = ? and owner_id = ?")
                .params(ownerKind, ownerId).query(Integer.class).single();
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into calendars(id, owner_kind, owner_id, version, effective, confirmed_at) values (?, ?, ?, ?, true, now())")
                .params(id, ownerKind, ownerId, version).update();
        for (Window w : windows) {
            jdbc.sql("insert into availability_windows(id, calendar_id, during, kind) values (?, ?, tstzrange(?, ?), ?)")
                    .params(UUID.randomUUID(), id, utc(w.start()), utc(w.end()), w.kind()).update();
        }
        return id;
    }

    private UUID studentOf(Actor parent) {
        UUID id = UUID.randomUUID();
        jdbc.sql("insert into students(id, parent_id, display_name) values (?, ?, 'Hoc sinh thu')")
                .params(id, parent.accountId()).update();
        return id;
    }

    private record Need(UUID id, UUID versionId, UUID studentId, UUID calendarId) {}

    /** A CONFIRMED need at revision 2, as confirmNeed leaves it, with the child's calendar. */
    private Need need(Actor parent, LocalDate start, int budget, int duration, int frequency, List<Window> windows) {
        UUID student = studentOf(parent);
        UUID calendar = calendar("STUDENT", student, windows);
        return tx.execute(s -> {
            UUID need = UUID.randomUUID();
            UUID version = UUID.randomUUID();
            jdbc.sql("insert into learning_needs(id, student_id, status, revision) values (?, ?, 'CONFIRMED', 2)")
                    .params(need, student).update();
            jdbc.sql("""
                    insert into need_versions(id, need_id, version, goal, budget_vnd_session, duration_minutes,
                                              frequency, start_date, confirmed_at, student_calendar_id)
                    values (?, ?, 1, 'Nắm chắc phương trình bậc nhất một ẩn trước kỳ kiểm tra.', ?, ?, ?, ?, now(), ?)
                    """).params(version, need, budget, duration, frequency, start, calendar).update();
            jdbc.sql("update learning_needs set current_version_id = ? where id = ?").params(version, need).update();
            return new Need(need, version, student, calendar);
        });
    }

    private record Tutor(UUID id, UUID profileId, UUID calendarId) {}

    /** An ACTIVE tutor with a display name, a current APPROVED profile and, when given, a calendar. */
    private Tutor tutor(String name, int rate, int months, List<Window> windows) {
        Actor tutor = newActor(Actor.Role.TUTOR);
        jdbc.sql("update accounts set display_name = ? where id = ?").params(name, tutor.accountId()).update();
        UUID profile = UUID.randomUUID();
        jdbc.sql("""
                insert into tutor_profiles(id, tutor_id, version, status, description, experience_months, rate_vnd_60,
                                           current)
                values (?, ?, 1, 'APPROVED', ?, ?, ?, true)
                """).params(profile, tutor.accountId(), DESCRIPTION, months, rate).update();
        UUID calendar = windows == null ? null : calendar("TUTOR", tutor.accountId(), windows);
        return new Tutor(tutor.accountId(), profile, calendar);
    }

    private void verified(UUID profileId) {
        Actor admin = newActor(Actor.Role.ADMIN);
        jdbc.sql("insert into admin_assignments(account_id, capability, granted_by) values (?, 'VERIFY', ?)")
                .params(admin.accountId(), admin.accountId()).update();
        jdbc.sql("""
                insert into tutor_verifications(id, profile_id, scope, status, evidence_key, assigned_to, reviewed_by,
                                                reviewed_at)
                values (?, ?, 'MATH8_ALGEBRA', 'VERIFIED', ?, ?, ?, now())
                """).params(UUID.randomUUID(), profileId, "0".repeat(64), admin.accountId(), admin.accountId()).update();
    }

    private static String b(Need need) {
        return "{\"mode\":\"B\",\"needVersionId\":\"%s\",\"fallbackExplicitlyChosen\":true}".formatted(need.versionId());
    }

    private ResultActions run(Actor actor, UUID needId, String key, String ifMatch, String json) throws Exception {
        MockHttpServletRequestBuilder request = post("/api/v1/needs/" + needId + "/matching-runs")
                .with(sessions().as(actor)).contentType(MediaType.APPLICATION_JSON).content(json);
        if (key != null) {
            request.header("Idempotency-Key", key);
        }
        if (ifMatch != null) {
            request.header("If-Match", ifMatch);
        }
        return mvc.perform(request).andExpect(Contract.matches());
    }

    private ResultActions run(Actor parent, Need need) throws Exception {
        return run(parent, need.id(), UUID.randomUUID().toString(), "\"2\"", b(need));
    }

    private ResultActions read(Actor actor, UUID runId) throws Exception {
        return mvc.perform(get("/api/v1/matching-runs/" + runId).with(sessions().as(actor))).andExpect(Contract.matches());
    }

    private static List<String> tutorIds(ResultActions result) throws Exception {
        return JsonPath.read(result.andReturn().getResponse().getContentAsString(), "$.candidates[*].tutor.tutorId");
    }

    private static <T> List<T> list(String json, String path) {
        return JsonPath.read(json, path);
    }

    private static String body(ResultActions result) throws Exception {
        return result.andReturn().getResponse().getContentAsString();
    }

    private int runsOf(Need need) {
        return jdbc.sql("select count(*) from matching_runs where need_version_id = ?").param(need.versionId())
                .query(Integer.class).single();
    }

    /** The audit events of the run a response shows, as "type/outcome". */
    private List<String> eventsOf(String body) {
        UUID runId = UUID.fromString(JsonPath.read(body, "$.id"));
        return jdbc.sql("select event_type || '/' || outcome from audit_events where object_id = ? order by created_at")
                .param(runId).query(String.class).list();
    }


    private void vector(Need need) {
        String goal=jdbc.sql("select goal from need_versions where id=?").param(need.versionId()).query(String.class).single();
        String sha=EmbeddingText.build("NEED_VERSION",goal,List.of()).sha();
        jdbc.sql("insert into need_version_embeddings(need_version_id,config_version,content_sha256,embedding) values (?,?,?,'[1,0,0]')")
                .params(need.versionId(),config,sha).update();
    }
    private void vector(Tutor tutor, String vector, boolean fresh) {
        String sha=fresh?EmbeddingText.build("TUTOR_PROFILE",DESCRIPTION,List.of()).sha():"0".repeat(64);
        jdbc.sql("insert into tutor_profile_embeddings(profile_id,config_version,content_sha256,embedding) values (?,?,?,?::vector)")
                .params(tutor.profileId(),config,sha,vector).update();
    }
    private ResultActions semantic(Actor parent, Need need, String key) throws Exception {
        return run(parent,need.id(),key,"\"2\"","{\"mode\":\"S\",\"needVersionId\":\""+need.versionId()+"\"}");
    }
    @Test void CR017_pending_rolls_back_everything_and_same_key_succeeds_with_fresh_vectors() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT);
        LocalDate start=farCycle();
        var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        var tutor=tutor("Synthetic tutor",100000,60,daily(start,18,22,"AVAILABLE"));
        String key=UUID.randomUUID().toString();
        semantic(parent,need,key).andExpect(status().isConflict()).andExpect(header().string("Retry-After","5"))
                .andExpect(jsonPath("$.code").value("EMBEDDING_PENDING"));
        assertThat(runsOf(need)).isZero();
        assertThat(jdbc.sql("select count(*) from command_receipts where actor_id=? and idempotency_key=?")
                .params(parent.accountId(),key).query(Integer.class).single()).isZero();
        vector(need); vector(tutor,"[1,0,0]",true);
        String body=body(semantic(parent,need,key).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.algorithmVersion").value("S-v2"))
                .andExpect(jsonPath("$.excludedMissingVector").value(0))
                .andExpect(jsonPath("$.candidates[0].scores.s").value(1.0))
                .andExpect(jsonPath("$.candidates[0].scores.total").value(.8)));
        assertThat(body(semantic(parent,need,key).andExpect(status().isAccepted()))).isEqualTo(body);
        assertThat(runsOf(need)).isEqualTo(1);
        assertThat(jdbc.sql("select count(*) from matching_events where run_id=?")
                .param(UUID.fromString(JsonPath.read(body,"$.id"))).query(Integer.class).single()).isEqualTo(1);
    }

    @Test void CR017_missing_stale_wrong_config_and_zero_vectors_are_excluded_only_from_S() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT); LocalDate start=farCycle();
        var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        var good=tutor("Good",100000,60,daily(start,18,22,"AVAILABLE"));
        var missing=tutor("Missing",100000,60,daily(start,18,22,"AVAILABLE"));
        var stale=tutor("Stale",100000,60,daily(start,18,22,"AVAILABLE"));
        var zero=tutor("Zero",100000,60,daily(start,18,22,"AVAILABLE"));
        var wrong=tutor("Wrong config",100000,60,daily(start,18,22,"AVAILABLE"));
        vector(need); vector(good,"[0,1,0]",true); vector(stale,"[1,0,0]",false); vector(zero,"[0,0,0]",true);
        String other="other-"+UUID.randomUUID();
        jdbc.sql("insert into embedding_configs(version,model,dimensions) values (?,'test',3)").param(other).update();
        jdbc.sql("insert into tutor_profile_embeddings(profile_id,config_version,content_sha256,embedding) values (?,?,?,'[1,0,0]')")
                .params(wrong.profileId(),other,EmbeddingText.build("TUTOR_PROFILE",DESCRIPTION,List.of()).sha()).update();
        var result=semantic(parent,need,UUID.randomUUID().toString()).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.excludedMissingVector").value(4))
                .andExpect(jsonPath("$.candidates[0].scores.s").value(.5));
        assertThat(tutorIds(result)).containsExactly(good.id().toString());
        assertThat(tutorIds(run(parent,need).andExpect(status().isAccepted())))
                .containsExactlyInAnyOrder(good.id().toString(),missing.id().toString(),stale.id().toString(),zero.id().toString(),wrong.id().toString());
    }

    private void ward(String code, Double lat, Double lon) {
        jdbc.sql("insert into admin_divisions(code,name,level,catalog_version) values ('98','Synthetic province','PROVINCE','test') on conflict do nothing").update();
        jdbc.sql("""
                insert into admin_divisions(code,name,level,province_code,catalog_version,latitude,longitude)
                values (?,'Synthetic ward','WARD','98','test',?,?) on conflict(code) do update
                set latitude=excluded.latitude,longitude=excluded.longitude
                """).params(code,lat,lon).update();
    }
    private void mode(Tutor tutor, String mode, String area, String base) {
        jdbc.sql("""
                update tutor_profiles set teaching_mode=?,base_ward_code=?,teaching_area_kind=?,
                radius_km=10,teaching_division_codes=array['98']::text[] where id=?
                """).params(mode,base,area,tutor.profileId()).update();
    }
    @Test void CR017_every_cell_of_teaching_mode_matrix_and_BOTH_uses_online_formula() throws Exception {
        ward("98001",10.0,106.0); ward("98002",10.01,106.0);
        for (String needMode:List.of("ONLINE","IN_PERSON","BOTH")) {
            Actor parent=newActor(Actor.Role.PARENT); LocalDate start=farCycle();
            var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
            jdbc.sql("update need_versions set teaching_mode=?,ward_code='98001' where id=?").params(needMode,need.versionId()).update();
            var online=tutor("Online",100000,60,daily(start,18,22,"AVAILABLE"));
            var person=tutor("In person",100000,60,daily(start,18,22,"AVAILABLE"));
            var both=tutor("Both",100000,60,daily(start,18,22,"AVAILABLE"));
            mode(person,"IN_PERSON","RADIUS","98002"); mode(both,"BOTH","LIST","98002");
            var result=run(parent,need).andExpect(status().isAccepted());
            List<String> expected=new ArrayList<>();
            if (!needMode.equals("IN_PERSON")) expected.add(online.id().toString());
            if (!needMode.equals("ONLINE")) expected.add(person.id().toString());
            expected.add(both.id().toString());
            assertThat(tutorIds(result)).containsExactlyInAnyOrderElementsOf(expected);
            if (!needMode.equals("IN_PERSON")) {
                assertThat(MatchingV2HttpTest.<Double>list(body(result),"$.candidates[*].scores.total")).containsOnly(.65);
                assertThat(MatchingV2HttpTest.<Object>list(body(result),"$.candidates[*].scores.d")).containsOnlyNulls();
            }
        }
    }

    @Test void CR017_radius_list_province_missing_coordinates_and_distance_are_hard_filters() throws Exception {
        ward("98001",10.0,106.0); ward("98002",10.01,106.0); ward("98003",12.0,106.0); ward("98004",null,null);
        Actor parent=newActor(Actor.Role.PARENT); LocalDate start=farCycle();
        var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        jdbc.sql("update need_versions set teaching_mode='IN_PERSON',ward_code='98001' where id=?").param(need.versionId()).update();
        var near=tutor("Near",100000,60,daily(start,18,22,"AVAILABLE")); mode(near,"IN_PERSON","RADIUS","98002");
        var far=tutor("Far",100000,60,daily(start,18,22,"AVAILABLE")); mode(far,"IN_PERSON","RADIUS","98003");
        var unknown=tutor("Unknown",100000,60,daily(start,18,22,"AVAILABLE")); mode(unknown,"IN_PERSON","RADIUS","98004");
        var province=tutor("Province",100000,60,daily(start,18,22,"AVAILABLE")); mode(province,"IN_PERSON","LIST","98003");
        var wrong=tutor("Wrong list",100000,60,daily(start,18,22,"AVAILABLE")); mode(wrong,"IN_PERSON","LIST","98002");
        jdbc.sql("update tutor_profiles set teaching_division_codes=array['01']::text[] where id=?").param(wrong.profileId()).update();
        var result=run(parent,need).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.candidates[0].distanceKm").value(1.1))
                .andExpect(jsonPath("$.candidates[0].scores.d").value(.888805));
        assertThat(tutorIds(result)).containsExactly(near.id().toString(),province.id().toString());
        assertThat(body(result)).contains("ước lượng").doesNotContain("baseWardCode","wardCode","genderSelfDeclared","% phù hợp");
        jdbc.sql("update admin_divisions set latitude=null,longitude=null where code='98001'").update();
        assertThat(tutorIds(run(parent,need).andExpect(status().isAccepted()))).isEmpty();
    }

    @Test void CR017_D8_and_available_until_and_hide_are_scoped_and_receipted() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT), other=newActor(Actor.Role.PARENT);
        LocalDate start=farCycle(); var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        var good=tutor("Good",100000,60,daily(start,18,22,"AVAILABLE"));
        var stale=tutor("Old",100000,60,daily(start,18,22,"AVAILABLE"));
        var missing=tutor("Unconfirmed",100000,60,daily(start,18,22,"AVAILABLE"));
        var until=tutor("Ends early",100000,60,daily(start,18,22,"AVAILABLE"));
        jdbc.sql("update calendars set confirmed_at=now()-interval '31 days' where id=?").param(stale.calendarId()).update();
        jdbc.sql("update calendars set confirmed_at=null where id=?").param(missing.calendarId()).update();
        jdbc.sql("update tutor_profiles set available_until=? where id=?").params(start.plusDays(26),until.profileId()).update();
        assertThat(tutorIds(run(parent,need).andExpect(status().isAccepted()))).containsExactly(good.id().toString());
        String key=UUID.randomUUID().toString();
        hide(other,need,good,key).andExpect(status().isNotFound());
        hide(newActor(Actor.Role.TUTOR),need,good,key).andExpect(status().isForbidden());
        String operation=hide(parent,need,good,key).andExpect(status().isNoContent()).andReturn().getResponse().getHeader("X-Operation-Id");
        hide(parent,need,good,key).andExpect(status().isNoContent()).andExpect(header().string("X-Operation-Id",operation));
        hide(parent,need,good,UUID.randomUUID().toString()).andExpect(status().isNoContent());
        assertThat(tutorIds(run(parent,need).andExpect(status().isAccepted()))).isEmpty();
        assertThat(jdbc.sql("select count(*) from need_hidden_tutors where need_id=?").param(need.id()).query(Integer.class).single()).isEqualTo(1);
        var another=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        assertThat(tutorIds(run(parent,another).andExpect(status().isAccepted()))).containsExactly(good.id().toString());
        mvc.perform(post("/api/v1/needs/"+need.id()+"/hidden-tutors").with(sessions().as(parent))
                .contentType(MediaType.APPLICATION_JSON).content("{\"tutorId\":\""+good.id()+"\"}"))
                .andExpect(status().isBadRequest()).andExpect(Contract.matches());
    }
    private ResultActions hide(Actor actor, Need need, Tutor tutor, String key) throws Exception {
        return mvc.perform(post("/api/v1/needs/"+need.id()+"/hidden-tutors").with(sessions().as(actor))
                .header("Idempotency-Key",key).contentType(MediaType.APPLICATION_JSON)
                .content("{\"tutorId\":\""+tutor.id()+"\"}")).andExpect(Contract.matches());
    }

    private UUID historical(Actor parent, UUID student, Tutor tutor, String state) {
        var fx=new OfferFixture(jdbc,tx);
        var old=fx.need(new OfferFixture.Student(student,parent.accountId()));
        UUID offer=fx.offer(old,new OfferFixture.Tutor(tutor.id(),tutor.profileId()));
        jdbc.sql("update class_offers set state='ACCEPTED',concluded_at=now() where id=?").param(offer).update();
        UUID id=UUID.randomUUID();
        jdbc.sql("""
                insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,
                  duration_minutes,price_vnd_session,ended_at) values (?,?,?,?,?,?,90,150000,?)
                """).params(id,old.id(),offer,student,tutor.id(),state,state.equals("ENDED")?OffsetDateTime.now(ZoneOffset.UTC):null).update();
        return id;
    }

    @Test void CR017_E5_appends_at_most_three_previous_tutors_without_changing_top_five() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT); LocalDate start=farCycle();
        var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        List<String> top=new ArrayList<>(), previous=new ArrayList<>();
        for (int i=0;i<5;i++) top.add(tutor("New tutor",100000,60,daily(start,18,22,"AVAILABLE")).id().toString());
        for (int i=0;i<4;i++) {
            var tutor=tutor("Previous tutor",100000,0,daily(start,18,22,"AVAILABLE"));
            historical(parent,need.studentId(),tutor,"ENDED");
            previous.add(tutor.id().toString());
        }
        top.sort(String::compareTo); previous.sort(String::compareTo);
        var result=run(parent,need).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.candidates.length()").value(8))
                .andExpect(jsonPath("$.candidates[5].rank").value(6))
                .andExpect(jsonPath("$.candidates[7].rank").value(8));
        List<String> actual=tutorIds(result);
        assertThat(actual.subList(0,5)).containsExactlyElementsOf(top);
        assertThat(actual.subList(5,8)).containsExactlyElementsOf(previous.subList(0,3));
        assertThat(MatchingV2HttpTest.<Boolean>list(body(result),"$.candidates[*].pinnedPrevious"))
                .containsExactly(false,false,false,false,false,true,true,true);
        assertThat(MatchingV2HttpTest.<String>list(body(result),"$.candidates[5:8].history")).containsOnly("THIS_STUDENT");
        UUID run=UUID.fromString(JsonPath.read(body(result),"$.id"));
        assertThat(body(read(parent,run).andExpect(status().isOk()))).isEqualTo(body(result));
    }

    @Test void CR017_E2_rejected_and_B10_capacity_and_B12_boundary() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT); LocalDate start=farCycle();
        var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        var capacity=tutor("Full",100000,60,daily(start,18,22,"AVAILABLE"));
        historical(parent,need.studentId(),capacity,"WAITING");
        jdbc.sql("update tutor_profiles set max_active_classes=1 where id=?").param(capacity.profileId()).update();
        var rejected=tutor("Rejected",100000,60,daily(start,18,22,"AVAILABLE"));
        var fx=new OfferFixture(jdbc,tx);
        UUID offer=fx.offer(new OfferFixture.Need(need.id(),need.versionId(),new OfferFixture.Student(need.studentId(),parent.accountId())),
                new OfferFixture.Tutor(rejected.id(),rejected.profileId()));
        jdbc.sql("update class_offers set state='REJECTED',concluded_at=now() where id=?").param(offer).update();
        var good=tutor("Boundary",100000,60,daily(start,18,22,"AVAILABLE"));
        jdbc.sql("update tutor_profiles set available_until=? where id=?").params(start.plusDays(27),good.profileId()).update();
        assertThat(tutorIds(run(parent,need).andExpect(status().isAccepted()))).containsExactly(good.id().toString());
    }

    @Test void CR017_sibling_reason_is_private_and_response_time_requires_five_answers_and_snapshot_stays_fixed() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT); LocalDate start=farCycle();
        var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        var tutor=tutor("Tutor",100000,60,daily(start,18,22,"AVAILABLE"));
        UUID sibling=studentOf(parent);
        jdbc.sql("update students set display_name='Private sibling name' where id=?").param(sibling).update();
        calendar("STUDENT",sibling,daily(start,18,22,"AVAILABLE"));
        historical(parent,sibling,tutor,"ENDED");
        for (int i=0;i<3;i++) historical(parent,sibling,tutor,"ENDED");
        String before=body(run(parent,need).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.candidates[0].history").value("SIBLING"))
                .andExpect(jsonPath("$.candidates[0].responseTimeHours").doesNotExist()));
        assertThat(before).contains("Đã dạy con khác của bạn").doesNotContain("Private sibling name");
        historical(parent,sibling,tutor,"ENDED");
        var latest=run(parent,need).andExpect(status().isAccepted())
                .andExpect(jsonPath("$.candidates[0].responseTimeHours").value(1.0));
        assertThat(MatchingV2HttpTest.<String>list(body(latest),"$.candidates[0].reasonItems[*].text"))
                .containsExactlyElementsOf(MatchingV2HttpTest.<String>list(body(latest),"$.candidates[0].reasons"));
        UUID run=UUID.fromString(JsonPath.read(before,"$.id"));
        assertThat(body(read(parent,run).andExpect(status().isOk()))).isEqualTo(before);
    }

    @Autowired com.tutorbridge.classes.api.MatchingEvents matchingEvents;
    @Test void CR017_events_are_idempotent_private_and_distribution_has_keyset_pages() throws Exception {
        Actor parent=newActor(Actor.Role.PARENT); LocalDate start=farCycle();
        var need=need(parent,start,200000,60,1,daily(start,18,22,"AVAILABLE"));
        var tutor=tutor("Tutor",100000,60,daily(start,18,22,"AVAILABLE"));
        var response=run(parent,need).andExpect(status().isAccepted());
        UUID run=UUID.fromString(JsonPath.read(body(response),"$.id"));
        UUID event=UUID.randomUUID();
        org.assertj.core.api.Assertions.assertThatThrownBy(()->matchingEvents.profileViewed(newActor(Actor.Role.PARENT),run,tutor.id(),event))
                .isInstanceOf(com.tutorbridge.platform.api.ApiException.class);
        matchingEvents.profileViewed(parent,run,tutor.id(),event);
        matchingEvents.profileViewed(parent,run,tutor.id(),event);
        var rows=matchingEvents.distribution(Instant.now().minusSeconds(60),Instant.now().plusSeconds(60),null,200);
        assertThat(rows.stream().filter(r->r.tutorId().equals(tutor.id())).findFirst().orElseThrow())
                .isEqualTo(new com.tutorbridge.classes.api.MatchingEvents.Distribution(tutor.id(),1,1,0));
        assertThat(matchingEvents.distribution(Instant.now().minusSeconds(60),Instant.now().plusSeconds(60),tutor.id(),200))
                .allSatisfy(r->assertThat(r.tutorId().toString()).isGreaterThan(tutor.id().toString()));
    }
}
