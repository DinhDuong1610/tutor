package com.tutorbridge.materials.source;

import static org.assertj.core.api.Assertions.*;

import com.tutorbridge.IntegrationTest;
import com.tutorbridge.classes.OfferFixture;
import com.tutorbridge.classes.api.AcceptOffer;
import com.tutorbridge.materials.source.api.SourceOwners;
import java.time.Duration;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.transaction.IllegalTransactionStateException;
import org.springframework.transaction.support.TransactionTemplate;

class SourceOwnersTest extends IntegrationTest {
    @Autowired SourceOwners owners;
    @Autowired TransactionTemplate tx;
    @Autowired AcceptOffer accept;
    UUID classId;
    UUID ownerId;
    UUID sourceId;
    UUID versionId;

    @BeforeEach void setUp() {
        var f = new OfferFixture(jdbc, tx);
        var need = f.need(f.student());
        var tutor = f.tutor();
        ownerId = tutor.id();
        classId = accept.accept(ownerId, f.offer(need, tutor), 1, UUID.randomUUID().toString()).id();
        sourceId = UUID.randomUUID();
        jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,'UC14 synthetic fixture')")
                .params(sourceId, classId, ownerId).update();
        versionId = version(1);
    }

    @ParameterizedTest
    @ValueSource(strings = {"UPLOADING", "PROCESSING", "REVIEW", "READY", "FAILED", "REVOKED", "DELETED"})
    void AC_UC14_01_returns_current_owner_and_unfiltered_status(String state) {
        jdbc.sql("update material_versions set state=? where id=?").params(state, versionId).update();
        var expected = new SourceOwners.Owner(versionId, sourceId, ownerId, state, classId, "UC14 synthetic fixture");
        assertThat(owners.of(List.of(versionId))).containsEntry(versionId, expected).hasSize(1);
        var locked = tx.execute(s -> owners.lock(versionId));
        assertThat(locked).contains(expected);

        UUID replacement = newAccount();
        jdbc.sql("update materials set owner_id=? where id=?").params(replacement, sourceId).update();
        var current = new SourceOwners.Owner(versionId, sourceId, replacement, state, classId, "UC14 synthetic fixture");
        assertThat(owners.of(List.of(versionId))).containsEntry(versionId, current);
        var currentLocked = tx.execute(s -> owners.lock(versionId));
        assertThat(currentLocked).contains(current);
    }

    @Test void AC_UC14_01_empty_missing_and_duplicate_ids() {
        UUID missing = UUID.randomUUID();
        assertThat(owners.of(List.of())).isEmpty();
        assertThat(owners.of(List.of(missing))).isEmpty();
        var locked = tx.execute(s -> owners.lock(missing));
        assertThat(locked).isEmpty();
        assertThat(owners.of(List.of(versionId, missing, versionId)))
                .containsOnlyKeys(versionId);
    }

    @Test void AC_UC14_01_batch_limit_is_200_input_ids() {
        var ids = new ArrayList<UUID>();
        ids.add(versionId);
        for (int i = 2; i <= 200; i++) {
            UUID id = version(i);
            // Retained versions count toward the batch but not the 20 active sources per class.
            jdbc.sql("update material_versions set state='DELETED' where id=?").param(id).update();
            ids.add(id);
        }
        assertThat(owners.of(ids)).hasSize(200).containsOnlyKeys(ids);
        assertThat(owners.of(Collections.nCopies(200, versionId))).hasSize(1);
        ids.add(UUID.randomUUID());
        assertThatIllegalArgumentException().isThrownBy(() -> owners.of(ids));
        assertThatIllegalArgumentException()
                .isThrownBy(() -> owners.of(Collections.nCopies(201, versionId)));
    }

    @Test void AC_UC14_01_lock_requires_caller_transaction_even_for_missing_id() {
        assertThatExceptionOfType(IllegalTransactionStateException.class)
                .isThrownBy(() -> owners.lock(versionId));
        assertThatExceptionOfType(IllegalTransactionStateException.class)
                .isThrownBy(() -> owners.lock(UUID.randomUUID()));
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void AC_UC14_01_lock_blocks_state_and_owner_changes_until_caller_finishes(boolean rollback) throws Exception {
        UUID replacement = newAccount();
        var locked = new CountDownLatch(1);
        var release = new CountDownLatch(1);
        var pids = new java.util.concurrent.LinkedBlockingQueue<Integer>();
        try (var pool = Executors.newFixedThreadPool(3)) {
            var holder = pool.submit(() -> tx.executeWithoutResult(s -> {
                assertThat(owners.lock(versionId)).isPresent();
                locked.countDown();
                try {
                    if (!release.await(20, TimeUnit.SECONDS)) throw new IllegalStateException("Lock holder timed out");
                } catch (InterruptedException ex) {
                    Thread.currentThread().interrupt();
                    throw new IllegalStateException(ex);
                }
                if (rollback) s.setRollbackOnly();
            }));
            try {
                assertThat(locked.await(10, TimeUnit.SECONDS)).isTrue();
                var stateWriter = pool.submit(() -> tx.executeWithoutResult(s -> {
                    pids.add(jdbc.sql("select pg_backend_pid()").query(Integer.class).single());
                    jdbc.sql("update material_versions set state='REVOKED' where id=?").param(versionId).update();
                }));
                var ownerWriter = pool.submit(() -> tx.executeWithoutResult(s -> {
                    pids.add(jdbc.sql("select pg_backend_pid()").query(Integer.class).single());
                    jdbc.sql("update materials set owner_id=? where id=?").params(replacement, sourceId).update();
                }));
                Integer first = pids.poll(10, TimeUnit.SECONDS);
                Integer second = pids.poll(10, TimeUnit.SECONDS);
                assertThat(first).isNotNull();
                assertThat(second).isNotNull().isNotEqualTo(first);
                long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
                int waiting;
                do {
                    waiting = jdbc.sql("select count(*) from pg_stat_activity where pid in (?,?) and wait_event_type='Lock'")
                            .params(first, second).query(Integer.class).single();
                    if (waiting == 2) break;
                    Thread.sleep(25);
                } while (System.nanoTime() < deadline);
                assertThat(waiting).as("both independent writers overlap on PostgreSQL row locks").isEqualTo(2);
                assertThat(stateWriter.isDone()).isFalse();
                assertThat(ownerWriter.isDone()).isFalse();
                assertThat(owners.of(List.of(versionId)).get(versionId))
                        .isEqualTo(new SourceOwners.Owner(versionId, sourceId, ownerId, "READY", classId, "UC14 synthetic fixture"));
                release.countDown();
                holder.get(10, TimeUnit.SECONDS);
                stateWriter.get(10, TimeUnit.SECONDS);
                ownerWriter.get(10, TimeUnit.SECONDS);
                assertThat(owners.of(List.of(versionId)).get(versionId))
                        .isEqualTo(new SourceOwners.Owner(versionId, sourceId, replacement, "REVOKED", classId, "UC14 synthetic fixture"));
            } finally {
                release.countDown();
            }
        }
    }

    @Test void AC_UC10_03_returns_current_title_for_batch_and_lock() {
        assertThat(owners.of(List.of(versionId)).get(versionId).title()).isEqualTo("UC14 synthetic fixture");
        jdbc.sql("update materials set title=? where id=?").params("Updated citation title", sourceId).update();
        assertThat(owners.of(List.of(versionId)).get(versionId).title()).isEqualTo("Updated citation title");
        var locked = tx.execute(s -> owners.lock(versionId));
        assertThat(locked).isPresent();
        assertThat(locked.orElseThrow().title()).isEqualTo("Updated citation title");
    }

    private UUID version(int number) {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,
                  sha256,state,extracted_characters,pdf_pages,teacher_reviewed_at,
                  created_at,expires_at,filename,permission_basis)
                values (?,?,?,?,?,'application/pdf',10,repeat('0',64),'READY',100,1,now(),
                  now(),now()+interval '60 seconds','fixture.pdf','Synthetic test fixture')
                """).params(id, sourceId, classId, number, UUID.randomUUID().toString()).update();
        return id;
    }
}
