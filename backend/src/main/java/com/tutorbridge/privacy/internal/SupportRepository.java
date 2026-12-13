package com.tutorbridge.privacy.internal;

import com.tutorbridge.platform.api.Cursor;
import com.tutorbridge.platform.api.Page;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
public class SupportRepository {
    public record Case(UUID id, UUID reporterId, UUID relatedClassId, UUID assigneeId, Instant updatedAt,
            String state, String category, String description, long revision, Instant createdAt, String resolution) {}
    public record Message(UUID id, UUID caseId, UUID authorId, String audience, String text, Instant createdAt) {}

    private final JdbcClient jdbc;
    SupportRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    Optional<Case> find(UUID id, boolean lock) {
        return jdbc.sql("select * from support_cases where id=?" + (lock ? " for update" : ""))
                .param(id).query(SupportRepository::caseRow).optional();
    }

    void insert(UUID id, UUID reporter, UUID classId, String category, String description, Instant now) {
        jdbc.sql("""
                insert into support_cases(id,reporter_id,class_id,category,description,created_at,updated_at)
                values (?,?,?,?,?,?,?)
                """).params(id,reporter,classId,category,description,at(now),at(now)).update();
    }

    Page<Case> list(UUID actor, String queue, String state, UUID assigneeId, String cursor, Integer limit) {
        int size = Page.limit(limit);
        Cursor after = Cursor.decode(cursor);
        var query = jdbc.sql("""
                select * from support_cases where
                """ + switch (queue) {
                    case "MINE" -> " reporter_id=:actor";
                    case "ASSIGNED_TO_ME" -> " assignee_id=:actor";
                    case "UNASSIGNED" -> " assignee_id is null";
                    default -> " true";
                } + (state == null ? "" : " and state=:state")
                + (assigneeId == null ? "" : " and assignee_id=:assignee")
                + (after == null ? "" : " and (created_at,id)<(:at,:id)")
                + " order by created_at desc,id desc limit :limit")
                .param("limit",size+1);
        if (queue.equals("MINE") || queue.equals("ASSIGNED_TO_ME")) query=query.param("actor",actor);
        if (state != null) query = query.param("state",state);
        if (assigneeId != null) query = query.param("assignee",assigneeId);
        if (after != null) query = query.param("at",at(after.at())).param("id",after.id());
        return Page.of(query.query(SupportRepository::caseRow).list(),size,c -> new Cursor(c.createdAt(),c.id()));
    }

    void assign(Case c, UUID assignee, Instant now) {
        jdbc.sql("update support_cases set assignee_id=?,revision=revision+1,updated_at=? where id=?")
                .params(assignee,at(now),c.id()).update();
    }

    void transition(Case c, String state, String result, Instant now) {
        jdbc.sql("update support_cases set state=?,resolution=?,revision=revision+1,updated_at=? where id=?")
                .params(state,result,at(now),c.id()).update();
    }

    void event(UUID eventId, Case c, UUID actor, String state, String reason, UUID assignee, String result, Instant now) {
        jdbc.sql("""
                insert into support_case_events(id,case_id,actor_id,from_state,to_state,reason,occurred_at,
                    revision,previous_assignee_id,assignee_id,result) values (?,?,?,?,?,?,?,?,?,?,?)
                """).params(eventId,c.id(),actor,c.state(),state,reason,at(now),c.revision()+1,
                    c.assigneeId(),assignee,result).update();
    }

    Message append(UUID id, Case c, UUID author, String audience, String text, Instant now) {
        jdbc.sql("insert into support_messages(id,case_id,author_id,audience,body,created_at) values (?,?,?,?,?,?)")
                .params(id,c.id(),author,audience,text,at(now)).update();
        jdbc.sql("update support_cases set revision=revision+1,updated_at=? where id=?")
                .params(at(now),c.id()).update();
        return message(id).orElseThrow();
    }

    Optional<Message> message(UUID id) {
        return jdbc.sql("select * from support_messages where id=?").param(id)
                .query(SupportRepository::messageRow).optional();
    }

    Page<Message> messages(UUID caseId, boolean reporter, String cursor, Integer limit) {
        int size = Page.limit(limit);
        Cursor after = Cursor.decode(cursor);
        var query = jdbc.sql("select * from support_messages where case_id=:caseId"
                + (reporter ? " and audience='REPORTER_AND_SUPPORT'" : "")
                + (after == null ? "" : " and (created_at,id)<(:at,:id)")
                + " order by created_at desc,id desc limit :limit").param("caseId",caseId).param("limit",size+1);
        if (after != null) query = query.param("at",at(after.at())).param("id",after.id());
        return Page.of(query.query(SupportRepository::messageRow).list(),size,m -> new Cursor(m.createdAt(),m.id()));
    }

    private static Case caseRow(ResultSet rs, int row) throws SQLException {
        return new Case(rs.getObject("id",UUID.class),rs.getObject("reporter_id",UUID.class),
                rs.getObject("class_id",UUID.class),rs.getObject("assignee_id",UUID.class),
                rs.getTimestamp("updated_at").toInstant(),rs.getString("state"),rs.getString("category"),
                rs.getString("description"),rs.getLong("revision"),rs.getTimestamp("created_at").toInstant(),
                rs.getString("resolution"));
    }
    private static Message messageRow(ResultSet rs, int row) throws SQLException {
        return new Message(rs.getObject("id",UUID.class),rs.getObject("case_id",UUID.class),
                rs.getObject("author_id",UUID.class),rs.getString("audience"),rs.getString("body"),
                rs.getTimestamp("created_at").toInstant());
    }
    private static OffsetDateTime at(Instant now) { return now.atOffset(ZoneOffset.UTC); }
}
