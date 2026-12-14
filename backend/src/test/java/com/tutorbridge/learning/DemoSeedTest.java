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
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

// The test JVM shares PostgreSQL: overdue demo logs must not leak into reminder tests.
@Transactional
class DemoSeedTest extends HttpTest {
    @Autowired TransactionTemplate tx;
    @Autowired Clock clock;
    @Autowired com.tutorbridge.classes.api.ClassAccess classAccess;
    @Autowired AccountSecrets secrets;
    @Autowired PasswordHasher hasher;
    @Test void S4_5_seed_has_open_need_pending_offer_upcoming_and_awaiting_parent() throws Exception {
        byte[] secret=new byte[20]; new java.security.SecureRandom().nextBytes(secret);
        var identity=new IdentityDemoSeed(jdbc,secrets,hasher,clock,UUID.randomUUID().toString(),
                com.tutorbridge.identity.internal.Totp.base32(secret));
        var classes=new ClassesDemoSeed(jdbc,clock);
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
        new ClassesDemoSeed(jdbc,later).seed(); learning.seed();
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
        var identity=new IdentityDemoSeed(jdbc,secrets,hasher,clock,password,base32);
        var classes=new ClassesDemoSeed(jdbc,clock);
        var learning=new LearningDemoSeed(jdbc,clock,classAccess);
        tx.executeWithoutResult(s->identity.seed());
        tx.executeWithoutResult(s->classes.seed());
        tx.executeWithoutResult(s->learning.seed());
        String hash=jdbc.sql("select password_hash from account_credentials where account_id=?").param(IdentityDemoSeed.id("PH-A")).query(String.class).single();
        String enrollment=jdbc.sql("select secret_handle from admin_mfa_enrollments where account_id=?").param(IdentityDemoSeed.id("QT-HT")).query(String.class).single();
        var another=new IdentityDemoSeed(jdbc,secrets,hasher,clock,UUID.randomUUID().toString(),base32);
        tx.executeWithoutResult(s->another.seed());
        tx.executeWithoutResult(s->classes.seed());
        tx.executeWithoutResult(s->learning.seed());
        assertThat(hasher.matches(password,hash)).isTrue();
        assertThat(jdbc.sql("select password_hash from account_credentials where account_id=?").param(IdentityDemoSeed.id("PH-A")).query(String.class).single()).isEqualTo(hash);
        assertThat(jdbc.sql("select secret_handle from admin_mfa_enrollments where account_id=?").param(IdentityDemoSeed.id("QT-HT")).query(String.class).single()).isEqualTo(enrollment);
        assertThat(jdbc.sql("select count(*) from lesson_sessions where class_id=?").param(IdentityDemoSeed.id("L1")).query(Integer.class).single()).isEqualTo(8);
        assertThat(jdbc.sql("select result_state from lesson_log_heads where class_id=? order by result_state").param(IdentityDemoSeed.id("L1")).query(String.class).list())
                .containsExactlyInAnyOrder("COMPLETED","ABSENT","DISPUTED","AWAITING_PARENT","AWAITING_TUTOR");
        for (String key:java.util.List.of("QT-HT","QT-HT2","QT-QL","QT-RT","QT-KT","QT-XM")) {
            assertThat(jdbc.sql("select count(*) from admin_assignments where account_id=?").param(IdentityDemoSeed.id(key)).query(Integer.class).single()).isEqualTo(1);
        }
        for (String key:java.util.List.of("PH-A","PH-B","GS-1","GS-2")) {
            var actor=new Actor(IdentityDemoSeed.id(key),key.startsWith("PH") ? Actor.Role.PARENT : Actor.Role.TUTOR,UUID.randomUUID());
            mvc.perform(get("/api/v1/classes/"+IdentityDemoSeed.id("L1")).with(sessions().as(actor)))
                    .andExpect(status().is(key.equals("PH-A") || key.equals("GS-1") ? 200 : 404)).andExpect(Contract.matches());
        }
    }
}
