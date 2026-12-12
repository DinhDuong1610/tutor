package com.tutorbridge.classes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.awaitility.Awaitility.await;

import com.jayway.jsonpath.JsonPath;
import com.tutorbridge.Contract;
import com.tutorbridge.IntegrationTest;
import com.tutorbridge.PostgresTestSupport;
import com.tutorbridge.TutorBridgeApplication;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.identity.internal.AccountSecrets;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.sql.DriverManager;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.stream.Stream;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.WebApplicationType;
import org.springframework.boot.builder.SpringApplicationBuilder;
import org.springframework.boot.web.server.context.WebServerApplicationContext;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.transaction.support.TransactionTemplate;

/** AT09: real HTTP, separate pools, and observed PostgreSQL lock waits before releasing the race. */
class At09TwoApiInstancesHttpTest extends IntegrationTest {
    private static final List<ConfigurableApplicationContext> INSTANCES = new ArrayList<>();
    private static final HttpClient HTTP = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).build();
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;

    @BeforeEach void startInstances() {
        while (INSTANCES.size()<2) {
            INSTANCES.add(new SpringApplicationBuilder(TutorBridgeApplication.class).web(WebApplicationType.SERVLET)
                    .run(Stream.concat(Stream.of("--server.port=0", "--spring.datasource.url="+PostgresTestSupport.jdbcUrl(),
                            "--spring.datasource.password="+PostgresTestSupport.APP_PASSWORD,"--spring.flyway.enabled=false"),
                            identityProperties().entrySet().stream().map(e->"--"+e.getKey()+"="+e.getValue())).toArray(String[]::new)));
        }
    }
    @AfterAll static void stopInstances() { INSTANCES.forEach(ConfigurableApplicationContext::close); INSTANCES.clear(); }

    @Test void AT09_AC_UC08_01_two_classes_compete_for_tutor_or_student_and_loser_keeps_both_old_bookings() throws Exception {
        for (boolean shareTutor : new boolean[]{true,false}) {
            OfferFixture f=new OfferFixture(jdbc,tx);
            var student=f.student(); var tutor=f.tutor();
            var secondStudent=shareTutor?f.student():student;
            var secondTutor=shareTutor?tutor:f.tutor();
            UUID c1=accept.accept(tutor.id(),f.offer(f.need(student),tutor,f.sessionStart(18,0)),1,UUID.randomUUID().toString()).id();
            UUID c2=accept.accept(secondTutor.id(),f.offer(f.need(secondStudent),secondTutor,f.sessionStart(20,0)),1,UUID.randomUUID().toString()).id();
            UUID s1=firstSession(c1),s2=firstSession(c2);
            Instant target=f.sessionStart(22,0).toInstant();
            UUID r1=propose(0,signIn(student.parentId()),"/api/v1/classes/"+c1+"/schedule-change-requests",s1,target);
            UUID r2=propose(1,signIn(secondStudent.parentId()),"/api/v1/classes/"+c2+"/schedule-change-requests",s2,target);
            String p1="/api/v1/schedule-change-requests/"+r1+"/accept",p2="/api/v1/schedule-change-requests/"+r2+"/accept";
            String t1=signIn(tutor.id()),t2=signIn(secondTutor.id());
            try (var executor=Executors.newFixedThreadPool(2);
                    var gate=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
                gate.setAutoCommit(false);
                try (var hold=gate.prepareStatement("select pg_advisory_xact_lock(hashtextextended(?,0))")) {
                    hold.setString(1,shareTutor?"TUTOR:"+tutor.id():"STUDENT:"+student.id()); hold.execute();
                }
                int before=waiting();
                var a=CompletableFuture.supplyAsync(()->accept(0,t1,p1),executor);
                var b=CompletableFuture.supplyAsync(()->accept(1,t2,p2),executor);
                await().atMost(Duration.ofSeconds(4)).pollInterval(Duration.ofMillis(10)).until(()->waiting()>=before+2);
                assertThat(a).isNotDone(); assertThat(b).isNotDone(); gate.commit();
                var ar=a.get(20,TimeUnit.SECONDS); var br=b.get(20,TimeUnit.SECONDS);
                Contract.assertMatches("POST",p1,ar); Contract.assertMatches("POST",p2,br);
                assertThat(List.of(ar.statusCode(),br.statusCode())).containsExactlyInAnyOrder(200,409);
                var loser=ar.statusCode()==409?ar:br;
                assertThat(loser.body()).contains("\"code\":\"SCHEDULE_CONFLICT\"");
                UUID lostSession=ar.statusCode()==409?s1:s2;
                Instant old=f.sessionStart(ar.statusCode()==409?18:20,0).toInstant();
                assertThat(count("select count(*) from resource_bookings where session_id=? and active and lower(during)=?",
                        lostSession,java.sql.Timestamp.from(old))).isEqualTo(2);
                assertThat(count("select count(*) from session_schedule_history where session_id in (?,?)",s1,s2)).isEqualTo(1);
            }
        }
    }

    private UUID firstSession(UUID classId) {
        return jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal limit 1").param(classId).query(UUID.class).single();
    }

    @Test void AT09_AC_UC08_01_competing_changes_on_two_instances_apply_one_revision_only() throws Exception {
        OfferFixture f=new OfferFixture(jdbc,tx);
        var need=f.need(f.student()); var tutor=f.tutor();
        UUID classId=accept.accept(tutor.id(),f.offer(need,tutor),1,UUID.randomUUID().toString()).id();
        UUID session=jdbc.sql("select id from lesson_sessions where class_id=? order by ordinal limit 1")
                .param(classId).query(UUID.class).single();
        Instant old=jdbc.sql("select lower(during) from lesson_sessions where id=?").param(session).query(Instant.class).single();
        String parentToken=signIn(need.student().parentId()), tutorToken=signIn(tutor.id());
        String root="/api/v1/classes/"+classId+"/schedule-change-requests";
        UUID first=propose(0,parentToken,root,session,old.plusSeconds(7200));
        UUID second=propose(1,tutorToken,root,session,old.plusSeconds(10800));
        String firstPath="/api/v1/schedule-change-requests/"+first+"/accept";
        String secondPath="/api/v1/schedule-change-requests/"+second+"/accept";
        CompletableFuture<HttpResponse<String>> a,b;
        try (var executor=Executors.newFixedThreadPool(2);
                var gate=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            gate.setAutoCommit(false);
            try (var hold=gate.prepareStatement("select 1 from classes where id=? for update")) {
                hold.setObject(1,classId); hold.execute();
            }
            int before=waiting();
            a=CompletableFuture.supplyAsync(()->accept(0,tutorToken,firstPath),executor);
            b=CompletableFuture.supplyAsync(()->accept(1,parentToken,secondPath),executor);
            await().atMost(Duration.ofSeconds(4)).pollInterval(Duration.ofMillis(10)).until(()->waiting()>=before+2);
            assertThat(a).isNotDone(); assertThat(b).isNotDone(); gate.commit();
            HttpResponse<String> ar=a.get(20,TimeUnit.SECONDS),br=b.get(20,TimeUnit.SECONDS);
            Contract.assertMatches("POST",firstPath,ar); Contract.assertMatches("POST",secondPath,br);
            assertThat(List.of(ar.statusCode(),br.statusCode())).containsExactlyInAnyOrder(200,412);
            assertThat(count("select count(*) from schedule_change_requests where id in (?,?) and state='APPLIED'",first,second)).isEqualTo(1);
            assertThat(count("select count(*) from schedule_change_requests where id in (?,?) and state='NOT_APPLICABLE'",first,second)).isEqualTo(1);
            assertThat(count("select count(*) from session_schedule_history where session_id=?",session)).isEqualTo(1);
            assertThat(count("select count(*) from lesson_sessions where id=? and revision=2",session)).isEqualTo(1);
            assertThat(count("""
                    select count(*) from resource_bookings b join lesson_sessions s on s.id=b.session_id
                    where s.id=? and b.active and b.during=s.during
                    """,session)).isEqualTo(2);
            // The successful receipt survives an instance restart; replay does not move the session again.
            int winner=ar.statusCode()==200?0:1;
            String token=winner==0?tutorToken:parentToken, path=winner==0?firstPath:secondPath;
            String key=winner==0?first.toString():second.toString();
            INSTANCES.get(winner).close(); INSTANCES.remove(winner); startInstances();
            var replay=send(1,token,path,"{\"acceptUnchanged\":true}",key);
            Contract.assertMatches("POST",path,replay);
            assertThat(replay.statusCode()).isEqualTo(200);
            assertThat(count("select count(*) from session_schedule_history where session_id=?",session)).isEqualTo(1);
        }
    }

    @Test void AC_UC08_02_03_duplicate_cancel_and_end_on_two_instances_commit_once() throws Exception {
        for (boolean end:List.of(false,true)) {
            OfferFixture f=new OfferFixture(jdbc,tx);
            var need=f.need(f.student()); var tutor=f.tutor();
            UUID classId=accept.accept(tutor.id(),f.offer(need,tutor),1,UUID.randomUUID().toString()).id();
            UUID session=firstSession(classId);
            String path=end ? "/api/v1/classes/"+classId+"/end" : "/api/v1/sessions/"+session+"/cancel";
            String parentToken=signIn(need.student().parentId()), tutorToken=signIn(tutor.id());
            String firstKey=UUID.randomUUID().toString(),secondKey=UUID.randomUUID().toString();
            String body="{\"reason\":\"Synthetic agreed end reason\"}";
            try (var executor=Executors.newFixedThreadPool(2);
                    var gate=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
                gate.setAutoCommit(false);
                try(var hold=gate.prepareStatement("select 1 from classes where id=? for update")) { hold.setObject(1,classId); hold.execute(); }
                int before=waiting();
                var a=CompletableFuture.supplyAsync(()->lifecycle(0,parentToken,path,body,firstKey),executor);
                var b=CompletableFuture.supplyAsync(()->lifecycle(1,tutorToken,path,body,secondKey),executor);
                await().atMost(Duration.ofSeconds(4)).pollInterval(Duration.ofMillis(10)).until(()->waiting()>=before+2);
                assertThat(a).isNotDone(); assertThat(b).isNotDone(); gate.commit();
                var ar=a.get(20,TimeUnit.SECONDS); var br=b.get(20,TimeUnit.SECONDS);
                Contract.assertMatches("POST",path,ar); Contract.assertMatches("POST",path,br);
                assertThat(List.of(ar.statusCode(),br.statusCode())).containsExactlyInAnyOrder(200,412);
                UUID target=end ? classId : session;
                String event=end ? "CLASS_ENDED" : "SESSION_CANCELLED";
                assertThat(count("select count(*) from outbox_events where aggregate_id=? and event_type=?",target,event)).isEqualTo(1);
                assertThat(count("select count(*) from resource_bookings where session_id=? and active",session)).isZero();
                int winner=ar.statusCode()==200 ? 0 : 1;
                String key=winner==0 ? firstKey : secondKey,token=winner==0 ? parentToken : tutorToken;
                INSTANCES.get(winner).close(); INSTANCES.remove(winner); startInstances();
                var replay=send(1,token,path,body,key);
                Contract.assertMatches("POST",path,replay); assertThat(replay.statusCode()).isEqualTo(200);
                assertThat(count("select count(*) from outbox_events where aggregate_id=? and event_type=?",target,event)).isEqualTo(1);
            }
        }
    }
    private HttpResponse<String> lifecycle(int instance,String token,String path,String body,String key) {
        try { return send(instance,token,path,body,key); }
        catch(Exception e) { throw new IllegalStateException(e); }
    }

    @Test void AC_UC04_04_concurrent_goal_approvals_on_two_instances_activate_one_exact_version() throws Exception {
        OfferFixture f=new OfferFixture(jdbc,tx); var need=f.need(f.student()); var tutor=f.tutor();
        UUID classId=accept.accept(tutor.id(),f.offer(need,tutor),1,UUID.randomUUID().toString()).id();
        String parent=signIn(need.student().parentId()),teacher=signIn(tutor.id());
        String root="/api/v1/classes/"+classId+"/goal-versions",proposal="{\"goal\":\"Synthetic algebra goal before the next examination\"}";
        var first=sendVersion(0,parent,root,proposal,UUID.randomUUID().toString(),1);
        var second=sendVersion(1,parent,root,proposal,UUID.randomUUID().toString(),2);
        Contract.assertMatches("POST",root,first); Contract.assertMatches("POST",root,second);
        assertThat(first.statusCode()).isEqualTo(201); assertThat(second.statusCode()).isEqualTo(201);
        String aPath=root+"/"+JsonPath.read(first.body(),"$.id")+"/decision",bPath=root+"/"+JsonPath.read(second.body(),"$.id")+"/decision";
        try(var executor=Executors.newFixedThreadPool(2);
                var gate=DriverManager.getConnection(PostgresTestSupport.jdbcUrl(),"tutorbridge_app",PostgresTestSupport.APP_PASSWORD)) {
            gate.setAutoCommit(false);
            try(var hold=gate.prepareStatement("select 1 from classes where id=? for update")) { hold.setObject(1,classId); hold.execute(); }
            int before=waiting();
            var a=CompletableFuture.supplyAsync(()->goalDecision(0,teacher,aPath),executor);
            var b=CompletableFuture.supplyAsync(()->goalDecision(1,teacher,bPath),executor);
            await().atMost(Duration.ofSeconds(4)).pollInterval(Duration.ofMillis(10)).until(()->waiting()>=before+2);
            assertThat(a).isNotDone(); assertThat(b).isNotDone(); gate.commit();
            var ar=a.get(20,TimeUnit.SECONDS); var br=b.get(20,TimeUnit.SECONDS);
            Contract.assertMatches("POST",aPath,ar); Contract.assertMatches("POST",bPath,br);
            assertThat(List.of(ar.statusCode(),br.statusCode())).containsExactlyInAnyOrder(200,412);
            assertThat(count("select count(*) from class_goal_versions where class_id=? and status='EFFECTIVE' and version>1",classId)).isEqualTo(1);
            assertThat(count("select count(*) from class_goal_versions where class_id=? and status='PROPOSED'",classId)).isEqualTo(1);
            assertThat(count("select count(*) from classes where id=? and revision=4",classId)).isEqualTo(1);
        }
    }
    private HttpResponse<String> goalDecision(int instance,String token,String path) {
        try { return sendVersion(instance,token,path,"{\"decision\":\"APPROVE\"}",UUID.randomUUID().toString(),3); }
        catch(Exception e) { throw new IllegalStateException(e); }
    }

    private UUID propose(int instance,String token,String path,UUID session,Instant start) throws Exception {
        String body="""
                {"kind":"RESCHEDULE","originalSessionId":"%s","originalSessionRevision":1,
                 "proposedDuring":{"start":"%s","end":"%s"},"reason":"Đổi giờ học"}
                """.formatted(session,start,start.plusSeconds(5400));
        var response=send(instance,token,path,body,UUID.randomUUID().toString());
        Contract.assertMatches("POST",path,response); assertThat(response.statusCode()).isEqualTo(201);
        return UUID.fromString(JsonPath.read(response.body(),"$.id"));
    }
    private HttpResponse<String> accept(int instance,String token,String path) {
        try {
            String id=path.substring("/api/v1/schedule-change-requests/".length(),path.lastIndexOf('/'));
            return send(instance,token,path,"{\"acceptUnchanged\":true}",id);
        } catch (Exception e) { throw new IllegalStateException(e); }
    }
    private HttpResponse<String> send(int instance,String token,String path,String body,String key) throws Exception {
        return sendVersion(instance,token,path,body,key,1);
    }
    private HttpResponse<String> sendVersion(int instance,String token,String path,String body,String key,long version) throws Exception {
        int port=((WebServerApplicationContext)INSTANCES.get(instance)).getWebServer().getPort();
        var request=HttpRequest.newBuilder(URI.create("http://127.0.0.1:"+port+path)).timeout(Duration.ofSeconds(20))
                .header("Authorization","Bearer "+token).header("Content-Type","application/json")
                .header("Idempotency-Key",key).header("If-Match","\""+version+"\"").POST(HttpRequest.BodyPublishers.ofString(body)).build();
        return HTTP.send(request,HttpResponse.BodyHandlers.ofString());
    }
    private String signIn(UUID accountId) {
        String token=UUID.randomUUID()+"-"+UUID.randomUUID();
        jdbc.sql("""
                insert into auth_sessions(id,account_id,token_digest,expires_at,device_label,created_at,last_seen_at)
                values (?,?,?,now()+interval '1 day','AT09',now()-interval '1 minute',now()-interval '1 minute')
                """).params(UUID.randomUUID(),accountId,AccountSecrets.linkTokenDigest(token)).update();
        return token;
    }
    private int waiting() { return count("select count(*) from pg_stat_activity where wait_event_type='Lock'"); }
    private int count(String sql,Object...params) { return jdbc.sql(sql).params(params).query(Integer.class).single(); }
}
