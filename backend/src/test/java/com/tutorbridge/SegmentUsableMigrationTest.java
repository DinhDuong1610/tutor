package com.tutorbridge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.UUID;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

/**
 * V24 (Issue #352, Đính on 09/12/2026): a source segment records whether the owning tutor marked it as not
 * used (AC-UC10-02). Existing and new segments are usable unless marked.
 *
 * <p>Rows are written as the superuser with {@code session_replication_role = replica}, which skips foreign
 * keys but not NOT NULL, so the test needs no material version. Each test rolls back.
 */
class SegmentUsableMigrationTest extends IntegrationTest {

    private static final String NOT_NULL_VIOLATION = "23502";

    private Connection admin;

    @BeforeEach
    void open() throws SQLException {
        admin = DriverManager.getConnection(
                PostgresTestSupport.POSTGRES.getJdbcUrl(),
                PostgresTestSupport.POSTGRES.getUsername(),
                PostgresTestSupport.POSTGRES.getPassword());
        admin.setAutoCommit(false);
        try (Statement statement = admin.createStatement()) {
            statement.execute("set local search_path = tutorbridge, public");
            statement.execute("set local session_replication_role = replica");
        }
    }

    @AfterEach
    void close() throws SQLException {
        admin.rollback();
        admin.close();
    }

    private UUID insert(String usable) throws SQLException {
        UUID id = UUID.randomUUID();
        try (Statement statement = admin.createStatement()) {
            statement.execute("""
                    insert into source_segments(id, material_version_id, class_id, ordinal, locator, text_content%s)
                    values ('%s', '%s', '%s', 1, 'Mục 1 · Đoạn 1', 'Bài 1.'%s)"""
                    .formatted(usable == null ? "" : ", usable", id, UUID.randomUUID(), UUID.randomUUID(),
                            usable == null ? "" : ", " + usable));
        }
        return id;
    }

    private boolean usable(UUID id) throws SQLException {
        try (Statement statement = admin.createStatement();
                var rows = statement.executeQuery("select usable from source_segments where id = '" + id + "'")) {
            rows.next();
            return rows.getBoolean(1);
        }
    }

    @Test
    void a_segment_is_usable_unless_marked() throws SQLException {
        assertThat(usable(insert(null))).isTrue();
        assertThat(usable(insert("false"))).isFalse();
    }

    @Test
    void usability_is_never_unknown() {
        assertThatThrownBy(() -> insert("null"))
                .isInstanceOf(SQLException.class)
                .extracting(e -> ((SQLException) e).getSQLState())
                .isEqualTo(NOT_NULL_VIOLATION);
    }
}
