package com.tutorbridge.materials.source.internal;

import com.tutorbridge.materials.source.api.SourceSegments;
import java.util.Collection;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

@Service
public class JdbcUsableSourceSegments implements SourceSegments {
    private final JdbcClient jdbc;

    public JdbcUsableSourceSegments(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Segment> usable(UUID sourceVersionId, long epoch, int limit) {
        if (limit < 1 || limit > 200) {
            throw new IllegalArgumentException("limit must be between 1 and 200");
        }
        return jdbc.sql("""
                select s.id, s.locator, left(s.text_content, 20000) as text_content
                from source_segments s
                join material_versions v on v.id = s.material_version_id
                where v.id = ? and v.state = 'READY' and v.access_epoch = ? and s.usable
                order by s.ordinal
                limit ?
                """)
                .params(sourceVersionId, epoch, limit)
                .query((rs, n) -> new Segment(rs.getObject("id", UUID.class),
                        rs.getString("locator"), rs.getString("text_content")))
                .list();
    }

    @Override
    public List<Segment> find(UUID sourceVersionId, long epoch, Collection<UUID> segmentIds) {
        if (segmentIds.size() > 200) {
            throw new IllegalArgumentException("At most 200 segment IDs are allowed");
        }
        if (segmentIds.isEmpty()) return List.of();
        return jdbc.sql("""
                select s.id, s.locator, left(s.text_content, 20000) as text_content, s.usable
                from source_segments s
                join material_versions v on v.id = s.material_version_id
                where v.id = :versionId and v.state = 'READY' and v.access_epoch = :epoch
                  and s.id in (:ids)
                order by s.ordinal
                limit 200
                """)
                .param("versionId", sourceVersionId).param("epoch", epoch).param("ids", segmentIds)
                .query((rs, n) -> new Segment(rs.getObject("id", UUID.class),
                        rs.getString("locator"), rs.getString("text_content"), rs.getBoolean("usable")))
                .list();
    }

}
