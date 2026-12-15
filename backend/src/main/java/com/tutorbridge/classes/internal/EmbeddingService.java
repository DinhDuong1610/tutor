package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.Embeddings;
import com.tutorbridge.classes.api.EmbeddingsIdentity;
import com.tutorbridge.platform.api.ApiException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

@Service
public class EmbeddingService implements Embeddings {
    private static final Logger LOG = LoggerFactory.getLogger(EmbeddingService.class);
    private record Config(String version, String model, int dimensions) {}
    private record Subject(String kind, UUID id, EmbeddingText.Content content) {}
    private record Task(UUID id, String kind, UUID subjectId, String config, String sha, String state,
            long token, int attempts, Instant leaseUntil, Instant deadline, String resultSha) {}
    private final JdbcClient jdbc;
    private final TransactionOperations tx;
    private final Clock clock;
    private final IdGenerator ids;
    private final ObjectProvider<EmbeddingsIdentity> identities;

    public EmbeddingService(JdbcClient jdbc, TransactionOperations tx, Clock clock, IdGenerator ids,
            ObjectProvider<EmbeddingsIdentity> identities) {
        this.jdbc = jdbc; this.tx = tx; this.clock = clock; this.ids = ids; this.identities = identities;
    }

    @Override public void enqueueNeed(UUID id) {
        // Missing optional AI infrastructure must not prevent confirming a need (INV-49).
        if (identities.getIfAvailable() == null) return;
        tx.executeWithoutResult(s -> {
            var config = config();
            if (config == null) return;
            var subject = subject("NEED_VERSION", id);
            if (subject != null) enqueue(subject, config);
        });
    }

    /** Advisory transaction lock serializes schedulers across API instances, not only JVM threads. */
    public int scan() {
        if (identities.getIfAvailable() == null) return 0;
        return tx.execute(s -> {
            if (!jdbc.sql("select pg_try_advisory_xact_lock(170062)").query(Boolean.class).single()) return 0;
            var config = config();
            if (config == null) return 0;
            int count = 0;
            UUID after = null;
            while (true) {
                var query = jdbc.sql("""
                        select v.id from need_versions v join learning_needs n on n.current_version_id=v.id
                        where n.status='CONFIRMED' and v.confirmed_at is not null
                        """ + (after == null ? "" : " and v.id > :after") + " order by v.id limit 100");
                if (after != null) query = query.param("after", after);
                var page = query.query(UUID.class).list();
                for (UUID id : page) {
                    var subject = subject("NEED_VERSION", id);
                    if (subject != null) count += enqueue(subject, config);
                }
                if (page.size() < 100) break;
                after = page.getLast();
            }
            after = null;
            while (true) {
                var page = identity().profiles(after, 100);
                for (var profile : page) {
                    var subject = subject("TUTOR_PROFILE", profile.profileId());
                    if (subject != null) count += enqueue(subject, config);
                }
                if (page.size() < 100) break;
                UUID next = page.getLast().profileId();
                if (after != null && next.compareTo(after) == 0) throw new IllegalStateException("Embedding profile cursor did not advance");
                after = next;
            }
            return count;
        });
    }

    private int enqueue(Subject subject, Config config) {
        String table = subject.kind().equals("NEED_VERSION") ? "need_version_embeddings" : "tutor_profile_embeddings";
        String column = subject.kind().equals("NEED_VERSION") ? "need_version_id" : "profile_id";
        if (jdbc.sql("select exists(select 1 from " + table + " where " + column
                + "=? and config_version=? and content_sha256=?)")
                .params(subject.id(), config.version(), subject.content().sha()).query(Boolean.class).single()) return 0;
        return jdbc.sql("""
                insert into embedding_tasks(id,subject_kind,subject_id,config_version,content_sha256,created_at,updated_at)
                values (?,?,?,?,?,?,?) on conflict(subject_kind,subject_id,config_version,content_sha256)
                do update set state='QUEUED',attempts=0,result_sha256=null,updated_at=excluded.updated_at
                where embedding_tasks.state='DONE'
                """).params(ids.generateId(), subject.kind(), subject.id(), config.version(), subject.content().sha(), at(now()), at(now())).update();
    }

