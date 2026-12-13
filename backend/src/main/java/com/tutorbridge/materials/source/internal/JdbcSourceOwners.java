package com.tutorbridge.materials.source.internal;

import com.tutorbridge.materials.source.api.SourceOwners;
import java.util.Collection;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class JdbcSourceOwners implements SourceOwners {
    private static final String SELECT = """
            select v.id as source_version_id, v.material_id, m.owner_id, v.state, v.class_id, m.title
            from material_versions v join materials m on m.id=v.material_id
            """;
    private final JdbcClient jdbc;

    public JdbcSourceOwners(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Map<UUID, Owner> of(Collection<UUID> sourceVersionIds) {
        if (sourceVersionIds.size() > 200) {
            throw new IllegalArgumentException("At most 200 source version IDs are allowed");
        }
        if (sourceVersionIds.isEmpty()) return Map.of();
        return jdbc.sql(SELECT + " where v.id in (:ids)").param("ids", sourceVersionIds)
                .query(JdbcSourceOwners::owner).list().stream()
                .collect(Collectors.toUnmodifiableMap(Owner::sourceVersionId, Function.identity()));
    }

    @Override
    @Transactional(propagation = Propagation.MANDATORY)
    public Optional<Owner> lock(UUID sourceVersionId) {
        // Lock separately to keep the version -> source lock order explicit.
        var sourceId = jdbc.sql("select material_id from material_versions where id=? for update")
                .param(sourceVersionId).query(UUID.class).optional();
        if (sourceId.isEmpty()) return Optional.empty();
        jdbc.sql("select id from materials where id=? for update").param(sourceId.get())
                .query(UUID.class).single();
        return jdbc.sql(SELECT + " where v.id=?").param(sourceVersionId)
                .query(JdbcSourceOwners::owner).optional();
    }

    private static Owner owner(java.sql.ResultSet rs, int row) throws java.sql.SQLException {
        return new Owner(rs.getObject("source_version_id", UUID.class), rs.getObject("material_id", UUID.class),
                rs.getObject("owner_id", UUID.class), rs.getString("state"), rs.getObject("class_id", UUID.class), rs.getString("title"));
    }
}
