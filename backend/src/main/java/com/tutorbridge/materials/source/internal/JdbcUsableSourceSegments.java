package com.tutorbridge.materials.source.internal;

import com.tutorbridge.materials.source.api.SourceSegments;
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
}
