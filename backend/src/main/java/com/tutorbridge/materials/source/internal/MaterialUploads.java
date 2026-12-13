package com.tutorbridge.materials.source.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.platform.api.*;
import jakarta.validation.constraints.*;
import java.io.IOException;
import java.io.InputStream;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.time.temporal.ChronoUnit;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;
import org.springframework.util.IdGenerator;

/** TX07. Class lock serializes the active-version limit with class termination. Storage is outside TX. */
@Service
public class MaterialUploads {
    public record Input(@NotBlank @Size(max=200) String filename,
            @NotNull @Pattern(regexp="application/pdf|application/vnd\\.openxmlformats-officedocument\\.wordprocessingml\\.document") String mediaType,
            @NotNull @Min(1) @Max(10485760) Integer sizeBytes,
            @NotNull @Pattern(regexp="[0-9a-f]{64}") String sha256,
            @NotBlank @Size(max=200) String title, @NotBlank @Size(max=500) String permissionBasis) {}
    public record Row(UUID id, UUID classId, UUID ownerId, String objectKey, String mediaType, int sizeBytes,
            String sha256, String state, long revision, Instant expiresAt) {}
    public record Ticket(Row row, UUID operationId) {}
    public record Result(MaterialReads.MaterialView view, UUID operationId) {}
    private final JdbcClient jdbc;
    private final ClassAccess classes;
    private final CommandReceipts receipts;
    private final TransactionOperations tx;
    private final ObjectStore store;
    private final MaterialContent content;
    private final MaterialReads reads;
    private final Outbox outbox;
    private final Clock clock;
    private final IdGenerator ids;
    public MaterialUploads(JdbcClient jdbc, ClassAccess classes, CommandReceipts receipts,
            TransactionOperations tx, @MaterialStore ObjectStore store, MaterialReads reads,
            Outbox outbox, Clock clock, IdGenerator ids) {
        this.jdbc=jdbc; this.classes=classes; this.receipts=receipts; this.tx=tx;
        this.store=store; this.content=new MaterialContent(store); this.reads=reads;
        this.outbox=outbox; this.clock=clock; this.ids=ids;
    }
    public Ticket create(Actor actor, UUID classId, IdempotencyKey key, Input input) {
        return tx.execute(status -> {
            tutor(actor,classes.lockClass(actor,classId));
            var receipt=receipts.begin(actor.accountId(),"CREATE_MATERIAL_UPLOAD",key.value(),Map.of("classId",classId,"input",input));
            if(receipt.replay()) return new Ticket(owned(actor,receipt.resultId(),true),receipt.id());
            active(classes.readClass(actor,classId));
            int count=jdbc.sql("select count(*) from material_versions where class_id=? and state in ('UPLOADING','PROCESSING','REVIEW','READY')")
                    .param(classId).query(Integer.class).single();
            if(count>=20) throw conflict("MATERIAL_LIMIT_REACHED","Lớp đã đủ 20 phiên bản học liệu đang hoạt động.");
            UUID materialId=ids.generateId(); UUID id=ids.generateId();
            Instant now=clock.instant().truncatedTo(ChronoUnit.MICROS);
            jdbc.sql("insert into materials(id,class_id,owner_id,title) values (?,?,?,?)")
                    .params(materialId,classId,actor.accountId(),input.title()).update();
            jdbc.sql("""
                    insert into material_versions(id,material_id,class_id,version,object_key,media_type,size_bytes,sha256,
                        state,created_at,expires_at,filename,permission_basis)
                    values (?,?,?,1,?,?,?,?,'UPLOADING',?,?,?,?)
                    """).params(id,materialId,classId,ids.generateId().toString(),input.mediaType(),input.sizeBytes(),input.sha256(),
                            at(now),at(now.plusSeconds(60)),input.filename(),input.permissionBasis()).update();
            receipts.succeed(receipt.id(),"MATERIAL_VERSION",id);
            return new Ticket(row(id,false),receipt.id());
        });
    }
    public Result put(Actor actor, UUID id, IdempotencyKey key, String type, String sha, InputStream body) throws IOException {
        Instant arrived=clock.instant();
        Row seen=owned(actor,id,false);
        if(!sameType(seen.mediaType(),type) || !seen.sha256().equals(sha)) throw invalid();
        boolean open=seen.state().equals("UPLOADING");
        boolean inTime=arrived.isBefore(seen.expiresAt());
        // Even a replay hashes its body. A changed body with a reused key is a conflict before storage.
        try(var staged=store.stage(body,seen.sizeBytes())) {
            var payload=Map.of("materialVersionId",id,"bodySha256",staged.sha256());
            Result replay=tx.execute(s -> {
                Row locked=owned(actor,id,true);
                var r=receipts.begin(actor.accountId(),"UPLOAD_MATERIAL_CONTENT",key.value(),payload);
                if(r.replay()) return result(actor,locked.id(),r.id());
                // Roll back the provisional receipt: storage is never part of this transaction.
                s.setRollbackOnly();
                return null;
            });
            if(replay!=null) return replay;
            if(!open) throw closed();
            if(!inTime) throw conflict("MATERIAL_UPLOAD_EXPIRED","Vé tải tệp đã hết hạn.");
            if(staged.size()!=seen.sizeBytes() || !staged.sha256().equals(seen.sha256())
                    || !seen.sha256().equals(sha) || !sameType(seen.mediaType(),type)) throw invalid();
            tx.executeWithoutResult(s -> { Row r=owned(actor,id,true); active(classes.readClass(actor,r.classId())); requireOpen(r); });
            staged.commit(seen.objectKey());
            return tx.execute(s -> {
                Row r=owned(actor,id,true);
                var receipt=receipts.begin(actor.accountId(),"UPLOAD_MATERIAL_CONTENT",key.value(),payload);
                if(!receipt.replay()) {
                    active(classes.readClass(actor,r.classId())); requireOpen(r);
                    receipts.succeed(receipt.id(),"MATERIAL_VERSION",id);
                }
                return result(actor,id,receipt.id());
            });
        }
    }
    public Result complete(Actor actor, UUID id, IdempotencyKey key, long expected, String sha) throws IOException {
        Row seen=owned(actor,id,false);
        var payload=Map.of("materialVersionId",id,"sha256",sha,"revision",expected);
        Result replay=tx.execute(s -> {
            Row r=owned(actor,id,true);
            var receipt=receipts.begin(actor.accountId(),"COMPLETE_MATERIAL_UPLOAD",key.value(),payload);
            if(receipt.replay()) return result(actor,id,receipt.id());
            active(classes.readClass(actor,r.classId())); requireOpen(r);
            if(r.revision()!=expected) throw WritePrecondition.stale();
            if(!r.sha256().equals(sha)) throw invalid();
            s.setRollbackOnly(); return null;
        });
        if(replay!=null) return replay;
        content.verify(seen.objectKey(),seen.sizeBytes(),seen.sha256());
        return tx.execute(s -> {
            Row r=owned(actor,id,true);
            var receipt=receipts.begin(actor.accountId(),"COMPLETE_MATERIAL_UPLOAD",key.value(),payload);
            if(!receipt.replay()) {
                active(classes.readClass(actor,r.classId())); requireOpen(r);
                if(r.revision()!=expected) throw WritePrecondition.stale();
                jdbc.sql("update material_versions set state='PROCESSING',revision=revision+1 where id=?").param(id).update();
                outbox.publish("MATERIAL_VERSION",id,"material.extraction.requested",Map.of("materialVersionId",id),"extraction:"+id);
                receipts.succeed(receipt.id(),"MATERIAL_VERSION",id);
            }
            return result(actor,id,receipt.id());
        });
    }
    public Row owned(Actor actor, UUID id, boolean lock) {
        Row seen=row(id,false);
        tutor(actor,lock?classes.lockClass(actor,seen.classId()):classes.readClass(actor,seen.classId()));
        Row row=lock?row(id,true):seen;
        if(!row.ownerId().equals(actor.accountId())) throw missing();
        return row;
    }
    private Row row(UUID id, boolean lock) {
        return jdbc.sql("""
                select v.*,m.owner_id from material_versions v join materials m on m.id=v.material_id
                where v.id=?
                """+(lock?" for update of v":"")).param(id).query((rs,n)->new Row(id,rs.getObject("class_id",UUID.class),
                        rs.getObject("owner_id",UUID.class),rs.getString("object_key"),rs.getString("media_type"),rs.getInt("size_bytes"),
                        rs.getString("sha256"),rs.getString("state"),rs.getLong("revision"),rs.getTimestamp("expires_at").toInstant()))
                .optional().orElseThrow(MaterialUploads::missing);
    }
    private Result result(Actor actor, UUID id, UUID receipt) { return new Result(reads.get(actor,id),receipt); }
    private static boolean sameType(String expected,String actual) {
        try { return actual!=null && org.springframework.http.MediaType.parseMediaType(expected)
                .equalsTypeAndSubtype(org.springframework.http.MediaType.parseMediaType(actual)); }
        catch(org.springframework.http.InvalidMediaTypeException ex) { return false; }
    }
    public static void tutor(Actor actor, ClassAccess.ClassInfo info) {
        if(actor.role()!=Actor.Role.TUTOR || !actor.accountId().equals(info.tutorId())) throw missing();
    }
    public static void active(ClassAccess.ClassInfo info) {
        if(!info.status().equals("WAITING") && !info.status().equals("ACTIVE"))
            throw conflict("CLASS_ENDED","Lớp đã kết thúc, không thể tạo hoặc xử lý học liệu mới.");
    }
    private static void requireOpen(Row row) { if(!row.state().equals("UPLOADING")) throw closed(); }
    static OffsetDateTime at(Instant time) { return OffsetDateTime.ofInstant(time,ZoneOffset.UTC); }
    static ApiException missing() { return new ApiException(HttpStatus.NOT_FOUND,"MATERIAL_NOT_FOUND","Không tìm thấy học liệu."); }
    static ApiException closed() { return conflict("MATERIAL_UPLOAD_CLOSED","Phiên tải tệp đã đóng."); }
    static ApiException invalid() { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Thông tin hoặc nội dung tệp không khớp khai báo."); }
    public static ApiException conflict(String code,String message) { return new ApiException(HttpStatus.CONFLICT,code,message); }
}
