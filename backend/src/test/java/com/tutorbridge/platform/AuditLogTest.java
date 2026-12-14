package com.tutorbridge.platform;

import static org.assertj.core.api.Assertions.*;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.platform.api.AuditLog;
import com.tutorbridge.platform.api.Cursor;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;

class AuditLogTest extends IntegrationTest {
    @Autowired AuditLog log;
    @Autowired TransactionTemplate tx;

    @Test void INV_63_port_returns_only_metadata_with_bounded_keyset_pages() {
        String type="TEST_"+UUID.randomUUID();
        Instant at=Instant.parse("2026-12-01T12:00:00Z");
        for (int i=0;i<101;i++)
            jdbc.sql("insert into audit_events(id,event_type,object_type,object_id,outcome,trace_id,created_at) values (?,'TEST',?,?,'DONE','synthetic-trace',?)")
                    .params(UUID.randomUUID(),type,UUID.randomUUID(),java.sql.Timestamp.from(at)).update();
        var filter=new AuditLog.Filter(null,type,null,null,null,null,null);
        var first=tx.execute(s -> log.page(filter,null,100));
        assertThat(first.items()).hasSize(100);
        assertThat(first.nextCursor()).isNotNull();
        assertThat(first.items()).allSatisfy(e -> {
            assertThat(e.actorId()).isNull();
            assertThat(e.reason()).isNull();
            assertThat(e.objectVersion()).isNull();
        });
        var last=tx.execute(s -> log.page(filter,Cursor.decode(first.nextCursor()),100));
        assertThat(last.items()).hasSize(1).doesNotContainAnyElementsOf(first.items());
        assertThat(last.nextCursor()).isNull();
        for (int limit : new int[]{0,101})
            assertThatThrownBy(() -> tx.execute(s -> log.page(filter,null,limit))).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> log.page(filter,null,1)).isInstanceOf(IllegalTransactionStateException.class);
        var injected=new AuditLog.Filter(null,"' OR true --",null,null,null,null,null);
        assertThat(tx.execute(s -> log.page(injected,null,100)).items()).isEmpty();
    }
}
