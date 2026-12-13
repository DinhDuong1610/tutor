package com.tutorbridge.privacy;

import java.util.List;
import java.util.Map;
import org.springframework.core.env.MapPropertySource;
import org.springframework.test.context.ContextConfigurationAttributes;
import org.springframework.test.context.ContextCustomizer;
import org.springframework.test.context.ContextCustomizerFactory;

/** A private, random ledger for every Spring test context, independent of developer secrets. */
public class ErasureTestContextFactory implements ContextCustomizerFactory {
    @Override public ContextCustomizer createContextCustomizer(Class<?> testClass, List<ContextConfigurationAttributes> attributes) {
        return new LedgerContext();
    }
    private record LedgerContext() implements ContextCustomizer {
        @Override public void customizeContext(org.springframework.context.ConfigurableApplicationContext context,
                org.springframework.test.context.MergedContextConfiguration configuration) {
            byte[] key=new byte[32]; new java.security.SecureRandom().nextBytes(key);
            try {
                var root=java.nio.file.Files.createDirectories(java.nio.file.Path.of("build","test-ledgers"));
                var directory=java.nio.file.Files.createTempDirectory(root,"run-").toAbsolutePath();
                context.getEnvironment().getPropertySources().addFirst(new MapPropertySource("private-test-erasure-ledger",
                        Map.of("TB_ERASURE_LEDGER_KEY",java.util.Base64.getEncoder().encodeToString(key),
                                "tutorbridge.privacy.erasure-ledger-dir",directory.toString())));
            } catch (java.io.IOException e) { throw new java.io.UncheckedIOException(e); }
        }
    }
}
