package com.tutorbridge.materials.access.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.materials.access.api.RevocationImpact;
import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.platform.api.*;
import jakarta.validation.constraints.*;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.*;
import java.util.*;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/** TX09: class -> source -> grants/ledger/receipt. No storage or network I/O in the transaction. */
@Service
public class MaterialGrants {
    public enum Audience { OWNER, CLASS_TUTOR, CLASS_MEMBERS, ACCOUNT }
    public enum Capability { VIEW_ORIGINAL, DOWNLOAD_ORIGINAL, USE_AI, READ_DERIVATIVE }
    public record Input(@NotNull Audience audience, UUID accountId, @NotNull Capability capability,
            @NotBlank @Size(max=500) String basis, Instant expiresAt) {
        public Input {
            if(expiresAt!=null) expiresAt=expiresAt.truncatedTo(java.time.temporal.ChronoUnit.MICROS);
        }
    }
    public record Grant(UUID id, UUID materialVersionId, Audience audience, Capability capability,
            long accessEpoch, UUID accountId, Instant expiresAt) {}
    public record Revocation(UUID materialVersionId, long newAccessEpoch, boolean derivativesBlocked,
            List<UUID> affectedPlanVersionIds) {}
    public record Result<T>(T body,long revision,UUID operationId) {}
    private final JdbcClient jdbc;
    private final SourceVersions sources;
    private final Parties parties;
    private final CommandReceipts receipts;
    private final Outbox outbox;
    private final AuditEvents audit;
    private final TransactionOperations tx;
    private final Clock clock;
    private final ObjectProvider<RevocationImpact> impacts;
    private final IdGenerator ids;
    public MaterialGrants(JdbcClient jdbc,SourceVersions sources,Parties parties,CommandReceipts receipts,
            Outbox outbox,AuditEvents audit,TransactionOperations tx,Clock clock,ObjectProvider<RevocationImpact> impacts,IdGenerator ids) {
        this.jdbc=jdbc; this.sources=sources; this.parties=parties; this.receipts=receipts;
        this.outbox=outbox; this.audit=audit; this.tx=tx; this.clock=clock; this.impacts=impacts;
        this.ids=ids;
    }
    public Result<Page<Grant>> list(Actor actor,UUID id,String cursorValue,Integer requestedLimit) {
        var source=sources.owned(actor,id,false);
        int limit=Page.limit(requestedLimit);
        var cursor=Cursor.decode(cursorValue);
        var query=jdbc.sql("select * from material_grants where material_version_id=:id and revoked_at is null"
                +" and (expires_at is null or expires_at>:now)"+(cursor==null?"":" and id>:after")+" order by id limit :limit")
                .param("id",id).param("now",at(clock.instant())).param("limit",limit+1);
        if(cursor!=null) query=query.param("after",cursor.id());
        var rows=query.query((rs,n)->grant(rs,source.epoch())).list();
        return new Result<>(Page.of(rows,limit,g->new Cursor(Instant.EPOCH,g.id())),source.revision(),null);
    }
    public Result<Grant> grant(Actor actor,UUID id,IdempotencyKey key,long expected,Input input) {
        return tx.execute(status->{
            var source=sources.owned(actor,id,true);
            var receipt=receipts.begin(actor.accountId(),"GRANT_MATERIAL",key.value(),Map.of("id",id,"revision",expected,"input",input));
            if(receipt.replay()) {
                var row=jdbc.sql("select * from material_grants where id=? and revoked_at is null and (expires_at is null or expires_at>?)")
                        .params(receipt.resultId(),at(clock.instant())).query((rs,n)->grant(rs,rs.getObject("granted_epoch",Long.class)==null?
                                source.epoch():rs.getLong("granted_epoch"))).optional().orElseThrow(MaterialGrants::missing);
                readable(source); return new Result<>(row,source.revision(),receipt.id());
            }
            checkRevision(source,expected); active(source); readable(source);
            if((input.audience()==Audience.ACCOUNT)!=(input.accountId()!=null)
                    || input.expiresAt()!=null && !input.expiresAt().isAfter(clock.instant())) throw invalid();
            if(input.audience()==Audience.ACCOUNT && !input.accountId().equals(source.ownerId())
                    && !parties.lockOwnStudent(input.accountId(),source.classroom().studentId())) throw missing();
            UUID grantId=ids.generateId();
            jdbc.sql("""
                    insert into material_grants(id,material_version_id,class_id,audience,account_id,capability,basis,granted_by,expires_at,granted_epoch)
                    values (?,?,?,?,?,?,?,?,?,?)
                    """).params(grantId,id,source.classroom().classId(),input.audience().name(),input.accountId(),
                            input.capability().name(),input.basis(),actor.accountId(),input.expiresAt()==null?null:at(input.expiresAt()),source.epoch()+1).update();
            sources.advance(id,false);
            event(actor,receipt.id(),id,"MATERIAL_GRANTED",source.epoch()+1);
            receipts.succeed(receipt.id(),"MATERIAL_GRANT",grantId);
            return new Result<>(new Grant(grantId,id,input.audience(),input.capability(),source.epoch()+1,
                    input.accountId(),input.expiresAt()),source.revision()+1,receipt.id());
        });
    }
    public Result<Revocation> revoke(Actor actor,UUID id,IdempotencyKey key,long expected,String reason) {
        return tx.execute(status->{
            var source=sources.owned(actor,id,true);
            var receipt=receipts.begin(actor.accountId(),"REVOKE_MATERIAL",key.value(),Map.of("id",id,"revision",expected,"reason",reason));
            if(receipt.replay()) {
                var result=jdbc.sql("select new_epoch,affected_plan_version_ids from revocation_ledger where command_id=?")
                        .param(receipt.id()).query((rs,n)->new Revocation(id,rs.getLong(1),true,
                                Arrays.asList((UUID[])rs.getArray(2).getArray()))).single();
                return new Result<>(result,source.revision(),receipt.id());
            }
            checkRevision(source,expected);
            if(source.state().equals("REVOKED") || source.state().equals("DELETED")) throw conflict();
            var affected=impact(id);
            jdbc.sql("update material_grants set revoked_at=? where material_version_id=? and revoked_at is null")
                    .params(at(clock.instant()),id).update();
            sources.advance(id,true);
            ledger(actor,id,receipt.id(),source.epoch()+1,"SOURCE_REVOKED",affected);
            event(actor,receipt.id(),id,"MATERIAL_REVOKED",source.epoch()+1);
            receipts.succeed(receipt.id(),"MATERIAL_VERSION",id);
            return new Result<>(new Revocation(id,source.epoch()+1,true,affected),source.revision()+1,receipt.id());
        });
    }
    public Result<UUID> revokeGrant(Actor actor,UUID id,UUID grantId,IdempotencyKey key,long expected,String reason) {
        return tx.execute(status->{
            var source=sources.owned(actor,id,true);
            var receipt=receipts.begin(actor.accountId(),"REVOKE_MATERIAL_GRANT",key.value(),
                    Map.of("id",id,"grantId",grantId,"revision",expected,"reason",reason));
            if(receipt.replay()) return new Result<>(receipt.id(),source.revision(),receipt.id());
            checkRevision(source,expected);
            var found=jdbc.sql("select id from material_grants where id=? and material_version_id=? for update")
                    .params(grantId,id).query(UUID.class).optional();
            if(found.isEmpty()) throw missing();
            var affected=impact(id);
            int changed=jdbc.sql("update material_grants set revoked_at=? where id=? and revoked_at is null")
                    .params(at(clock.instant()),grantId).update();
            if(changed==0) throw conflict();
            sources.advance(id,false);
            ledger(actor,id,receipt.id(),source.epoch()+1,"GRANT_REVOKED",affected);
            event(actor,receipt.id(),id,"MATERIAL_GRANT_REVOKED",source.epoch()+1);
            receipts.succeed(receipt.id(),"MATERIAL_VERSION",id);
            return new Result<>(receipt.id(),source.revision()+1,receipt.id());
        });
    }
    private List<UUID> impact(UUID id) {
        var impact=impacts.getIfAvailable();
        if(impact==null) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"REVOCATION_UNAVAILABLE","Chưa có bộ xử lý tác động thu hồi.");
        var affected=impact.markAffected(id).stream().distinct().sorted().toList();
        if(affected.size()>200) throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"REVOCATION_LIMIT","Cần xử lý thêm các bài soạn bị ảnh hưởng.");
        return affected;
    }
    private void ledger(Actor actor,UUID id,UUID command,long epoch,String code,List<UUID> affected) {
        jdbc.sql("""
                insert into revocation_ledger(id,material_version_id,new_epoch,reason_code,revoked_by,revoked_at,command_id,affected_plan_version_ids)
                values (?,?,?,?,?,?,?,string_to_array(?,',')::uuid[])
                """).params(ids.generateId(),id,epoch,code,actor.accountId(),at(clock.instant()),command,
                        affected.stream().map(UUID::toString).collect(java.util.stream.Collectors.joining(","))).update();
    }
    private void event(Actor actor,UUID command,UUID id,String type,long epoch) {
        outbox.publish("MATERIAL_VERSION",id,type,Map.of("materialVersionId",id,"accessEpoch",epoch),type+":"+command);
        audit.record(actor.accountId(),command,type,"MATERIAL_VERSION",id,"SUCCEEDED");
    }
    private static Grant grant(ResultSet rs,long epoch) throws SQLException {
        var expires=rs.getTimestamp("expires_at");
        return new Grant(rs.getObject("id",UUID.class),rs.getObject("material_version_id",UUID.class),
                Audience.valueOf(rs.getString("audience")),Capability.valueOf(rs.getString("capability")),epoch,
                rs.getObject("account_id",UUID.class),expires==null?null:expires.toInstant());
    }
    private static OffsetDateTime at(Instant time) { return time.atOffset(ZoneOffset.UTC); }
    private static void checkRevision(SourceVersions.Version source,long expected) {
        if(source.revision()!=expected) throw WritePrecondition.stale();
    }
    private static void readable(SourceVersions.Version source) {
        if(!source.state().equals("REVIEW") && !source.state().equals("READY")) throw conflict();
    }
    private static void active(SourceVersions.Version source) {
        if(!Set.of("WAITING","ACTIVE").contains(source.classroom().status())) throw conflict();
    }
    private static ApiException invalid() { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Thông tin cấp quyền không hợp lệ."); }
    private static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"MATERIAL_NOT_FOUND","Không tìm thấy học liệu hoặc quyền."); }
    private static ApiException conflict() { return new ApiException(HttpStatus.CONFLICT,"MATERIAL_STATE_CONFLICT","Trạng thái học liệu hoặc quyền đã thay đổi."); }
}
