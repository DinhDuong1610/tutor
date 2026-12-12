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
 * V24 (Đính on #331, 10/12/2026): a material version keeps the PDF pages that had too little text, so GS07
 * can warn about them. Pages are 1 to 100 (TX08), at most 100 of them, never null; empty by default.
 *
 * <p>Rows are written as the superuser with {@code session_replication_role = replica}, which skips foreign
 * keys but not CHECK or NOT NULL. Each test rolls back.
 */
class LowTextPagesMigrationTest extends IntegrationTest {

    private static final String CHECK_VIOLATION = "23514";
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

    private UUID insert(String pages) throws SQLException {
        UUID id = UUID.randomUUID();
        try (Statement statement = admin.createStatement()) {
            statement.execute("savepoint row");
            try {
                statement.execute("""
                        insert into material_versions(id, material_id, class_id, version, object_key, media_type,
                                                      size_bytes, sha256, state, created_at, expires_at, filename,
                                                      permission_basis%s)
                        values ('%s', '%s', '%s', 1, '%s', 'application/pdf', 10, '%s', 'UPLOADING',
                                now(), now() + interval '30 seconds', 'bai.pdf', 'Tự soạn'%s)"""
                        .formatted(pages == null ? "" : ", low_text_pages", id, UUID.randomUUID(),
                                UUID.randomUUID(), "materials/" + id, "0".repeat(64),
                                pages == null ? "" : ", " + pages));
            } catch (SQLException e) {
                statement.execute("rollback to savepoint row");
                throw e;
            }
        }
        return id;
    }

    private String pages(UUID id) throws SQLException {
        try (Statement statement = admin.createStatement();
                var rows = statement.executeQuery(
                        "select low_text_pages::text from material_versions where id = '" + id + "'")) {
            rows.next();
            return rows.getString(1);
        }
    }

    @Test
    void a_version_has_no_low_text_page_unless_extraction_reports_some() throws SQLException {
        assertThat(pages(insert(null))).isEqualTo("{}");
        assertThat(pages(insert("'{3,7,100}'"))).isEqualTo("{3,7,100}");
    }

    @Test
    void a_page_outside_one_to_a_hundred_or_a_null_page_is_refused() {
        for (String bad : new String[] {"'{0}'", "'{101}'", "'{2,NULL}'"}) {
            assertThatThrownBy(() -> insert(bad))
                    .as(bad)
                    .extracting(e -> ((SQLException) e).getSQLState()).isEqualTo(CHECK_VIOLATION);
        }
    }

    @Test
    void more_than_a_hundred_pages_is_refused() {
        assertThatThrownBy(() -> insert("(select array_agg(1 + n % 100) from generate_series(1, 101) n)"))
                .extracting(e -> ((SQLException) e).getSQLState()).isEqualTo(CHECK_VIOLATION);
    }

    @Test
    void the_list_is_never_null() {
        assertThatThrownBy(() -> insert("null"))
                .extracting(e -> ((SQLException) e).getSQLState()).isEqualTo(NOT_NULL_VIOLATION);
    }
}
