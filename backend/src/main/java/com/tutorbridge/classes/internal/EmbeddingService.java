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
public class EmbeddingService implements Embeddings, com.tutorbridge.classes.api.NeedEmbeddingTasks {
    private static final String PENDING_SHA = "0".repeat(64);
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
        // No identity reads here: confirmation and its queue record must survive identity outages.
        tx.executeWithoutResult(s -> {
            var config = config();
            if (config == null) return;
            jdbc.sql("""
                    insert into embedding_tasks(id,subject_kind,subject_id,config_version,content_sha256,created_at,updated_at)
                    select ?,'NEED_VERSION',?,?,?,?,? where not exists (select 1 from embedding_tasks
                        where subject_kind='NEED_VERSION' and subject_id=? and config_version=?)
                    on conflict(subject_kind,subject_id,config_version,content_sha256) do nothing
                    """).params(ids.generateId(),id,config.version(),PENDING_SHA,at(now()),at(now()),id,config.version()).update();
        });
    }

    @Override @org.springframework.transaction.annotation.Transactional(propagation=org.springframework.transaction.annotation.Propagation.MANDATORY)
    public void purgeForErasure(UUID requestId) {
        jdbc.sql("select privacy_scrub_matching_data(?)").param(requestId).query(Integer.class).single();
    }

    private record ScanPage(int count, UUID after, boolean more) {}

    /** Canonical content fingerprint shared with {@link MatchingRunService} (K14). */
    java.util.Optional<String> contentSha(String kind, UUID id) {
        var resolved = subject(kind, id);
        return resolved == null ? java.util.Optional.empty() : java.util.Optional.of(resolved.content().sha());
    }

    /** Each page releases advisory/config/subject locks before the next page. */
    public int scan() {
        if (identities.getIfAvailable() == null) return 0;
        int count=0;
        for (String kind:List.of("NEED_VERSION","TUTOR_PROFILE")) {
            UUID after=null;
            while (true) {
                UUID cursor=after;
                var page=tx.execute(s -> scanPage(kind,cursor));
                count+=page.count();
                if (!page.more()) break;
                if (page.after()==null || page.after().equals(after)) throw new IllegalStateException("Embedding cursor did not advance");
                after=page.after();
            }
        }
        return count;
    }

    private ScanPage scanPage(String kind, UUID after) {
        jdbc.sql("set local lock_timeout='5s'").update();
        if (!jdbc.sql("select pg_try_advisory_xact_lock(170062)").query(Boolean.class).single()) return new ScanPage(0,null,false);
        var config=config();
        if (config==null) return new ScanPage(0,null,false);
        List<UUID> ids;
        UUID next;
        if (kind.equals("NEED_VERSION")) {
            var query=jdbc.sql("""
                    select v.id from need_versions v join learning_needs n on n.current_version_id=v.id
                    where n.status='CONFIRMED' and v.confirmed_at is not null
                    """+(after==null?"":" and v.id>:after")+" order by v.id limit 100 for share of n,v skip locked");
            if (after!=null) query=query.param("after",after);
            ids=query.query(UUID.class).list();
            next=ids.isEmpty()?null:ids.getLast();
        } else {
            var profiles=identity().profiles(after,100);
            ids=profiles.stream().map(EmbeddingsIdentity.Profile::profileId).toList();
            next=profiles.isEmpty()?null:profiles.getLast().tutorId();
        }
        int count=0;
        for (UUID id:ids) {
            try {
                var subject=subject(kind,id);
                if (subject!=null) count+=enqueue(subject,config);
            } catch (ApiException ex) {
                if (!ex.code().equals("EMBEDDING_FAMILY_LIMIT")) throw ex;
                jdbc.sql("update embedding_tasks set state='FAILED',lease_until=null,updated_at=? where subject_kind=? and subject_id=? and state in ('QUEUED','LEASED')")
                        .params(at(now()),kind,id).update();
                LOG.warn("Embedding subject {} failed: {}",id,ex.code());
            }
        }
        return new ScanPage(count,next,ids.size()==100);
    }

    private int enqueue(Subject subject, Config config) {
        // A confirmation queues an unresolved fingerprint; resolve it only after name filtering is available.
        String table = subject.kind().equals("NEED_VERSION") ? "need_version_embeddings" : "tutor_profile_embeddings";
        String column = subject.kind().equals("NEED_VERSION") ? "need_version_id" : "profile_id";
        if (jdbc.sql("select exists(select 1 from " + table + " where " + column
                + "=? and config_version=? and content_sha256=?)")
                .params(subject.id(), config.version(), subject.content().sha()).query(Boolean.class).single()) {
            jdbc.sql("delete from embedding_tasks where subject_kind=? and subject_id=? and config_version=? and content_sha256=? and state='QUEUED'")
                    .params(subject.kind(), subject.id(), config.version(), PENDING_SHA).update();
            return 0;
        }
        boolean existing=jdbc.sql("select exists(select 1 from embedding_tasks where subject_kind=? and subject_id=? and config_version=? and content_sha256=?)")
                .params(subject.kind(),subject.id(),config.version(),subject.content().sha()).query(Boolean.class).single();
        if (existing) {
            jdbc.sql("delete from embedding_tasks where subject_kind=? and subject_id=? and config_version=? and content_sha256=? and state='QUEUED'")
                    .params(subject.kind(),subject.id(),config.version(),PENDING_SHA).update();
        } else {
            int resolved=jdbc.sql("update embedding_tasks set content_sha256=?,updated_at=? where subject_kind=? and subject_id=? and config_version=? and content_sha256=? and state='QUEUED'")
                    .params(subject.content().sha(),at(now()),subject.kind(),subject.id(),config.version(),PENDING_SHA).update();
            if (resolved>0) return 0;
            boolean pendingLeased=jdbc.sql("select exists(select 1 from embedding_tasks where subject_kind=? and subject_id=? and config_version=? and content_sha256=? and state='LEASED')")
                    .params(subject.kind(),subject.id(),config.version(),PENDING_SHA).query(Boolean.class).single();
            if (pendingLeased) return 0;
        }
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
        try { return tx.execute(s -> {
            var config = config();
            var seen = find(id, false);
            var subject = subject(seen.kind(), seen.subjectId());
            var task = find(id, true);
            if (subject!=null && task.sha().equals(PENDING_SHA) && task.token()==token && config!=null && task.config().equals(config.version())) {
                leased(task);
                boolean duplicate=jdbc.sql("select exists(select 1 from embedding_tasks where subject_kind=? and subject_id=? and config_version=? and content_sha256=? and id<>?)")
                        .params(task.kind(),task.subjectId(),task.config(),subject.content().sha(),id).query(Boolean.class).single();
                if (duplicate) throw stale();
                jdbc.sql("update embedding_tasks set content_sha256=?,updated_at=? where id=?")
                        .params(subject.content().sha(),at(now()),id).update();
                task=find(id,true);
            }
            fresh(task, subject, config, token);
            leased(task);
            return new Input(task.kind(), task.subjectId(), subject.content().text(), task.sha(),
                    config.version(), config.model(), config.dimensions());
        });
        } catch (ApiException ex) {
            if (ex.code().equals("EMBEDDING_FAMILY_LIMIT")) {
                tx.executeWithoutResult(s -> jdbc.sql("update embedding_tasks set state='FAILED',lease_until=null,updated_at=? where id=? and lease_token=? and state='LEASED'")
                        .params(at(now()),id,token).update());
                LOG.warn("Embedding task {} failed: {}",id,ex.code());
            }
            throw ex;
        }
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
                    EmbeddingText.build(profile))).orElse(null);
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
