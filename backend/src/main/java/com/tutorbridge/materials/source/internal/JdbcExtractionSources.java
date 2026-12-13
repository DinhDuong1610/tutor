package com.tutorbridge.materials.source.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.materials.source.api.ExtractionSources;
import com.tutorbridge.platform.api.*;
import java.io.IOException;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.IdGenerator;

@Service
public class JdbcExtractionSources implements ExtractionSources {
    private final JdbcClient jdbc;
    private final ClassAccess classes;
    private final ObjectStore store;
    private final IdGenerator ids;
    private final Outbox outbox;
    public JdbcExtractionSources(JdbcClient jdbc,ClassAccess classes,@MaterialStore ObjectStore store,
            IdGenerator ids,Outbox outbox) {
        this.jdbc=jdbc; this.classes=classes; this.store=store; this.ids=ids; this.outbox=outbox;
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public Source lock(UUID id) {
        var scope=jdbc.sql("select v.class_id,m.owner_id from material_versions v join materials m on m.id=v.material_id where v.id=?")
                .param(id).query((rs,n)->new UUID[]{rs.getObject(1,UUID.class),rs.getObject(2,UUID.class)})
                .optional().orElseThrow(MaterialUploads::missing);
        boolean eligible=false;
        var owner=new Actor(scope[1],Actor.Role.TUTOR,id);
        try {
            // Internal service acts within the persisted source owner's scope, never a worker-supplied account.
            var info=classes.readClass(owner,scope[0]);
            eligible=scope[1].equals(info.tutorId()) && (info.status().equals("WAITING") || info.status().equals("ACTIVE"));
        } catch(ApiException denied) { /* Cancellation needs no permission to create or read content. */ }
        if(eligible) {
            // A denial here must escape and roll back: catching a transactional denial leaves TX rollback-only.
            var info=classes.lockClass(owner,scope[0]);
            eligible=scope[1].equals(info.tutorId()) && (info.status().equals("WAITING") || info.status().equals("ACTIVE"));
        }
        final boolean allowed=eligible;
        return jdbc.sql("select * from material_versions where id=? for update").param(id)
                .query((rs,n)->new Source(id,allowed,rs.getString("state"),rs.getLong("access_epoch"),
                        rs.getString("media_type"),rs.getInt("size_bytes"),rs.getString("sha256"))).single();
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void extracted(UUID id,String version,Integer pages,int characters,List<Integer> lowPages,List<Segment> segments) {
        UUID classId=jdbc.sql("select class_id from material_versions where id=?").param(id).query(UUID.class).single();
        for(var segment:segments) {
            jdbc.sql("insert into source_segments(id,material_version_id,class_id,ordinal,locator,text_content,usable) values (?,?,?,?,?,?,true)")
                    .params(ids.generateId(),id,classId,segment.ordinal(),segment.locator(),segment.text()).update();
        }
        jdbc.sql("""
                update material_versions set state='REVIEW',revision=revision+1,extraction_version=?,pdf_pages=?,
                  extracted_characters=?,low_text_pages=string_to_array(?,',')::integer[],failure_code=null where id=? and state='PROCESSING'
                """).params(version,pages,characters,lowPages.stream().sorted().map(String::valueOf).collect(java.util.stream.Collectors.joining(",")),id).update();
        outbox.publish("MATERIAL_VERSION",id,"MATERIAL_EXTRACTION_REVIEW",Map.of("materialVersionId",id),"extraction-review:"+id);
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void failed(UUID id,String code,String version) {
        int changed=jdbc.sql("update material_versions set state='FAILED',revision=revision+1,failure_code=?,extraction_version=? where id=? and state='PROCESSING'")
                .params(code,version,id).update();
        if(changed==1) outbox.publish("MATERIAL_VERSION",id,"MATERIAL_EXTRACTION_FAILED",Map.of("materialVersionId",id),"extraction-failed:"+id);
    }
    @Override public byte[] file(UUID id) throws IOException {
        String key=jdbc.sql("select object_key from material_versions where id=?").param(id).query(String.class).single();
        try(var in=store.open(key)) { return in.readNBytes(10485761); }
    }
}
