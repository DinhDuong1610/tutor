package com.tutorbridge.learning;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import com.tutorbridge.HttpTest;
import com.tutorbridge.Contract;
import com.tutorbridge.classes.internal.ClassesDemoSeed;
import com.tutorbridge.identity.internal.IdentityDemoSeed;
import com.tutorbridge.identity.internal.AccountSecrets;
import com.tutorbridge.identity.internal.PasswordHasher;
import com.tutorbridge.learning.internal.LearningDemoSeed;
import com.tutorbridge.platform.api.Actor;
import java.time.Clock;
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
