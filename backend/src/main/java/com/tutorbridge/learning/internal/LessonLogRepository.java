package com.tutorbridge.learning.internal;

import com.tutorbridge.learning.api.LessonLogData.*;
import com.tutorbridge.platform.api.Cursor;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class LessonLogRepository {
    private static final String LOG_SELECT = """
            select v.*, lower(actual_during) as actual_start,upper(actual_during) as actual_end,
                coalesce(h.revision,1) as head_revision,
                coalesce((select d.decision from attendance_decisions d where d.log_version_id=v.id
                 order by decision_revision desc limit 1),
                 case when v.disputed then 'DISPUTE' when v.parent_attendance_confirmed_at is not null then 'AGREE' end) as latest_decision
            from lesson_log_versions v left join lesson_log_heads h on h.session_id=v.session_id
            """;
    record Head(UUID sessionId, UUID classId, UUID publishedId, long revision, String resultState) {}
    record Log(Version value, long revision) {}
    private final JdbcClient jdbc;
    LessonLogRepository(JdbcClient jdbc) { this.jdbc=jdbc; }

    Optional<Head> head(UUID session, boolean lock) {
        return jdbc.sql("select session_id,class_id,current_published_version_id,revision,result_state from lesson_log_heads where session_id=?"
                +(lock ? " for update" : "")).param(session).query((rs,n)->new Head(
                        rs.getObject(1,UUID.class),rs.getObject(2,UUID.class),rs.getObject(3,UUID.class),rs.getLong(4),rs.getString(5))).optional();
    }
    Head createHead(UUID session, UUID classId) {
        jdbc.sql("insert into lesson_log_heads(session_id,class_id) values (?,?)").params(session,classId).update();
        return head(session,true).orElseThrow();
    }
    Optional<UUID> sessionOf(UUID id) {
        return jdbc.sql("select session_id from lesson_log_versions where id=?").param(id).query(UUID.class).optional();
    }
    Optional<Log> log(UUID id, boolean lock) {
        return jdbc.sql(LOG_SELECT+" where v.id=?"+(lock ? " for update of v" : "")).param(id).query((rs,n)->map(rs)).optional();
    }
    List<Log> versions(UUID session, boolean drafts, Cursor after, int limit) {
        // Versions have a unique, increasing number per session, including unpublished drafts.
        var query=jdbc.sql(LOG_SELECT+" where v.session_id=:session"
                +(drafts ? "" : " and v.status='PUBLISHED'")
                +(after==null ? "" : " and v.version<:version")+" order by v.version desc limit :limit")
                .param("session",session).param("limit",limit);
        if (after!=null) query=query.param("version",after.at().getEpochSecond());
        return query.query((rs,n)->map(rs)).list();
    }
    List<AttendanceDecision> decisions(UUID session, Cursor after, int limit) {
        var query=jdbc.sql("""
                select d.* from attendance_decisions d join lesson_log_versions v on v.id=d.log_version_id
                where v.session_id=:session
                """+(after==null ? "" : " and (d.decided_at,d.id)<(:at,:id)")
                +" order by d.decided_at desc,d.id desc limit :limit").param("session",session).param("limit",limit);
        if (after!=null) query=query.param("at",time(after.at())).param("id",after.id());
        return query.query((rs,n)->mapDecision(rs)).list();
    }
    private static Log map(ResultSet rs) throws SQLException {
        boolean published="PUBLISHED".equals(rs.getString("status"));
        String decision=rs.getString("latest_decision");
        AttendanceState attendance=!published ? AttendanceState.NOT_REQUESTED : decision==null ? AttendanceState.PENDING
                : "AGREE".equals(decision) ? AttendanceState.AGREED : AttendanceState.DISPUTED;
        Instant start=instant(rs,"actual_start");
        boolean eligible=published && attendance==AttendanceState.AGREED && "PRESENT".equals(rs.getString("reported_attendance"));
        return new Log(new Version(rs.getObject("id",UUID.class),rs.getObject("class_id",UUID.class),
                rs.getObject("session_id",UUID.class),rs.getLong("version"),rs.getLong("head_revision"),
                Status.valueOf(rs.getString("status")),ReportedAttendance.valueOf(rs.getString("reported_attendance")),
                start==null ? null : new Window(start,instant(rs,"actual_end")),rs.getString("taught_content"),
                rs.getString("professional_feedback"),rs.getString("next_plan"),instant(rs,"published_at"),attendance,eligible),rs.getLong("revision"));
    }
    private static Instant instant(ResultSet rs, String name) throws SQLException {
        var value=rs.getTimestamp(name); return value==null ? null : value.toInstant();
    }
    private static OffsetDateTime time(Instant value) { return value==null ? null : value.atOffset(ZoneOffset.UTC); }

    UUID insert(UUID id, UUID session, UUID classId, Input input) {
        jdbc.sql("""
                insert into lesson_log_versions(id,session_id,class_id,version,reported_attendance,actual_during,
                    taught_content,professional_feedback,next_plan)
                values (?,?,?,(select coalesce(max(version),0)+1 from lesson_log_versions where session_id=?),?,
                    case when cast(? as timestamptz) is null then null else tstzrange(?,?,'[)') end,?,?,?)
                """).params(id,session,classId,session,input.reportedAttendance().name(),
                        time(input.actualDuring()==null ? null : input.actualDuring().start()),
                        time(input.actualDuring()==null ? null : input.actualDuring().start()),
                        time(input.actualDuring()==null ? null : input.actualDuring().end()),
                        input.taughtContent(),input.professionalFeedback(),input.nextPlan()).update();
        return id;
    }
    void update(UUID id, Input input) {
        jdbc.sql("""
                update lesson_log_versions set reported_attendance=?,
                    actual_during=case when cast(? as timestamptz) is null then null else tstzrange(?,?,'[)') end,
                    taught_content=?,professional_feedback=?,next_plan=?,revision=revision+1
                where id=? and status='DRAFT'
                """).params(input.reportedAttendance().name(),time(input.actualDuring()==null ? null : input.actualDuring().start()),
                        time(input.actualDuring()==null ? null : input.actualDuring().start()),
                        time(input.actualDuring()==null ? null : input.actualDuring().end()),input.taughtContent(),
                        input.professionalFeedback(),input.nextPlan(),id).update();
    }
    void publish(UUID id, UUID session, UUID actor, UUID student, Instant now) {
        jdbc.sql("update lesson_log_versions set status='PUBLISHED',published_by=?,published_at=?,tutor_confirmed_at=?,publication_student_id=? where id=? and status='DRAFT'")
                .params(actor,time(now),time(now),student,id).update();
        jdbc.sql("update lesson_log_heads set current_published_version_id=?,revision=revision+1,result_state='AWAITING_PARENT' where session_id=?")
                .params(id,session).update();
    }
    AttendanceDecision decide(UUID id, UUID classId, UUID session, UUID actor, AttendanceInput input,
            ResultState state, UUID command, Instant now) {
        jdbc.sql("""
                insert into attendance_decisions(id,log_version_id,class_id,decision_revision,actor_id,decision,note,decided_at,command_id,result_state)
                values (?,?,?,(select coalesce(max(decision_revision),0)+1 from attendance_decisions where log_version_id=?),?,?,?,?,?,?)
                """).params(id,input.logVersionId(),classId,input.logVersionId(),actor,input.decision().name(),
                        input.note()==null ? "" : input.note(),time(now),command,state.name()).update();
        jdbc.sql("update lesson_log_heads set revision=revision+1,result_state=? where session_id=?").params(state.name(),session).update();
        return decision(id).orElseThrow();
    }
    Optional<AttendanceDecision> decision(UUID id) {
        return jdbc.sql("select * from attendance_decisions where id=?").param(id).query((rs,n)->mapDecision(rs)).optional();
    }
    private static AttendanceDecision mapDecision(ResultSet rs) throws SQLException {
        return new AttendanceDecision(
                rs.getObject("id",UUID.class),rs.getObject("log_version_id",UUID.class),rs.getLong("decision_revision"),
                Decision.valueOf(rs.getString("decision")),rs.getObject("actor_id",UUID.class),rs.getString("note"),
                instant(rs,"decided_at"),ResultState.valueOf(rs.getString("result_state")));
    }
}