    @Override public List<Claimed> claim(int limit, int leaseSeconds) {
        if (limit < 1 || limit > 100 || leaseSeconds < 1 || leaseSeconds > 120) throw new IllegalArgumentException("Invalid embedding claim bounds");
        return tx.execute(s -> {
            var config = config();
            sweep();
            if (config == null || identities.getIfAvailable() == null) return List.of();
            var tasks = jdbc.sql("""
                    select * from embedding_tasks where state='QUEUED' and config_version=?
                    order by created_at,id limit ? for update skip locked
                    """).params(config.version(), limit).query(EmbeddingService::task).list();
            Instant until = now().plusSeconds(leaseSeconds);
            Instant deadline = now().plusSeconds(120);
            return tasks.stream().map(task -> {
                jdbc.sql("""
                        update embedding_tasks set state='LEASED',lease_token=lease_token+1,attempts=attempts+1,
                        lease_until=?,deadline_at=?,updated_at=? where id=?
                        """).params(at(until), at(deadline), at(now()), task.id()).update();
                return new Claimed(task.id(), "EMBEDDING", task.token() + 1, until, deadline);
            }).toList();
        });
    }

    /** Bounded expiry processing, also run on claim so a failed worker cannot strand its lease. */
    public int sweep() {
        return tx.execute(s -> {
            var expired = jdbc.sql("""
                    select * from embedding_tasks where state='LEASED' and lease_until<=?
                    order by lease_until,id limit 100 for update skip locked
                    """).param(at(now())).query(EmbeddingService::task).list();
            for (var task : expired) {
                String state = task.attempts() >= 3 ? "FAILED" : "QUEUED";
                jdbc.sql("update embedding_tasks set state=?,lease_until=null,updated_at=? where id=?")
                        .params(state, at(now()), task.id()).update();
                if (state.equals("FAILED")) LOG.warn("Embedding task {} exhausted three leases", task.id());
            }
            return expired.size();
        });
    }

    @Override public Input input(UUID id, long token) {
        return tx.execute(s -> {
            var config = config();
            var seen = find(id, false);
            var subject = subject(seen.kind(), seen.subjectId());
            var task = find(id, true);
            fresh(task, subject, config, token);
            leased(task);
            return new Input(task.kind(), task.subjectId(), subject.content().text(), task.sha(),
                    config.version(), config.model(), config.dimensions());
        });
    }

