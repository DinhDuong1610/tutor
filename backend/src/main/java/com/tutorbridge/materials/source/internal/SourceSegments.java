package com.tutorbridge.materials.source.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.platform.api.*;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;

@Service
public class SourceSegments {
    public record Segment(UUID id,UUID materialVersionId,String locator,String text,boolean usable) {}
    public record Read(Segment segment,long revision) {}
    public record Listed(Page<Segment> page,long revision) {}
    public record Changed(Read read,UUID operationId) {}
    private final JdbcClient jdbc;
    private final MaterialReads reads;
    private final MaterialUploads uploads;
    private final ClassAccess classes;
    private final CommandReceipts receipts;
    private final TransactionOperations tx;
    private final Clock clock;
    public SourceSegments(JdbcClient jdbc,MaterialReads reads,MaterialUploads uploads,ClassAccess classes,
            CommandReceipts receipts,TransactionOperations tx,Clock clock) {
        this.jdbc=jdbc; this.reads=reads; this.uploads=uploads; this.classes=classes;
        this.receipts=receipts; this.tx=tx; this.clock=clock;
    }
    public Read get(Actor actor,UUID id) {
        UUID versionId=segment(id).materialVersionId();
        var view=readable(actor,versionId);
        var segment=segment(id);
        if(!segment.usable() && !owner(actor,segment.materialVersionId())) throw MaterialUploads.missing();
        var current=readable(actor,segment.materialVersionId());
        if(current.accessEpoch()!=view.accessEpoch() || current.revision()!=view.revision()) throw MaterialUploads.missing();
        return new Read(segment,view.revision());
    }
    public Listed list(Actor actor,UUID versionId,String cursor,Integer requested) {
        var view=readable(actor,versionId);
        int limit=Page.limit(requested); int after=0;
        if(cursor!=null) {
            try {
                var parts=new String(Base64.getUrlDecoder().decode(cursor),StandardCharsets.UTF_8).split(":",-1);
                if(parts.length!=2 || !UUID.fromString(parts[0]).equals(versionId)) throw new IllegalArgumentException();
                after=Integer.parseInt(parts[1]); if(after<1) throw new IllegalArgumentException();
            } catch(IllegalArgumentException ex) {
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_CURSOR","Con trỏ không hợp lệ.");
            }
        }
        record Item(Segment segment,int ordinal) {}
        var rows=jdbc.sql("select * from source_segments where material_version_id=? and ordinal>? and (? or usable) order by ordinal limit ?")
                .params(versionId,after,owner(actor,versionId),limit+1).query((rs,n)->new Item(new Segment(rs.getObject("id",UUID.class),
                        versionId,rs.getString("locator"),rs.getString("text_content"),rs.getBoolean("usable")),rs.getInt("ordinal"))).list();
        var shown=rows.subList(0,Math.min(rows.size(),limit));
        String next=rows.size()>limit?Base64.getUrlEncoder().withoutPadding().encodeToString((versionId+":"+shown.getLast().ordinal()).getBytes(StandardCharsets.UTF_8)):null;
        var current=readable(actor,versionId);
        if(current.accessEpoch()!=view.accessEpoch() || current.revision()!=view.revision()) throw MaterialUploads.missing();
        return new Listed(new Page<>(shown.stream().map(Item::segment).toList(),next),view.revision());
    }
    public Changed usability(Actor actor,UUID id,IdempotencyKey key,long expected,boolean usable) {
        UUID versionId=segment(id).materialVersionId();
        return tx.execute(s -> {
            var row=uploads.owned(actor,versionId,true);
            var receipt=receipts.begin(actor.accountId(),"SET_SOURCE_SEGMENT_USABILITY",key.value(),Map.of("segmentId",id,"usable",usable));
            if(!receipt.replay()) {
                MaterialUploads.active(classes.readClass(actor,row.classId()));
                review(row); if(row.revision()!=expected) throw WritePrecondition.stale();
                int changed=jdbc.sql("update source_segments set usable=? where id=? and usable<>?").params(usable,id,usable).update();
                if(changed==1) jdbc.sql("update material_versions set revision=revision+1 where id=?").param(versionId).update();
                receipts.succeed(receipt.id(),"SOURCE_SEGMENT",id);
            }
            return new Changed(get(actor,id),receipt.id());
        });
    }
    public MaterialUploads.Result ready(Actor actor,UUID id,IdempotencyKey key,long expected,boolean reviewed,boolean rights) {
        return tx.execute(s -> {
            var row=uploads.owned(actor,id,true);
            var receipt=receipts.begin(actor.accountId(),"MARK_MATERIAL_READY",key.value(),Map.of("materialVersionId",id,"reviewedTextAndMath",reviewed,"rightsConfirmed",rights));
            if(!receipt.replay()) {
                MaterialUploads.active(classes.readClass(actor,row.classId()));
                review(row); if(row.revision()!=expected) throw WritePrecondition.stale();
                if(!reviewed || !rights) throw MaterialUploads.invalid();
                int usable=jdbc.sql("select count(*) from source_segments where material_version_id=? and usable and text_content ~ '[^[:space:]]'").param(id).query(Integer.class).single();
                if(usable==0) throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"NO_USABLE_SEGMENT","Cần ít nhất một đoạn nguồn dùng được.");
                var view=reads.get(actor,id);
                boolean valid=jdbc.sql("select extracted_characters between 1 and 200000 and extraction_version is not null and (media_type<>'application/pdf' or pdf_pages between 1 and 100) from material_versions where id=?")
                        .param(id).query(Boolean.class).optional().orElse(false);
                if(!valid || view.lowTextPages().size()>50) throw MaterialUploads.invalid();
                jdbc.sql("update material_versions set state='READY',teacher_reviewed_at=?,revision=revision+1 where id=?")
                        .params(MaterialUploads.at(clock.instant()),id).update();
                receipts.succeed(receipt.id(),"MATERIAL_VERSION",id);
            }
            return new MaterialUploads.Result(reads.get(actor,id),receipt.id());
        });
    }
    private MaterialReads.MaterialView readable(Actor actor,UUID id) {
        var view=reads.get(actor,id);
        if(!view.capabilities().viewOriginal()) throw MaterialUploads.missing();
        return view;
    }
    private Segment segment(UUID id) {
        return jdbc.sql("select * from source_segments where id=?").param(id).query((rs,n)->new Segment(id,
                rs.getObject("material_version_id",UUID.class),rs.getString("locator"),rs.getString("text_content"),rs.getBoolean("usable")))
                .optional().orElseThrow(MaterialUploads::missing);
    }
    private boolean owner(Actor actor,UUID id) {
        return jdbc.sql("select exists(select 1 from material_versions v join materials m on m.id=v.material_id where v.id=? and m.owner_id=?)")
                .params(id,actor.accountId()).query(Boolean.class).single();
    }
    private void review(MaterialUploads.Row row) {
        if(!row.state().equals("REVIEW")) throw MaterialUploads.conflict("MATERIAL_NOT_IN_REVIEW","Học liệu không ở trạng thái chờ duyệt.");
    }
}
