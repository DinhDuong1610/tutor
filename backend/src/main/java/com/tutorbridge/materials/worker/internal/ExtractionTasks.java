package com.tutorbridge.materials.worker.internal;

import com.tutorbridge.materials.source.api.ExtractionSources;
import com.tutorbridge.platform.api.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/** TX08 lease/fencing state. Source API takes class/version locks before we lock worker_tasks. */
@Service
public class ExtractionTasks {
    public record Claim(@NotNull @Size(min=1,max=100) @Pattern(regexp="[A-Za-z0-9._-]+") String workerId,
            @NotNull @Size(min=1,max=3) List<@Pattern(regexp="EXTRACTION|PLAN_DRAFT|EMBEDDING") String> kinds) {}
    public record Fence(@NotNull @Min(1) Long fencingToken) {}
    public record Text(@Min(1) int ordinal,@NotNull @Size(min=1,max=600) String locator,
            @NotNull String text) {}
    public record Result(@NotNull @Min(1) Long fencingToken,@NotBlank @Size(max=200) String extractionVersion,
            @Min(1) @Max(100) Integer pdfPages,@Min(1) @Max(200000) int extractedCharacters,
            @NotNull @Size(max=100) List<@Min(1) @Max(100) Integer> lowTextPages,
            @NotNull @Size(min=1,max=2000) List<@Valid Text> segments) {}
    public enum FailureCode { MEDIA_MISMATCH,CORRUPT,ENCRYPTED,ACTIVE_CONTENT,NO_TEXT,TOO_MANY_PAGES,
        TOO_MANY_CHARACTERS,ARCHIVE_LIMIT,CHECKSUM_MISMATCH,EXTRACTOR_TIMEOUT,EXTRACTOR_ERROR }
    public record Failure(@NotNull @Min(1) Long fencingToken,@NotNull FailureCode code,@Size(max=100) String extractionVersion) {}
    public record Lease(Instant leaseUntil,Instant deadlineAt) {}
    public record Limits(int maxPdfPages,int maxCharacters) {}
    public record Subject(UUID materialVersionId,String mediaType,int sizeBytes,String sha256,Limits limits) {}
    public record Claimed(UUID taskId,String kind,long fencingToken,Instant leaseUntil,Instant deadlineAt,Subject extraction,Object planDraft) {}
    public record Outcome(UUID taskId,String state) {}
    public record File(byte[] bytes,String mediaType) {}
    private record Task(UUID id,UUID versionId,long epoch,String state,long token,int attempts,Instant createdAt,
            Instant deadline,Instant lease,String resultHash,String resultState) {}
    private record Locked(Task task,ExtractionSources.Source source) {}
    private final JdbcClient jdbc;
    private final ExtractionSources sources;
    private final TransactionOperations tx;
    private final Clock clock;
    private final IdGenerator ids;
    private final Duration leaseDuration;
    private final Duration deadlineDuration;
    public ExtractionTasks(JdbcClient jdbc,ExtractionSources sources,TransactionOperations tx,Clock clock,IdGenerator ids,
            @Value("${tutorbridge.materials.extraction.lease:PT30S}") Duration leaseDuration,
            @Value("${tutorbridge.materials.extraction.deadline:PT120S}") Duration deadlineDuration) {
        if(leaseDuration.isNegative() || leaseDuration.isZero() || deadlineDuration.isNegative() || deadlineDuration.isZero())
            throw new IllegalArgumentException("Extraction lease and deadline must be positive");
        this.jdbc=jdbc; this.sources=sources; this.tx=tx; this.clock=clock; this.ids=ids;
        this.leaseDuration=leaseDuration; this.deadlineDuration=deadlineDuration;
    }
    public void enqueue(UUID versionId) {
        tx.executeWithoutResult(s -> {
            var source=sources.lock(versionId);
            if(!source.eligible() || !source.state().equals("PROCESSING")) return;
            var now=now();
            jdbc.sql("""
                    insert into worker_tasks(id,material_version_id,source_epoch,created_at,deadline_at)
                    values (?,?,?,?,?) on conflict(material_version_id) do nothing
                    """).params(ids.generateId(),versionId,source.epoch(),at(now),at(now.plus(deadlineDuration))).update();
        });
    }
    public Claimed claim(Claim input) {
        if(new HashSet<>(input.kinds()).size()!=input.kinds().size()) throw bad();
        if(!input.kinds().contains("EXTRACTION")) return null;
        // Read candidates without locks; for each candidate take source first, then SKIP LOCKED task.
        // Recheck state under that task lock: two claimers can never hand out the same attempt.
        for(UUID id:jdbc.sql("select id from worker_tasks where state='QUEUED' order by created_at,id limit 100").query(UUID.class).list()) {
            Claimed claimed;
            try {
                claimed=tx.execute(s -> {
                Task seen=find(id,false,false);
                var source=sources.lock(seen.versionId());
                Task task=find(id,true,true);
                if(task==null || !task.state().equals("QUEUED")) return null;
                if(!validSource(task,source)) { cancel(task); return null; }
                if(!now().isBefore(task.deadline())) { timeout(task); return null; }
                Instant until=lease(task.deadline());
                jdbc.sql("""
                        update worker_tasks set state='RUNNING',worker_id=?,fencing_token=fencing_token+1,
                          attempts=attempts+1,lease_until=?,result_sha256=null,result_state=null where id=?
                        """).params(input.workerId(),at(until),id).update();
                return new Claimed(id,"EXTRACTION",task.token()+1,until,task.deadline(),
                        new Subject(source.id(),source.mediaType(),source.sizeBytes(),source.sha256(),new Limits(100,200000)),null);
                });
            } catch(ApiException denied) {
                // An account can lose access while waiting for the class lock. Roll back before skipping it.
                if(denied.status()==HttpStatus.NOT_FOUND) continue;
                throw denied;
            }
            if(claimed!=null) return claimed;
        }
        return null;
    }
    public Lease heartbeat(UUID id,long token) {
        return tx.execute(s -> {
            var locked=lock(id); running(locked,token);
            Instant until=lease(locked.task().deadline());
            jdbc.sql("update worker_tasks set lease_until=? where id=?").params(at(until),id).update();
            return new Lease(until,locked.task().deadline());
        });
    }
    public File file(UUID id,long token) throws IOException {
        var seen=tx.execute(s -> { var locked=lock(id); running(locked,token); return locked; });
        byte[] bytes=sources.file(seen.source().id());
        tx.executeWithoutResult(s -> { var locked=lock(id); running(locked,token); });
        return new File(bytes,seen.source().mediaType());
    }
    public Outcome submit(UUID id,Result input) {
        String hash=CanonicalJson.sha256(Map.of("extraction",input));
        return tx.execute(s -> {
            var locked=lock(id); var task=locked.task();
            Outcome replay=replay(locked,input.fencingToken(),hash);
            if(replay!=null) return replay;
            running(locked,input.fencingToken());
            validate(locked.source(),input);
            sources.extracted(task.versionId(),input.extractionVersion(),input.pdfPages(),input.extractedCharacters(),
                    input.lowTextPages(),input.segments().stream().map(t->new ExtractionSources.Segment(t.ordinal(),t.locator(),t.text())).toList());
            finish(task,"COMPLETED",hash,null);
            return new Outcome(id,"COMPLETED");
        });
    }
    public Outcome fail(UUID id,Failure input) {
        String hash=CanonicalJson.sha256(Map.of("failure",input));
        return tx.execute(s -> {
            var locked=lock(id); var task=locked.task();
            Outcome replay=replay(locked,input.fencingToken(),hash);
            if(replay!=null) return replay;
            running(locked,input.fencingToken());
            boolean retry=(input.code()==FailureCode.EXTRACTOR_ERROR || input.code()==FailureCode.EXTRACTOR_TIMEOUT) && task.attempts()<3;
            String state=retry?"QUEUED":"FAILED";
            if(!retry) sources.failed(task.versionId(),input.code().name(),input.extractionVersion());
            finish(task,state,hash,input.code().name());
            return new Outcome(id,state);
        });
    }
    public int sweep() {
        var now=now();
        var due=jdbc.sql("""
                select id from worker_tasks where state in ('QUEUED','RUNNING')
                  and (deadline_at<=? or lease_until<=?) order by deadline_at,id limit 100
                """).params(at(now),at(now)).query(UUID.class).list();
        int count=0;
        for(UUID id:due) {
            Boolean changed=tx.execute(s -> {
                var locked=lock(id); var task=locked.task();
                if(!Set.of("QUEUED","RUNNING").contains(task.state())) return false;
                if(!validSource(task,locked.source())) { cancel(task); return true; }
                if(!now.isBefore(task.deadline())) { timeout(task); return true; }
                if(task.lease()==null || now.isBefore(task.lease())) return false;
                if(task.attempts()<3) {
                    jdbc.sql("update worker_tasks set state='QUEUED',lease_until=null,worker_id=null,result_sha256=null,result_state=null where id=?")
                            .param(id).update();
                } else {
                    sources.failed(task.versionId(),"EXTRACTOR_TIMEOUT",null);
                    finish(task,"FAILED",null,"EXTRACTOR_TIMEOUT");
                }
                return true;
            });
            if(Boolean.TRUE.equals(changed)) count++;
        }
        return count;
    }
    private Locked lock(UUID id) {
        Task seen=find(id,false,false);
        var source=sources.lock(seen.versionId());
        return new Locked(find(id,true,false),source);
    }
    private Outcome replay(Locked locked,long token,String hash) {
        Task task=locked.task();
        fence(task,token);
        if(task.resultHash()==null) return null;
        if(!task.resultHash().equals(hash) || !locked.source().eligible() || locked.source().epoch()!=task.epoch()
                || Set.of("REVOKED","DELETED").contains(locked.source().state())) throw closed();
        return new Outcome(task.id(),task.resultState());
    }
    private void running(Locked locked,long token) {
        Task task=locked.task(); fence(task,token);
        Instant now=now();
        if(!task.state().equals("RUNNING") || task.lease()==null || !now.isBefore(task.lease())
                || !now.isBefore(task.deadline()) || !validSource(task,locked.source())) throw closed();
    }
    private boolean validSource(Task task,ExtractionSources.Source source) {
        return source.eligible() && source.state().equals("PROCESSING") && source.epoch()==task.epoch();
    }
    private void fence(Task task,long token) {
        if(task.token()!=token) throw new ApiException(HttpStatus.CONFLICT,"STALE_FENCING","Tác vụ đã được giao lại.");
    }
    private void finish(Task task,String state,String hash,String code) {
        jdbc.sql("update worker_tasks set state=?,lease_until=null,result_sha256=?,result_state=?,failure_code=? where id=?")
                .params(state,hash,state,code,task.id()).update();
    }
    private void cancel(Task task) {
        jdbc.sql("update worker_tasks set state='CANCELLED',lease_until=null where id=?").param(task.id()).update();
    }
    private void timeout(Task task) {
        sources.failed(task.versionId(),"EXTRACTOR_TIMEOUT",null);
        jdbc.sql("update worker_tasks set state='TIMED_OUT',lease_until=null,failure_code='EXTRACTOR_TIMEOUT' where id=?").param(task.id()).update();
    }
    private Task find(UUID id,boolean lock,boolean skip) {
        return jdbc.sql("select * from worker_tasks where id=?"+(lock?" for update"+(skip?" skip locked":""):""))
                .param(id).query((rs,n)->new Task(rs.getObject("id",UUID.class),rs.getObject("material_version_id",UUID.class),
                        rs.getLong("source_epoch"),rs.getString("state"),rs.getLong("fencing_token"),rs.getInt("attempts"),
                        rs.getTimestamp("created_at").toInstant(),rs.getTimestamp("deadline_at").toInstant(),
                        rs.getTimestamp("lease_until")==null?null:rs.getTimestamp("lease_until").toInstant(),
                        rs.getString("result_sha256"),rs.getString("result_state"))).optional().orElseGet(()->{
                            if(skip) return null;
                            throw new ApiException(HttpStatus.NOT_FOUND,"TASK_NOT_FOUND","Không tìm thấy tác vụ.");
                        });
    }
    private void validate(ExtractionSources.Source source,Result input) {
        if(input.segments().isEmpty() || input.segments().size()>2000 || input.extractedCharacters()<1 || input.extractedCharacters()>200000
                || input.extractionVersion()==null || input.extractionVersion().isBlank()
                || input.extractionVersion().codePointCount(0,input.extractionVersion().length())>100) throw bad();
        boolean pdf=source.mediaType().equals("application/pdf");
        if(pdf && (input.pdfPages()==null || input.pdfPages()<1 || input.pdfPages()>100)
                || !pdf && (input.pdfPages()!=null || !input.lowTextPages().isEmpty())) throw bad();
        if(new HashSet<>(input.lowTextPages()).size()!=input.lowTextPages().size()
                || input.lowTextPages().stream().anyMatch(p->p==null || p<1 || !pdf || p>input.pdfPages())
                || pdf && input.lowTextPages().size()*2>input.pdfPages()) throw bad();
        long total=0;
        for(int i=0;i<input.segments().size();i++) {
            Text text=input.segments().get(i);
            if(text.ordinal()!=i+1 || text.locator()==null || text.locator().isEmpty()
                    || text.locator().codePointCount(0,text.locator().length())>300
                    || text.text()==null || text.text().isEmpty() || text.text().indexOf('\0')>=0) throw bad();
            total+=text.text().codePointCount(0,text.text().length());
        }
        if(total!=input.extractedCharacters()) throw bad();
    }
    private Instant now() { return clock.instant().truncatedTo(java.time.temporal.ChronoUnit.MICROS); }
    private Instant lease(Instant deadline) { Instant value=now().plus(leaseDuration); return value.isBefore(deadline)?value:deadline; }
    private static OffsetDateTime at(Instant value) { return OffsetDateTime.ofInstant(value,ZoneOffset.UTC); }
    private static ApiException closed() { return new ApiException(HttpStatus.CONFLICT,"TASK_CLOSED","Tác vụ đã đóng hoặc nguồn không còn hợp lệ."); }
    private static ApiException bad() { return new ApiException(HttpStatus.BAD_REQUEST,"INVALID_EXTRACTION","Kết quả trích xuất không hợp lệ."); }
}
