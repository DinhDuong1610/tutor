package com.tutorbridge.materials.worker.internal;
import com.tutorbridge.materials.worker.api.WorkerErasure;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service
class JdbcWorkerErasure implements WorkerErasure {
    private final JdbcClient jdbc;
    JdbcWorkerErasure(JdbcClient jdbc) { this.jdbc=jdbc; }
    @Override @Transactional public void cancelExtraction(UUID id) {
        jdbc.sql("""
                update worker_tasks set state='CANCELLED',lease_until=null,fencing_token=fencing_token+1,
                  failure_code='SOURCE_REVOKED' where material_version_id=? and state in ('QUEUED','RUNNING')
                """).param(id).update();
    }
}
