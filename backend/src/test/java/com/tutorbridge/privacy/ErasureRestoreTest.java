package com.tutorbridge.privacy;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import com.tutorbridge.HttpTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.identity.api.IdentityErasure;
import com.tutorbridge.materials.source.api.SourceErasure;
import com.tutorbridge.privacy.internal.ErasureLedger;
import com.tutorbridge.privacy.internal.ErasureRestore;
import com.tutorbridge.privacy.internal.ErasureRestoreGate;
import com.tutorbridge.privacy.web.ErasureRestoreFilter;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import java.util.UUID;
import java.util.concurrent.atomic.AtomicInteger;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.transaction.support.TransactionTemplate;

class ErasureRestoreTest extends HttpTest {
    @Autowired IdentityErasure identity;
    @Autowired SourceErasure sources;
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    @TempDir Path directory;

    @Test void AC_UC16_04_external_ledger_reblocks_old_account_and_source_snapshot_without_privacy_rows() throws Exception {
        var f=new OfferFixture(jdbc,tx); var student=f.student(); var tutor=f.tutor();
        UUID classroom=accept.accept(tutor.id(),f.offer(f.need(student),tutor),1,UUID.randomUUID().toString()).id();
        UUID material=UUID.randomUUID(), version=UUID.randomUUID(), session=UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'Synthetic source')")
                .params(material,classroom,tutor.id()).update();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                state,created_at,expires_at,filename,permission_basis)
                values (?,?,?,1,?,'application/pdf',10,repeat('0',64),'UPLOADING',now(),now()+interval '60 seconds','test.pdf','Synthetic')
                """).params(version,material,classroom,UUID.randomUUID().toString()).update();
        jdbc.sql("insert into auth_sessions(id,account_id,token_digest,expires_at) values (?,?,?,now()+interval '1 day')")
                .params(session,tutor.id(),UUID.randomUUID().toString()).update();
        String key=ErasureLedgerTest.key();
        var ledger=new ErasureLedger(directory,key);
        ledger.append("ACCOUNT",tutor.id(),Instant.now());
        ledger.append("MATERIAL_VERSION",version,Instant.now());
        tx.executeWithoutResult(s -> { identity.reapplyAccountBlock(tutor.id()); sources.reapplySourceBlock(version,1); });
        // Reconstitute the exact pre-erasure snapshot states. Its privacy tables have no request/ledger for these subjects.
        jdbc.sql("update accounts set status='ACTIVE' where id=?").param(tutor.id()).update();
        jdbc.sql("update auth_sessions set revoked_at=null where id=?").param(session).update();
        jdbc.sql("update material_versions set state='UPLOADING',access_epoch=1 where id=?").param(version).update();
        assertThat(jdbc.sql("select count(*) from privacy_requests where subject_id in (?,?)")
                .params(tutor.id(),version).query(Integer.class).single()).isZero();
        var gate=new ErasureRestoreGate(identity,sources,tx,new MockEnvironment()
                .withProperty("TB_ERASURE_LEDGER_KEY",key)
                .withProperty("tutorbridge.privacy.erasure-ledger-dir",directory.toString()));
        var ran=new AtomicInteger(); gate.guard(ran::incrementAndGet).run();
        assertThat(ran).hasValue(0);
        gate.afterSingletonsInstantiated();
        assertThat(gate.ready()).isTrue();
        assertThat(gate.health().getStatus()).isEqualTo(org.springframework.boot.health.contributor.Status.UP);
        assertThat(jdbc.sql("select status from accounts where id=?").param(tutor.id()).query(String.class).single()).isEqualTo("DELETED");
        assertThat(jdbc.sql("select count(*) from auth_sessions where id=? and revoked_at is null").param(session).query(Integer.class).single()).isZero();
        assertThat(jdbc.sql("select state from material_versions where id=?").param(version).query(String.class).single()).isEqualTo("REVOKED");
        long epoch=jdbc.sql("select access_epoch from material_versions where id=?").param(version).query(Long.class).single();
        gate.afterSingletonsInstantiated();
        assertThat(jdbc.sql("select access_epoch from material_versions where id=?").param(version).query(Long.class).single()).isEqualTo(epoch);
        gate.guard(ran::incrementAndGet).run(); assertThat(ran).hasValue(1);
        mvc.perform(get("/api/v1/material-versions/"+version)).andExpect(status().isUnauthorized());
    }

    @Test void AC_UC16_04_corrupt_or_unconfigured_ledger_keeps_http_and_jobs_closed() throws Exception {
        String key=ErasureLedgerTest.key(); var ledger=new ErasureLedger(directory,key);
        ledger.append("ACCOUNT",UUID.randomUUID(),Instant.now());
        Files.writeString(directory.resolve("ledger.v1"),"partial");
        var gate=new ErasureRestoreGate(identity,sources,tx,new MockEnvironment()
                .withProperty("TB_ERASURE_LEDGER_KEY",key)
                .withProperty("tutorbridge.privacy.erasure-ledger-dir",directory.toString()));
        gate.afterSingletonsInstantiated(); assertThat(gate.ready()).isFalse();
        assertThat(gate.health().getStatus()).isEqualTo(org.springframework.boot.health.contributor.Status.DOWN);
        AtomicInteger calls=new AtomicInteger(); gate.guard(calls::incrementAndGet).run();
        var filter=new ErasureRestoreFilter(gate);
        var response=new MockHttpServletResponse();
        filter.doFilter(new MockHttpServletRequest("POST","/internal/v1/tasks/claim"),response,(a,b) -> calls.incrementAndGet());
        assertThat(response.getStatus()).isEqualTo(503); assertThat(calls).hasValue(0);
        var missing=new ErasureRestoreGate(identity,sources,tx,new MockEnvironment());
        missing.afterSingletonsInstantiated(); assertThat(missing.ready()).isFalse();
        var restore=new ErasureRestore(identity,sources,tx);
        assertThatThrownBy(() -> restore.apply(ledger)).isInstanceOf(IllegalStateException.class);
        assertThat(restore.ready()).isFalse();
    }
}
