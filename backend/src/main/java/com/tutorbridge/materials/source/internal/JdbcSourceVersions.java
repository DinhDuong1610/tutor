package com.tutorbridge.materials.source.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.platform.api.*;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JdbcSourceVersions implements SourceVersions {
    private final MaterialUploads uploads;
    private final ClassAccess classes;
    private final JdbcClient jdbc;
    private final ObjectStore store;
    public JdbcSourceVersions(MaterialUploads uploads, ClassAccess classes, JdbcClient jdbc, @MaterialStore ObjectStore store) {
        this.uploads=uploads; this.classes=classes; this.jdbc=jdbc; this.store=store;
    }
    @Override public Version owned(Actor actor, UUID id, boolean lock) {
        var row=uploads.owned(actor,id,lock);
        return view(id,classes.readClass(actor,row.classId()));
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public Version lock(Actor actor, UUID id) {
        UUID classId=jdbc.sql("select class_id from material_versions where id=?").param(id)
                .query(UUID.class).optional().orElseThrow(MaterialUploads::missing);
        var info=classes.lockClass(actor,classId);
        jdbc.sql("select id from material_versions where id=? for update").param(id).query(UUID.class).single();
        return view(id,info);
    }
    private Version view(UUID id, ClassAccess.ClassInfo info) {
        return jdbc.sql("select v.*,m.owner_id from material_versions v join materials m on m.id=v.material_id where v.id=?")
                .param(id).query((rs,n)->new Version(id,rs.getObject("owner_id",UUID.class),info,
                        rs.getString("state"),rs.getLong("revision"),rs.getLong("access_epoch"))).single();
    }
    @Override @Transactional(propagation=Propagation.MANDATORY)
    public void advance(UUID id, boolean revoke) {
        jdbc.sql("update material_versions set access_epoch=access_epoch+1,revision=revision+1"
                +(revoke?",state='REVOKED'":"")+" where id=?").param(id).update();
    }
    @Override @Transactional(propagation=Propagation.NEVER)
    public Optional<File> supportFile(UUID id) {
        var metadata=jdbc.sql("select object_key,media_type,size_bytes from material_versions where id=? and state<>'DELETED'")
                .param(id).query((rs,n)->new String[]{rs.getString(1),rs.getString(2),rs.getString(3)}).optional();
        if(metadata.isEmpty()) return Optional.empty();
        var row=metadata.get();
        if(!row[1].equals("application/pdf") && !row[1].equals("text/plain")) return Optional.empty();
        try { return Optional.of(new File(row[1],Long.parseLong(row[2]),store.open(row[0]))); }
        catch(java.nio.file.NoSuchFileException ex) { return Optional.empty(); }
        catch(IOException ex) { throw new UncheckedIOException(ex); }
    }
}
