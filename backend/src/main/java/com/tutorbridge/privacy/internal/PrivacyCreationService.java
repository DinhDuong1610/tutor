package com.tutorbridge.privacy.internal;

import com.tutorbridge.classes.api.ClassesErasure;
import com.tutorbridge.identity.api.IdentityErasure;
import com.tutorbridge.materials.source.api.SourceErasure;
import com.tutorbridge.materials.source.api.SourceOwners;
import com.tutorbridge.platform.api.*;
import java.time.Clock;
import java.time.Instant;
import java.sql.Timestamp;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/** DB intent -> durable independent tombstones -> atomic block/tasks/receipt. No secret in receipts. */
@Service
public class PrivacyCreationService {
    public record Input(String scope, UUID subjectId, String reauthToken) {
        @Override public String toString() { return "PrivacyRequestInput[redacted]"; }
    }
    record Intent(UUID id, UUID requester, String scope, UUID subject, UUID command, Instant created) {}
    private final JdbcClient jdbc;
    private final TransactionTemplate tx;
    private final IdentityErasure identity;
    private final SourceErasure sources;
    private final SourceOwners owners;
    private final ClassesErasure classes;
    private final CommandReceipts receipts;
    private final AuditEvents audit;
    private final PrivacyRequestsRepository requests;
    private final ErasureRestoreGate gate;
    private final Clock clock;
    private final org.springframework.util.IdGenerator ids;
    public PrivacyCreationService(JdbcClient jdbc, TransactionTemplate tx, IdentityErasure identity,
            SourceErasure sources, SourceOwners owners, ClassesErasure classes, CommandReceipts receipts,
            AuditEvents audit, PrivacyRequestsRepository requests, ErasureRestoreGate gate, Clock clock,org.springframework.util.IdGenerator ids) {
        this.jdbc=jdbc; this.tx=tx; this.identity=identity; this.sources=sources; this.owners=owners;
        this.classes=classes; this.receipts=receipts; this.audit=audit; this.requests=requests; this.gate=gate; this.clock=clock; this.ids=ids;
    }
    public Receipted<PrivacyRequestsRepository.Request> create(Actor actor, IdempotencyKey key, Input input) {
        if (input!=null && "STUDENT".equals(input.scope()))
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED",
                    "Để xóa hồ sơ con, vui lòng gửi yêu cầu hỗ trợ.");
        if (input==null || input.subjectId()==null || input.scope()==null
                || !Set.of("ACCOUNT","MATERIAL_VERSION").contains(input.scope())
                || input.reauthToken()==null || input.reauthToken().isBlank() || input.reauthToken().length()>256) throw invalid();
        Intent intent=tx.execute(s -> {
            authorize(actor,input.scope(),input.subjectId());
            if (input.scope().equals("MATERIAL_VERSION")) {
                var source=owners.of(List.of(input.subjectId())).get(input.subjectId());
                if (source==null) throw missing();
                classes.lock(source.classId()).orElseThrow(PrivacyCreationService::missing);
                var locked=owners.lock(input.subjectId()).orElseThrow(PrivacyCreationService::missing);
                if (!locked.ownerAccountId().equals(actor.accountId())) throw missing();
            }
            var receipt=receipts.begin(actor.accountId(),"CREATE_PRIVACY_REQUEST",key.value(),
                    Map.of("scope",input.scope(),"subjectId",input.subjectId()));
            var existing=intentForCommand(receipt.id());
            authorize(actor,input.scope(),input.subjectId());
            if (existing.isPresent()) return existing.get();
            if (!identity.consumeReauthentication(actor.accountId(),input.reauthToken()))
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"REAUTH_REQUIRED","Vui lòng xác thực lại tài khoản.");
            authorize(actor,input.scope(),input.subjectId());
            if (jdbc.sql("select exists(select 1 from privacy_creation_intents where scope=? and subject_id=?)")
                    .params(input.scope(),input.subjectId()).query(Boolean.class).single())
                throw new ApiException(HttpStatus.CONFLICT,"PRIVACY_REQUEST_EXISTS","Đã có yêu cầu xóa cho đối tượng này.");
            var result=new Intent(ids.generateId(),actor.accountId(),input.scope(),input.subjectId(),receipt.id(),clock.instant());
            jdbc.sql("insert into privacy_creation_intents(id,requester_id,scope,subject_id,command_id,created_at) values (?,?,?,?,?,?)")
                    .params(result.id(),result.requester(),result.scope(),result.subject(),result.command(),Timestamp.from(result.created())).update();
            return result;
        });
        finish(intent);
        return tx.execute(s -> new Receipted<>(requests.reports(List.of(requests.find(intent.id()).orElseThrow()),false).getFirst(),intent.command()));
    }
    private void authorize(Actor actor,String scope,UUID subject) {
        if (actor.role()!=Actor.Role.PARENT && actor.role()!=Actor.Role.TUTOR || !identity.status(actor.accountId()).equals("ACTIVE")) throw missing();
        if (scope.equals("ACCOUNT")) { if (!subject.equals(actor.accountId())) throw missing(); }
        else if (!owners.of(List.of(subject)).containsKey(subject)
                || !owners.of(List.of(subject)).get(subject).ownerAccountId().equals(actor.accountId())) throw missing();
    }
    Optional<Intent> intentForCommand(UUID id) {
        return jdbc.sql("select * from privacy_creation_intents where command_id=?").param(id).query((rs,n) ->
                new Intent(rs.getObject("id",UUID.class),rs.getObject("requester_id",UUID.class),rs.getString("scope"),
                        rs.getObject("subject_id",UUID.class),id,rs.getTimestamp("created_at").toInstant())).optional();
    }
    public int resume() {
        var commands=jdbc.sql("select command_id from privacy_creation_intents where completed_at is null order by created_at,id limit 20")
                .query(UUID.class).list();
        int done=0;
        for (var command:commands) {
            try { finish(intentForCommand(command).orElseThrow()); done++; }
            catch (RuntimeException e) { /* Durable intent remains pending; no secrets or subject data logged. */ }
        }
        return done;
    }
    private List<UUID> sourceIds(Intent i) {
        if (i.scope().equals("MATERIAL_VERSION")) return List.of(i.subject());
        var all=new ArrayList<UUID>(); UUID after=null;
        for (;;) {
            var page=sources.ownedVersions(i.subject(),after,200); all.addAll(page);
            if (page.size()<200) return List.copyOf(all);
            after=page.getLast();
        }
    }
    private List<UUID> classIds(Intent i, List<UUID> versions) {
        var all=new TreeSet<UUID>();
        if (i.scope().equals("ACCOUNT")) {
            UUID after=null;
            for (;;) {
                var page=classes.accountClasses(i.subject(),after,200);
                for (var id:page) if (classes.scope(id).filter(c -> c.containsAccount(i.subject())).isPresent()) all.add(id);
                if (page.size()<200) break;
                after=page.getLast();
            }
        }
        for (int at=0;at<versions.size();at+=200)
            owners.of(versions.subList(at,Math.min(at+200,versions.size()))).values().forEach(o -> all.add(o.classId()));
        return List.copyOf(all);
    }
    void finish(Intent i) {
        if (requests.find(i.id()).isPresent()) return;
        // Append before blocking. A crash here is safe: restore reapplies these independent tombstones.
        var ledger=gate.ledger();
        for (int attempt=0;attempt<3;attempt++) {
            var versions=sourceIds(i); var classIds=classIds(i,versions);
            String proof=gate.append(i.scope(),i.subject(),i.created());
            for (var id:versions) gate.append("MATERIAL_VERSION",id,i.created());
            boolean finished=Boolean.TRUE.equals(tx.execute(s -> {
                for (var id:classIds) classes.lock(id).orElseThrow();
                var intent=jdbc.sql("select completed_at is not null from privacy_creation_intents where id=? for update")
                        .param(i.id()).query(Boolean.class).single();
                if (intent) return true;
                Instant now=clock.instant();
                if (i.scope().equals("ACCOUNT")) {
                    classes.prepareEnd(classIds);
                    for (var id:classIds) classes.endForErasure(id,i.subject(),i.command(),now);
                }
                identity.lockAccount(i.requester());
                // Account/class resource locks fence new confirmations and uploads before checking the ledger set.
                if (!versions.equals(sourceIds(i)) || !classIds.equals(classIds(i,versions))) { s.setRollbackOnly(); return false; }
                for (var id:versions) sources.reapplySourceBlock(id,1);
                if (i.scope().equals("ACCOUNT")) identity.reapplyAccountBlock(i.subject());
                UUID ledgerId=ids.generateId();
                jdbc.sql("insert into deletion_ledger(id,subject_type,subject_digest,requested_at,active_due_at) values (?,?,?,?,?)")
                        .params(ledgerId,i.scope(),ledger.digest(i.scope(),i.subject()),Timestamp.from(i.created()),Timestamp.from(i.created().plusSeconds(7L*86400))).update();
                jdbc.sql("""
                        insert into privacy_requests(id,requester_id,scope,subject_id,state,requested_at,blocked_at,active_due_at,deletion_ledger_id)
                        values (?,?,?,?,'BLOCKED_PENDING_PURGE',?,?,?,?)
                        """).params(i.id(),i.requester(),i.scope(),i.subject(),Timestamp.from(i.created()),Timestamp.from(now),
                                Timestamp.from(i.created().plusSeconds(7L*86400)),ledgerId).update();
                for (var id:versions) jdbc.sql("insert into privacy_request_sources values (?,?)").params(i.id(),id).update();
                for (var id:classIds) jdbc.sql("insert into privacy_request_classes values (?,?)").params(i.id(),id).update();
                jdbc.sql("""
                        insert into privacy_store_tasks(request_id,store,state)
                        select ?,store,'PENDING' from unnest(array['DB_CONTENT','OBJECTS_AND_VERSIONS','SEGMENTS',
                        'RETRIEVAL_INDEX','CACHE','DERIVATIVES']) store
                        """).param(i.id()).update();
                jdbc.sql("insert into privacy_ledger_exports(id,deletion_ledger_id,state,exported_at,external_receipt) values (?,?,'CONFIRMED',?,?)")
                        .params(ids.generateId(),ledgerId,Timestamp.from(now),proof).update();
                jdbc.sql("update privacy_creation_intents set completed_at=?,external_receipt=? where id=?")
                        .params(Timestamp.from(now),proof,i.id()).update();
                audit.record(i.requester(),i.command(),"PRIVACY_REQUEST_CREATED","PRIVACY_REQUEST",i.id(),"BLOCKED_PENDING_PURGE");
                // A durable intent outlives the seven-day receipt retention window (INV-26).
                if (jdbc.sql("select exists(select 1 from command_receipts where id=? and state='PROCESSING')")
                        .param(i.command()).query(Boolean.class).single())
                    receipts.succeed(i.command(),"PRIVACY_REQUEST",i.id());
                return true;
            }));
            if (finished) return;
        }
        throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"PRIVACY_REQUEST_PENDING","Yêu cầu đang được xử lý. Vui lòng tra lại trạng thái.");
    }
    static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"PRIVACY_SUBJECT_NOT_FOUND","Không tìm thấy đối tượng trong quyền."); }
    static ApiException invalid() { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Phạm vi xóa không hợp lệ."); }
}
