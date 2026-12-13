package com.tutorbridge.privacy;
import static org.assertj.core.api.Assertions.*;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.context.support.GenericApplicationContext;
import org.springframework.core.env.MapPropertySource;
class ErasureTestBootstrapTest {
    @Test void test_bootstrap_never_uses_a_developer_ledger_or_key() {
        try(var context=new GenericApplicationContext()) {
            String developerKey=ErasureLedgerTest.key();
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("systemEnvironment",
                    Map.of("TB_ERASURE_LEDGER_KEY",developerKey,"tutorbridge.privacy.erasure-ledger-dir","developer-ledger")));
            ErasureTestApplicationInitializer.configure(context);
            String key=context.getEnvironment().getProperty("TB_ERASURE_LEDGER_KEY");
            assertThat(key).isNotEqualTo(developerKey);
            assertThat(java.util.Base64.getDecoder().decode(key)).hasSize(32);
            assertThat(context.getEnvironment().getProperty("tutorbridge.privacy.erasure-ledger-dir")).doesNotContain("developer-ledger");
            ErasureTestApplicationInitializer.configure(context);
            assertThat(context.getEnvironment().getProperty("TB_ERASURE_LEDGER_KEY")).isEqualTo(key);
        }
    }
    @Test void explicit_cli_missing_key_scenarios_still_fail_closed() {
        try(var context=new GenericApplicationContext()) {
            context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("commandLineArgs",Map.of("TB_ERASURE_LEDGER_KEY","")));
            ErasureTestApplicationInitializer.configure(context);
            assertThat(context.getEnvironment().getProperty("TB_ERASURE_LEDGER_KEY")).isEmpty();
            assertThat(context.getEnvironment().getPropertySources().contains("private-test-erasure-ledger")).isFalse();
        }
    }
}