    @Override public void store(UUID id, long token, String sha, String version, List<Double> vector) {
        tx.executeWithoutResult(s -> {
            var config = config();
            var seen = find(id, false);
            var subject = subject(seen.kind(), seen.subjectId());
            var task = find(id, true);
            fresh(task, subject, config, token);
            if (!task.sha().equals(sha) || !task.config().equals(version)) throw stale();
            if (vector == null || vector.size() != config.dimensions()
                    || vector.stream().anyMatch(v -> v == null || !Double.isFinite(v) || !Float.isFinite(v.floatValue())))
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "INVALID_EMBEDDING_DIMENSIONS", "Vector không đúng số chiều hoặc chứa giá trị không hợp lệ.");
            String encoded = vector.toString();
            String resultSha = EmbeddingText.sha(encoded);
            if (task.state().equals("DONE")) {
                if (!resultSha.equals(task.resultSha())) throw stale();
                return;
            }
            leased(task);
            String table = task.kind().equals("NEED_VERSION") ? "need_version_embeddings" : "tutor_profile_embeddings";
            String column = task.kind().equals("NEED_VERSION") ? "need_version_id" : "profile_id";
            jdbc.sql("insert into " + table + "(" + column + ",config_version,content_sha256,embedding,created_at)"
                    + " values (?,?,?,cast(? as vector),?) on conflict(" + column + ",config_version) do update"
                    + " set content_sha256=excluded.content_sha256,embedding=excluded.embedding,created_at=excluded.created_at")
                    .params(task.subjectId(), version, sha, encoded, at(now())).update();
            jdbc.sql("update embedding_tasks set state='DONE',lease_until=null,result_sha256=?,updated_at=? where id=?")
                    .params(resultSha, at(now()), id).update();
        });
    }

    @Override public boolean owns(UUID id) {
        return jdbc.sql("select exists(select 1 from embedding_tasks where id=?)").param(id).query(Boolean.class).single();
    }

    @Override public Lease heartbeat(UUID id, long token) {
        return tx.execute(s -> {
            var task = find(id, true);
            if (task.token() != token) throw stale();
            leased(task);
            Instant until = now().plusSeconds(30);
            if (until.isAfter(task.deadline())) until = task.deadline();
            jdbc.sql("update embedding_tasks set lease_until=?,updated_at=? where id=?")
                    .params(at(until), at(now()), id).update();
            return new Lease(until, task.deadline());
        });
    }

    private Config config() {
        return jdbc.sql("select version,model,dimensions from embedding_configs where active for share")
                .query((rs, n) -> new Config(rs.getString(1), rs.getString(2), rs.getInt(3))).optional().orElse(null);
    }

    private Subject subject(String kind, UUID id) {
        if (kind.equals("TUTOR_PROFILE")) {
            return identity().profile(id).map(profile -> new Subject(kind, id,
                    EmbeddingText.build(kind, profile.text(), profile.privateNames()))).orElse(null);
        }
        // Lock the need first. Read its version in a separate statement after any concurrent edit.
        var needId = jdbc.sql("select need_id from need_versions where id=?").param(id).query(UUID.class).optional();
        if (needId.isEmpty()) return null;
        jdbc.sql("select id from learning_needs where id=? for share").param(needId.get()).query(UUID.class).optional();
        record Need(UUID student, String goal) {}
        var need = jdbc.sql("""
                select n.student_id,v.goal from need_versions v join learning_needs n on n.id=v.need_id
                where v.id=? and n.current_version_id=v.id and n.status='CONFIRMED' and v.confirmed_at is not null
                for share of v
                """).param(id).query((rs, n) -> new Need(rs.getObject(1, UUID.class), rs.getString(2))).optional();
        if (need.isEmpty()) return null;
        return identity().familyNames(need.get().student()).map(names -> new Subject(kind, id,
                EmbeddingText.build(kind, need.get().goal(), names))).orElse(null);
    }

    private EmbeddingsIdentity identity() {
        var identity = identities.getIfAvailable();
        if (identity == null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,
                "EMBEDDING_IDENTITY_UNAVAILABLE", "Chưa có dịch vụ lọc thông tin cá nhân cho embedding.");
        return identity;
    }

    private void fresh(Task task, Subject subject, Config config, long token) {
        if (subject == null || config == null || task.token() != token || !task.config().equals(config.version())
                || !task.sha().equals(subject.content().sha())) throw stale();
    }

    private void leased(Task task) {
        if (!task.state().equals("LEASED") || task.leaseUntil() == null || !now().isBefore(task.leaseUntil())
                || !now().isBefore(task.deadline())) throw stale();
    }

    private Task find(UUID id, boolean lock) {
        return jdbc.sql("select * from embedding_tasks where id=?" + (lock ? " for update" : ""))
                .param(id).query(EmbeddingService::task).optional().orElseThrow(() ->
                        new ApiException(HttpStatus.NOT_FOUND, "TASK_NOT_FOUND", "Không tìm thấy tác vụ."));
    }

    private static Task task(java.sql.ResultSet rs, int index) throws java.sql.SQLException {
        return new Task(rs.getObject("id", UUID.class), rs.getString("subject_kind"), rs.getObject("subject_id", UUID.class),
                rs.getString("config_version"), rs.getString("content_sha256"), rs.getString("state"), rs.getLong("lease_token"),
                rs.getInt("attempts"), rs.getTimestamp("lease_until") == null ? null : rs.getTimestamp("lease_until").toInstant(),
                rs.getTimestamp("deadline_at") == null ? null : rs.getTimestamp("deadline_at").toInstant(), rs.getString("result_sha256"));
    }
    private Instant now() { return clock.instant(); }
    private static OffsetDateTime at(Instant time) { return time.atOffset(ZoneOffset.UTC); }
    private static ApiException stale() {
        return new ApiException(HttpStatus.CONFLICT, "STALE_EMBEDDING", "Tác vụ đã hết hạn hoặc nội dung embedding đã thay đổi.");
    }
}
