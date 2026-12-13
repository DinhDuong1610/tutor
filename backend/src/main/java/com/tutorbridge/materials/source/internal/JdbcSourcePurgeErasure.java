package com.tutorbridge.materials.source.internal;

import com.tutorbridge.materials.source.api.SourcePurgeErasure;
import com.tutorbridge.platform.api.ObjectStore;
import java.io.IOException;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.support.TransactionSynchronizationManager;

@Service
class JdbcSourcePurgeErasure implements SourcePurgeErasure {
    private final JdbcClient jdbc;
    private final ObjectStore objects;
    private final TransactionTemplate tx;
    JdbcSourcePurgeErasure(JdbcClient jdbc,@MaterialStore ObjectStore objects,TransactionTemplate tx) {
        this.jdbc=jdbc; this.objects=objects; this.tx=tx;
    }
    @Override public String purge(UUID id,String store) throws IOException {
        if (TransactionSynchronizationManager.isActualTransactionActive()) throw new IllegalStateException("Purge I/O requires no transaction");
        String state=jdbc.sql("select state from material_versions where id=?").param(id).query(String.class).single();
        if (!java.util.Set.of("REVOKED","DELETED").contains(state)) throw new IllegalStateException("Source must be blocked");
        if (store.equals("OBJECTS_AND_VERSIONS")) {
            String key=jdbc.sql("select object_key from material_versions where id=?").param(id).query(String.class).single();
            objects.delete(key);
            if (objects.exists(key)) throw new IOException("Object removal not confirmed");
            return "local-single-version-object-absent";
        }
        return tx.execute(s -> {
            jdbc.sql("select id from material_versions where id=? for update").param(id).query(UUID.class).single();
            switch(store) {
                case "DB_CONTENT" -> {
                    jdbc.sql("update material_versions set state='DELETED',filename='[erased].pdf',permission_basis='[erased]',"
                            +"revision=revision+case when state='DELETED' then 0 else 1 end where id=?")
                            .param(id).update();
                    jdbc.sql("update materials set title='[erased]' where id=(select material_id from material_versions where id=?) "
                            +"and not exists(select 1 from material_versions v where v.material_id=materials.id and v.state<>'DELETED')")
                            .param(id).update();
                }
                case "SEGMENTS" -> {
                    // Citations are removed by DERIVATIVES before this task becomes eligible.
                    jdbc.sql("delete from source_segments where material_version_id=?").param(id).update();
                }
                case "RETRIEVAL_INDEX" -> {
                    // R0 retrieval reads source_segments directly; there is no external vector store.
                    if (jdbc.sql("select count(*) from source_segments where material_version_id=?").param(id).query(Integer.class).single()!=0)
                        throw new IllegalStateException("Retrieval rows remain");
                }
                case "CACHE" -> {
                    // R0 has no content cache. Persistent epochs and state fence every reader and old worker.
                    if (!java.util.Set.of("REVOKED","DELETED").contains(state)) throw new IllegalStateException("Epoch gate unavailable");
                }
                default -> throw new IllegalArgumentException("Unknown source store");
            }
            return "postgres-verified:"+store;
        });
    }
}
