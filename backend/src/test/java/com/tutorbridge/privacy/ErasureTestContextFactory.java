package com.tutorbridge.privacy;

import java.util.List;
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
            ErasureTestApplicationInitializer.configure(context);
        }
    }
}
