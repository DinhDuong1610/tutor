package com.tutorbridge.privacy;

import java.util.Map;
import org.springframework.context.ApplicationContextInitializer;
import org.springframework.context.ConfigurableApplicationContext;
import org.springframework.core.env.MapPropertySource;

/** Also covers the real HTTP instances created with SpringApplicationBuilder in AT04/AT09. */
public class ErasureTestApplicationInitializer implements ApplicationContextInitializer<ConfigurableApplicationContext> {
    @Override public void initialize(ConfigurableApplicationContext context) { configure(context); }
    static void configure(ConfigurableApplicationContext context) {
        var properties=context.getEnvironment().getPropertySources();
        if (properties.contains("private-test-erasure-ledger")) return;
        // Explicit test/CLI scenarios retain their configuration. Never inherit developer secrets or paths.
        for (String name:java.util.List.of("commandLineArgs","Inlined Test Properties","Dynamic Test Properties","test")) {
            var source=properties.get(name);
            if (source!=null && source.containsProperty("TB_ERASURE_LEDGER_KEY")) return;
        }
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
