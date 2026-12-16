package com.tutorbridge.classes.internal;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.IntStream;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code calendars} and {@code availability_windows} (module classes). A calendar version is never
 * changed after it is written: a replacement adds the next version and moves {@code effective} to it,
 * so need versions, candidates and offers that point at an older version keep what they saw.
 */
@Repository
class CalendarRepository {

    record Version(UUID id, long version) {}

    record Window(Instant start, Instant end, String kind) {}

    private final JdbcClient jdbc;
    private final JdbcTemplate batch;

    CalendarRepository(JdbcClient jdbc, JdbcTemplate batch) {
        this.jdbc = jdbc;
        this.batch = batch;
    }

    Optional<Version> findEffective(String ownerKind, UUID ownerId) {
        return jdbc.sql("select id, version from calendars where owner_kind = ? and owner_id = ? and effective")
                .params(ownerKind, ownerId).query(Version.class).optional();
    }

    Instant confirmedAt(UUID id) {
        return jdbc.sql("select confirmed_at from calendars where id=?").param(id)
                .query((rs,n) -> rs.getTimestamp(1)==null?null:rs.getTimestamp(1).toInstant()).optional().orElse(null);
    }

    record Owner(String kind, UUID id) {}

    /** Whose calendar a version is, for the command status lookup (TB-22). */
    Optional<Owner> findOwner(UUID calendarId) {
        return jdbc.sql("select owner_kind, owner_id from calendars where id = ?").param(calendarId)
                .query((rs, n) -> new Owner(rs.getString(1), rs.getObject(2, UUID.class))).optional();
    }

    Optional<Version> findVersion(UUID calendarId, String ownerKind, UUID ownerId) {
        return jdbc.sql("select id, version from calendars where id = ? and owner_kind = ? and owner_id = ?")
                .params(calendarId, ownerKind, ownerId).query(Version.class).optional();
    }

    /** The newest version, effective or not, under a row lock; the resource lock is already held. */
    @Transactional(propagation = Propagation.MANDATORY)
    Optional<Version> lockLatest(String ownerKind, UUID ownerId) {
        return jdbc.sql("""
                select id, version from calendars where owner_kind = ? and owner_id = ?
                order by version desc limit 1 for update
                """).params(ownerKind, ownerId).query(Version.class).optional();
    }

    /** Receipt and the exact confirmation response commit together under the tutor resource lock. */
    @Transactional(propagation = Propagation.MANDATORY)
    Instant confirm(UUID calendarId, UUID receiptId, Instant now) {
        jdbc.sql("update calendars set confirmed_at=? where id=?")
                .params(now.atOffset(ZoneOffset.UTC), calendarId).update();
        jdbc.sql("insert into tutor_calendar_confirmations(receipt_id,calendar_id,confirmed_at) values (?,?,?)")
                .params(receiptId,calendarId,now.atOffset(ZoneOffset.UTC)).update();
        return confirmation(receiptId);
    }

    Instant confirmation(UUID receiptId) {
        return jdbc.sql("select confirmed_at from tutor_calendar_confirmations where receipt_id=?")
                .param(receiptId).query(OffsetDateTime.class).single().toInstant();
    }

    /** At most {@code CalendarService.MAX_WINDOWS}, as written; ordered for a stable answer. */
    List<Window> windows(UUID calendarId) {
        return jdbc.sql("""
                select lower(during), upper(during), kind from availability_windows
                where calendar_id = ? order by lower(during), upper(during), kind, id
                """).param(calendarId)
                .query((rs, n) -> new Window(rs.getObject(1, OffsetDateTime.class).toInstant(),
                        rs.getObject(2, OffsetDateTime.class).toInstant(), rs.getString(3)))
                .list();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    void replace(Optional<Version> previous, UUID id, String ownerKind, UUID ownerId, long version,
            List<Window> windows, List<UUID> windowIds, Instant confirmedAt) {
        previous.ifPresent(old -> jdbc.sql("update calendars set effective = false where id = ? and effective")
                .param(old.id()).update());
        jdbc.sql("""
                insert into calendars(id, owner_kind, owner_id, version, effective, timezone, confirmed_at)
                values (?, ?, ?, ?, true, 'Asia/Ho_Chi_Minh', ?)
                """).params(id, ownerKind, ownerId, version, confirmedAt.atOffset(ZoneOffset.UTC)).update();
        if (windows.isEmpty()) {
            return;
        }
        // By position, not by value: two identical windows are allowed and need their own ids.
        List<Integer> positions = IntStream.range(0, windows.size()).boxed().toList();
        batch.batchUpdate("""
                insert into availability_windows(id, calendar_id, during, kind)
                values (?, ?, tstzrange(?, ?, '[)'), ?)
                """, positions, positions.size(), (statement, position) -> {
            Window window = windows.get(position);
            statement.setObject(1, windowIds.get(position));
            statement.setObject(2, id);
            statement.setObject(3, OffsetDateTime.ofInstant(window.start(), ZoneOffset.UTC));
            statement.setObject(4, OffsetDateTime.ofInstant(window.end(), ZoneOffset.UTC));
            statement.setString(5, window.kind());
        });
    }
}
