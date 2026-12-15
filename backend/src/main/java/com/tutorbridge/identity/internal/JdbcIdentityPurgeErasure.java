package com.tutorbridge.identity.internal;

import com.tutorbridge.identity.api.IdentityPurgeErasure;
import com.tutorbridge.platform.api.ObjectStore;
import java.io.IOException;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

@Service
class JdbcIdentityPurgeErasure implements IdentityPurgeErasure {
    private final JdbcClient jdbc;
    private final ObjectStore objects;
    private final TransactionTemplate tx;
    JdbcIdentityPurgeErasure(JdbcClient jdbc,@EvidenceStore ObjectStore objects,TransactionTemplate tx) {
        this.jdbc=jdbc; this.objects=objects; this.tx=tx;
    }
    @Override public String purge(UUID id,String store) throws IOException {
        if (org.springframework.transaction.support.TransactionSynchronizationManager.isActualTransactionActive())
            throw new IllegalStateException("Purge I/O requires no transaction");
        if (!jdbc.sql("select status from accounts where id=?").param(id).query(String.class).single().equals("DELETED"))
            throw new IllegalStateException("Account must be blocked");
        if (store.equals("OBJECTS_AND_VERSIONS")) {
            UUID after=null;
            for (;;) {
                var rows=jdbc.sql("""
                        select id,object_key from tutor_evidence_uploads where owner_id=:owner
                        and (cast(:after as uuid) is null or id>:after) order by id limit 200
                        """).param("owner",id).param("after",after)
                        .query((rs,n) -> new Object[]{rs.getObject(1,UUID.class),rs.getString(2)}).list();
                for (var row:rows) { String key=(String)row[1]; objects.delete(key); if (objects.exists(key)) throw new IOException("Evidence remains"); }
                if (rows.size()<200) break;
                after=(UUID)rows.getLast()[0];
            }
            return "local-identity-objects-absent";
        }
        if (store.equals("DB_CONTENT")) tx.executeWithoutResult(s -> {
            jdbc.sql("select id from accounts where id=? for update").param(id).query(UUID.class).single();
            jdbc.sql("delete from account_credentials where account_id=?").param(id).update();
            jdbc.sql("delete from auth_challenges where account_id=?").param(id).update();
            jdbc.sql("delete from auth_sessions where account_id=?").param(id).update();
            jdbc.sql("update accounts set email_digest=null,email_ciphertext=null,display_name=null where id=?").param(id).update();
            jdbc.sql("update students set display_name='[erased]',short_goal='' where parent_id=?").param(id).update();
            jdbc.sql("update student_goal_versions set short_goal='[erased]' where student_id in (select id from students where parent_id=?)")
                    .param(id).update();
            jdbc.sql("update tutor_profiles set verification_profile_id=null where tutor_id=?").param(id).update();
            jdbc.sql("""
                    update tutor_profiles set teaching_mode='ONLINE',base_ward_code=null,teaching_area_kind=null,
                        radius_km=null,teaching_division_codes='{}',gender_self_declared=null,learning_goals_taught='{}',
                        curricula='{}',teaching_styles='{}',online_tools='{}',available_until=null,max_active_classes=null,occupation=null
                    where tutor_id=?
                    """).param(id).update();
            jdbc.sql("update tutor_verifications set verified_kinds='{}',criminal_record_issued_on=null where profile_id in (select id from tutor_profiles where tutor_id=?)")
                    .param(id).update();
            jdbc.sql("update tutor_profiles set description=repeat('[erased]',7),current=false where tutor_id=?").param(id).update();
            jdbc.sql("update tutor_evidence_uploads set state='DELETED' where owner_id=?").param(id).update();
        });
        return "identity-verified:"+store;
    }
}
