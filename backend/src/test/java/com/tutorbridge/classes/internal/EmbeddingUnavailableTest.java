package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import com.tutorbridge.classes.api.EmbeddingsIdentity;
import java.time.Clock;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.support.StaticListableBeanFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

class EmbeddingUnavailableTest {
    @Test void INV49_absent_M2_does_not_block_confirmation_or_emit_unfiltered_input() {
        var jdbc = mock(JdbcClient.class);
        var tx = mock(TransactionOperations.class);
        var ids = mock(IdGenerator.class);
        var source = new StaticListableBeanFactory().getBeanProvider(EmbeddingsIdentity.class);
        var service = new EmbeddingService(jdbc, tx, Clock.systemUTC(), ids, source);
        service.enqueueNeed(UUID.randomUUID());
        assertThat(service.scan()).isZero();
        verify(tx).executeWithoutResult(any());
        verifyNoInteractions(jdbc, ids);
    }
}
