package com.tutorbridge.privacy.internal;

import java.time.Instant;
import java.time.ZoneOffset;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

@Repository
class SupportAccountsRepository {
    private final JdbcClient jdbc;
    SupportAccountsRepository(JdbcClient jdbc) { this.jdbc = jdbc; }

    record RelatedCase(UUID reporterId, UUID classId, UUID id) {}
    java.util.List<RelatedCase> assignedCases(UUID assignee, UUID after) {
        return jdbc.sql("""
                select reporter_id,class_id,id from support_cases where assignee_id=?
                  and state in ('NEW','IN_PROGRESS','WAITING_INFO') and (cast(? as uuid) is null or id>?)
                order by id limit 200
                """).params(assignee,after,after).query(RelatedCase.class).list();
    }

    void decision(UUID command, UUID account, UUID actor, UUID caseId, String action, String reason, long revision, Instant now) {
        jdbc.sql("""
                insert into support_account_decisions(command_id,account_id,actor_id,case_id,action,reason,account_revision,occurred_at)
                values (?,?,?,?,?,?,?,?)
                """).params(command,account,actor,caseId,action,reason,revision,now.atOffset(ZoneOffset.UTC)).update();
    }
}
