package com.tutorbridge.materials.source.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.Page;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Clock;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** TX15: current relation and grants are checked on every read; storage coordinates never leave here. */
@Service
public class MaterialReads {
    public record Capabilities(boolean viewOriginal, boolean downloadOriginal, boolean useAi, boolean readDerivative) {}
    public record MaterialView(UUID id, UUID classId, UUID materialId, int version, long revision, long accessEpoch,
            String title, String state, Capabilities capabilities, String failureCode, String mediaType,
            Integer pageCount, Integer segmentCount, List<Integer> lowTextPages) {}
    private record Row(MaterialView view, Instant createdAt) {}
    private final JdbcClient jdbc;
    private final ClassAccess classes;
    private final Clock clock;

    public MaterialReads(JdbcClient jdbc, ClassAccess classes, Clock clock) {
        this.jdbc=jdbc;
        this.classes=classes;
        this.clock=clock;
    }

    public MaterialView get(Actor actor, UUID id) {
        UUID classId=jdbc.sql("select class_id from material_versions where id=?").param(id)
                .query(UUID.class).optional().orElseThrow(MaterialReads::missing);
        var classroom=classes.readClass(actor,classId);
        return query(actor,classroom," and v.id=:id").param("id",id).query((rs,n)->row(rs)).optional()
                .orElseThrow(MaterialReads::missing).view();
    }

    public Page<MaterialView> list(Actor actor, UUID classId, String cursorValue, Integer requestedLimit) {
        var classroom=classes.readClass(actor,classId);
        int limit=Page.limit(requestedLimit);
        Cursor cursor=Cursor.decode(cursorValue);
        var query=query(actor,classroom,cursor==null ? "" : " and (v.created_at,v.id)<(:at,:id)");
        if (cursor!=null) query=query.param("at",OffsetDateTime.ofInstant(cursor.at(),ZoneOffset.UTC)).param("id",cursor.id());
        var rows=query.param("limit",limit+1).query((rs,n)->row(rs)).list();
        var page=Page.of(rows,limit,r->new Cursor(r.createdAt(),r.view().id()));
        return new Page<>(page.items().stream().map(Row::view).toList(),page.nextCursor());
    }

    private JdbcClient.StatementSpec query(Actor actor, ClassAccess.ClassInfo classroom, String filter) {
        Instant now=clock.instant();
        boolean active=classroom.status().equals("WAITING") || classroom.status().equals("ACTIVE");
        boolean readWindow=active || classroom.readUntil()!=null && now.isBefore(classroom.readUntil());
        return jdbc.sql("""
                select v.*,m.title,m.owner_id,cast(:actor as uuid) as reader_id,
                  cast(:active as boolean) as class_active,cast(:readWindow as boolean) as class_read_window,
                  array(select distinct g.capability from material_grants g
                    where g.material_version_id=v.id and g.class_id=v.class_id
                      and g.revoked_at is null and (g.expires_at is null or g.expires_at>:now)
                      and ((g.audience='ACCOUNT' and g.account_id=:actor)
                        or (g.audience='OWNER' and m.owner_id=:actor)
                        or (g.audience='CLASS_TUTOR' and :tutor=true)
                        or g.audience='CLASS_MEMBERS')
                      and (:active=true or g.capability='READ_DERIVATIVE' and :readWindow=true
                        or g.capability in ('VIEW_ORIGINAL','DOWNLOAD_ORIGINAL') and g.audience in ('ACCOUNT','OWNER'))
                  ) as granted,
                  case when v.extracted_characters is null then null else
                    (select count(*)::integer from source_segments s where s.material_version_id=v.id
                      and (m.owner_id=:actor or s.usable)) end as segment_count
                from material_versions v join materials m on m.id=v.material_id and m.class_id=v.class_id
                where v.class_id=:classId
                """ + filter + """
                  and (m.owner_id=:actor or (v.state not in ('UPLOADING','PROCESSING','FAILED','REVOKED','DELETED')
                    and exists(select 1 from material_grants g where g.material_version_id=v.id
                      and g.class_id=v.class_id and g.revoked_at is null and (g.expires_at is null or g.expires_at>:now)
                      and ((g.audience='ACCOUNT' and g.account_id=:actor) or g.audience='CLASS_MEMBERS'
                        or g.audience='CLASS_TUTOR' and :tutor=true or g.audience='OWNER' and m.owner_id=:actor)
                      and (:active=true or g.capability='READ_DERIVATIVE' and :readWindow=true
                        or g.capability in ('VIEW_ORIGINAL','DOWNLOAD_ORIGINAL') and g.audience in ('ACCOUNT','OWNER')))))
                order by v.created_at desc,v.id desc limit :limit
                """).param("actor",actor.accountId()).param("classId",classroom.classId())
                .param("tutor",actor.role()==Actor.Role.TUTOR).param("now",OffsetDateTime.ofInstant(now,ZoneOffset.UTC))
                .param("active",active).param("readWindow",readWindow).param("limit",1);
    }

    private Row row(ResultSet rs) throws SQLException {
        String state=rs.getString("state");
        // Failure details will be supplied by TX08; TX07 has no extraction failure yet.
        boolean readable=state.equals("REVIEW") || state.equals("READY");
        List<String> granted=Arrays.asList((String[])rs.getArray("granted").getArray());
        // ClassAccess has already checked the caller's live account and current relation.
        boolean owner=rs.getObject("owner_id",UUID.class).equals(currentActor(rs));
        boolean active=rs.getBoolean("class_active");
        var capabilities=new Capabilities(readable && (owner || granted.contains("VIEW_ORIGINAL")),
                readable && (owner || granted.contains("DOWNLOAD_ORIGINAL")),
                state.equals("READY") && active && (owner || granted.contains("USE_AI")),
                readable && rs.getBoolean("class_read_window") && (owner || granted.contains("READ_DERIVATIVE")));
        return new Row(new MaterialView(rs.getObject("id",UUID.class),rs.getObject("class_id",UUID.class),
                rs.getObject("material_id",UUID.class),rs.getInt("version"),rs.getLong("revision"),rs.getLong("access_epoch"),
                rs.getString("title"),state,capabilities,null,rs.getString("media_type"),
                rs.getObject("pdf_pages",Integer.class),rs.getObject("segment_count",Integer.class),
                Arrays.asList((Integer[])rs.getArray("low_text_pages").getArray())),rs.getTimestamp("created_at").toInstant());
    }

    private static UUID currentActor(ResultSet rs) throws SQLException { return rs.getObject("reader_id",UUID.class); }
    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND,"MATERIAL_NOT_FOUND","Không tìm thấy học liệu.");
    }
}
