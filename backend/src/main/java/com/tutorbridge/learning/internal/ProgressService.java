package com.tutorbridge.learning.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.classes.api.ClassSchedule;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Clock;
import java.time.Instant;
import java.util.*;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

@Service
public class ProgressService {
    public record Snapshot(UUID studentId, UUID classId, Instant from, Instant to, Instant asOf,
            String definitionVersion, String dataRevision, ProgressTotals.Counts arrivedSessionCounts,
            long notYetDueSessions, ProgressTotals.Ratio updateRatio, long assignmentCount,
            long submissionAttemptCount, long reviewedAttemptCount, List<UUID> sourceSessionIds,
            String dataCompleteness, String notice) {}
    private final ClassAccess classes;
    private final ClassSchedule schedule;
    private final JdbcClient jdbc;
    private final Clock clock;
    public ProgressService(ClassAccess classes, ClassSchedule schedule, JdbcClient jdbc, Clock clock) {
        this.classes=classes; this.schedule=schedule; this.jdbc=jdbc; this.clock=clock;
    }

    @Transactional(readOnly=true, isolation=Isolation.REPEATABLE_READ)
    public Snapshot read(Actor actor, UUID studentId, UUID classId, Instant from, Instant to, Instant requestedAsOf) {
        var scope=classes.readClass(actor,classId);
        Instant now=clock.instant(), asOf=requestedAsOf==null ? now : requestedAsOf;
        if (!scope.studentId().equals(studentId) || (scope.readUntil()!=null && !now.isBefore(scope.readUntil())))
            throw new ApiException(HttpStatus.NOT_FOUND,"CLASS_NOT_FOUND","Không tìm thấy lớp học.");
        period(from,to);
        if (asOf.isAfter(now)) throw invalid();
        var totals=new ProgressTotals();
        var sources=new ArrayList<UUID>();
        var revision=new StringBuilder().append(scope.revision());
        UUID after=null;
        while (true) {
            var rows=schedule.page(classId,from,to,after,200);
            if (rows.isEmpty()) break;
            record Head(String state,long revision) {}
            var heads=jdbc.sql("select session_id,result_state,revision from lesson_log_heads where session_id in (:ids)")
                    .param("ids",rows.stream().map(ClassSchedule.Session::sessionId).toList())
                    .query((rs,n)->Map.entry(rs.getObject(1,UUID.class),new Head(rs.getString(2),rs.getLong(3))))
                    .list().stream().collect(java.util.stream.Collectors.toMap(Map.Entry::getKey,Map.Entry::getValue));
            for (var row:rows) {
                var head=heads.get(row.sessionId());
                totals.include(row.plannedStart(),row.plannedEnd(),"CANCELLED".equals(row.scheduleState()),
                        head==null ? null : head.state(),from,to,asOf);
                sources.add(row.sessionId());
                revision.append('|').append(row).append(':').append(head);
            }
            after=rows.getLast().sessionId();
        }
        // P1 counters remain factual even though the assignment UI has been cut from R0.
        var counters=jdbc.sql("""
                select count(distinct a.id) as assignments,count(distinct s.id) as attempts,
                    count(distinct s.id) filter (where exists
                        (select 1 from submission_review_versions r where r.submission_id=s.id and r.reviewed_at<=:asOf)) as reviewed
                from assignments a join assignment_versions v on v.id=a.current_issued_version_id
                left join submission_attempts s on s.assignment_id=a.id and s.received_at<=:asOf
                where a.class_id=:classId and v.issued_at>=:from and v.issued_at<:to and v.issued_at<=:asOf
                """).param("classId",classId).param("from",java.sql.Timestamp.from(from))
                .param("to",java.sql.Timestamp.from(to)).param("asOf",java.sql.Timestamp.from(asOf))
                .query((rs,n)->new long[]{rs.getLong(1),rs.getLong(2),rs.getLong(3)}).single();
        revision.append(Arrays.toString(counters));
        return new Snapshot(studentId,classId,from,to,asOf,"class-progress-v1",digest(revision.toString()),
                totals.counts(),totals.notYetDue(),totals.ratio(),counters[0],counters[1],counters[2],List.copyOf(sources),
                sources.isEmpty() ? "NO_DATA" : "COMPLETE","Dữ kiện xác nhận; không suy ra học lực hoặc mức tiến bộ.");
    }
    static void period(Instant from,Instant to) { if (!from.isBefore(to)) throw invalid(); }
    static ApiException invalid() { return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"INVALID_PERIOD","Khoảng thời gian hoặc mốc chốt không hợp lệ."); }
    private static String digest(String value) {
        try { return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8))); }
        catch (java.security.NoSuchAlgorithmException impossible) { throw new IllegalStateException(impossible); }
    }
}
