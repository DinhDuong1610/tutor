package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.internal.MatchingSchedule.Interval;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.ApiException;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/** Reads only classes-owned snapshots; caller holds the tutor resource lock on write paths. */
@Service
class TravelSchedules {
    record Booking(UUID tutorId, UUID sessionId, TravelBuffer.Slot slot) {}
    private record Stored(UUID tutorId, UUID sessionId, Instant startAt, Instant endAt,
            String teachingMode, String wardCode, Integer travelBufferMinutes) {}
    private final JdbcClient jdbc;
    private final Parties parties;

    TravelSchedules(JdbcClient jdbc, Parties parties) {
        this.jdbc = jdbc;
        this.parties = parties;
    }

    int currentBuffer(UUID tutorId) {
        return parties.currentPublicTutor(tutorId)
                .map(t -> profileBuffer(t.profileVersionId())).orElse(30);
    }

    int profileBuffer(UUID profileId) {
        return parties.travelBufferMinutes(List.of(profileId)).getOrDefault(profileId, 30);
    }

    int buffer(UUID tutorId, String mode, Integer snapshot) {
        return !"IN_PERSON".equals(mode) ? 0 : snapshot != null ? snapshot : currentBuffer(tutorId);
    }

    List<Booking> bookings(Collection<UUID> tutorIds, Instant from, Instant to) {
        if (tutorIds.isEmpty()) return List.of();
        // 120 minutes is the maximum allowed profile/snapshot buffer. Include neighbours outside the cycle.
        var rows = jdbc.sql("""
                select c.tutor_id, s.id as session_id, lower(b.during) as start_at, upper(b.during) as end_at,
                    c.teaching_mode, c.ward_code, c.travel_buffer_minutes
                from resource_bookings b join lesson_sessions s on s.id=b.session_id
                join classes c on c.id=s.class_id
                where b.resource_kind='TUTOR' and b.active and b.resource_id=any(?)
                    and b.during && tstzrange(?,?,'[)')
                order by c.tutor_id, lower(b.during), s.id
                """).params(tutorIds.toArray(UUID[]::new), java.sql.Timestamp.from(from.minusSeconds(7200)),
                        java.sql.Timestamp.from(to.plusSeconds(7200))).query(Stored.class).list();
        Map<UUID, Integer> legacy = new HashMap<>();
        return rows.stream().map(r -> new Booking(r.tutorId(), r.sessionId(), new TravelBuffer.Slot(
                r.startAt(), r.endAt(), r.teachingMode(), r.wardCode(),
                !"IN_PERSON".equals(r.teachingMode()) ? 0 : r.travelBufferMinutes() != null
                        ? r.travelBufferMinutes() : legacy.computeIfAbsent(r.tutorId(), this::currentBuffer)))).toList();
    }

    void requireAvailable(UUID tutorId, String mode, String ward, int buffer, List<Interval> proposed,
            UUID ignoredSession) {
        Instant from = proposed.stream().map(Interval::start).min(Instant::compareTo).orElseThrow();
        Instant to = proposed.stream().map(Interval::end).max(Instant::compareTo).orElseThrow();
        var existing = bookings(List.of(tutorId), from, to);
        List<TravelBuffer.Slot> checked = new ArrayList<>();
        for (Interval interval : proposed) {
            var slot = new TravelBuffer.Slot(interval.start(), interval.end(), mode, ward, buffer);
            if (existing.stream().anyMatch(b -> !b.sessionId().equals(ignoredSession)
                    && TravelBuffer.conflicts(b.slot(), slot))
                    || checked.stream().anyMatch(b -> TravelBuffer.conflicts(b, slot))) {
                throw new ApiException(HttpStatus.CONFLICT, "SCHEDULE_CONFLICT",
                        "Lịch buổi học không đủ khoảng đệm di chuyển. Chưa áp dụng thay đổi.");
            }
            checked.add(slot);
        }
    }

    List<Interval> free(List<Interval> common, List<Booking> bookings, UUID tutor, String mode, String ward,
            int buffer) {
        List<Interval> free = common;
        for (Booking booking : bookings) {
            if (!booking.tutorId().equals(tutor)) continue;
            Interval blocked = TravelBuffer.occupied(booking.slot(), mode, ward, buffer);
            List<Interval> next = new ArrayList<>();
            for (Interval part : free) {
                if (!part.start().isBefore(blocked.end()) || !blocked.start().isBefore(part.end())) {
                    next.add(part);
                } else {
                    if (part.start().isBefore(blocked.start())) next.add(new Interval(part.start(), blocked.start()));
                    if (blocked.end().isBefore(part.end())) next.add(new Interval(blocked.end(), part.end()));
                }
            }
            free = next;
        }
        return free;
    }

    void requireClassAvailable(UUID classId, UUID tutorId, Interval proposed, UUID ignoredSession) {
        var snapshot = jdbc.sql("""
                select teaching_mode, ward_code, travel_buffer_minutes from classes where id=?
                """).param(classId).query((rs, n) -> new TravelBuffer.Slot(proposed.start(), proposed.end(),
                        rs.getString("teaching_mode"), rs.getString("ward_code"),
                        buffer(tutorId, rs.getString("teaching_mode"), rs.getObject("travel_buffer_minutes", Integer.class))))
                .single();
        requireAvailable(tutorId, snapshot.mode(), snapshot.ward(), snapshot.buffer(), List.of(proposed), ignoredSession);
    }
}
