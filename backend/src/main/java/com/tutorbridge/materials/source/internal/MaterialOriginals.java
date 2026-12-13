package com.tutorbridge.materials.source.internal;

import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ObjectStore;
import java.io.IOException;
import java.util.UUID;
import org.springframework.stereotype.Service;
import org.springframework.jdbc.core.simple.JdbcClient;

@Service
public class MaterialOriginals {
    public record Original(byte[] bytes,long revision) {}
    private final MaterialReads reads;
    private final ObjectStore store;
    private final JdbcClient jdbc;
    public MaterialOriginals(MaterialReads reads,@MaterialStore ObjectStore store,JdbcClient jdbc) {
        this.reads=reads; this.store=store; this.jdbc=jdbc;
    }
    public Original read(Actor actor,UUID id,boolean download) throws IOException {
        var view=reads.get(actor,id);
        if(!(download?view.capabilities().downloadOriginal():view.capabilities().viewOriginal())) throw MaterialUploads.missing();
        String key=jdbc.sql("select object_key from material_versions where id=?").param(id).query(String.class).single();
        byte[] bytes;
        try(var stream=store.open(key)) { bytes=stream.readNBytes(10485761); }
        if(bytes.length>10485760) throw MaterialUploads.conflict("MATERIAL_CONTENT_MISMATCH","Tệp lưu trữ không hợp lệ.");
        // A slow store read cannot bypass a revocation or relation change committed while it ran.
        var current=reads.get(actor,id);
        if(!(download?current.capabilities().downloadOriginal():current.capabilities().viewOriginal())
                || current.accessEpoch()!=view.accessEpoch()) throw MaterialUploads.missing();
        return new Original(bytes,current.revision());
    }
}
