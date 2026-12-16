package com.tutorbridge;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.util.UUID;
import org.junit.jupiter.api.Test;

class SchemaMigrationTest extends IntegrationTest {

    private static final String INSUFFICIENT_PRIVILEGE = "42501";

    @Test
    void migrations_create_all_ninety_nine_tables() {
        Integer tables = jdbc.sql("""
                select count(*) from information_schema.tables
                where table_schema = 'tutorbridge' and table_type = 'BASE TABLE'
                """).query(Integer.class).single();

        // CR-017 adds admin_divisions, tutor_calendar_confirmations, embedding_tasks, need_hidden_tutors, matching_events.
        assertThat(tables).isEqualTo(99);
        assertThat(jdbc.sql("select table_name from information_schema.tables where table_schema='tutorbridge' and table_name in ('admin_divisions','tutor_calendar_confirmations','embedding_tasks','need_hidden_tutors','matching_events')")
                .query(String.class).list()).containsExactlyInAnyOrder(
                "admin_divisions", "tutor_calendar_confirmations", "embedding_tasks",
                "need_hidden_tutors", "matching_events");
    }

    /** #304: the shared test database holds the pools of every cached context and of AT04's two instances. */
    @Test
    void test_database_has_room_for_every_test_connection_pool() {
        assertThat(jdbc.sql("show max_connections").query(String.class).single()).isEqualTo("300");
    }

    @Test
    void application_connects_as_a_role_without_elevated_rights() {
        var role = jdbc.sql("""
                select current_user as name, rolsuper, rolcreaterole, rolcreatedb
                from pg_roles where rolname = current_user
                """).query().singleRow();

        assertThat(role.get("name")).isEqualTo("tutorbridge_app");
        assertThat(role.get("rolsuper")).isEqualTo(false);
        assertThat(role.get("rolcreaterole")).isEqualTo(false);
        assertThat(role.get("rolcreatedb")).isEqualTo(false);
    }

    @Test
    void application_role_can_write_data_and_fire_triggers() {
        UUID id = UUID.randomUUID();

        jdbc.sql("insert into accounts(id, role, status) values (?, 'PARENT', 'ACTIVE')").param(id).update();
        int updated = jdbc.sql("update accounts set status = 'LOCKED' where id = ?").param(id).update();
        int deleted = jdbc.sql("delete from accounts where id = ?").param(id).update();

        assertThat(updated).isEqualTo(1);
        assertThat(deleted).isEqualTo(1);
    }

    /** #248 (V22): the app adds audit rows but the database refuses to change or remove one. */
    @Test
    void application_role_adds_audit_events_but_cannot_change_or_remove_them() throws SQLException {
        UUID id = UUID.randomUUID();
        jdbc.sql("""
                insert into audit_events(id, event_type, object_type, object_id, outcome, trace_id)
                values (?, 'TEST_EVENT', 'TEST', ?, 'OK', 'trace-248')
                """).params(id, UUID.randomUUID()).update();

        try (Connection app = DriverManager.getConnection(
                PostgresTestSupport.jdbcUrl(), "tutorbridge_app", PostgresTestSupport.APP_PASSWORD)) {
            for (String statement : new String[] {
                "update tutorbridge.audit_events set outcome = 'CHANGED' where id = '" + id + "'",
                "delete from tutorbridge.audit_events where id = '" + id + "'",
            }) {
                assertThatThrownBy(() -> app.createStatement().execute(statement))
                        .as(statement)
                        .isInstanceOfSatisfying(SQLException.class,
                                error -> assertThat(error.getSQLState()).isEqualTo(INSUFFICIENT_PRIVILEGE));
            }
        }
        assertThat(jdbc.sql("select outcome from audit_events where id = ?").param(id).query(String.class).single())
                .isEqualTo("OK");
    }

    @Test
    void application_role_cannot_change_the_schema() throws SQLException {
        try (Connection app = DriverManager.getConnection(
                PostgresTestSupport.jdbcUrl(), "tutorbridge_app", PostgresTestSupport.APP_PASSWORD)) {
            for (String statement : new String[] {
                "create table tutorbridge.intruder(id int)",
                "create table public.intruder(id int)",
                "alter table accounts add column intruder int",
                "drop table accounts",
                "truncate accounts",
                "select count(*) from public.flyway_schema_history",
            }) {
                assertThatThrownBy(() -> app.createStatement().execute(statement))
                        .as(statement)
                        .isInstanceOfSatisfying(SQLException.class,
                                error -> assertThat(error.getSQLState()).isEqualTo(INSUFFICIENT_PRIVILEGE));
            }
        }
    }
}
