package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.platform.api.ApiException;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/** TX10 caller checks access and locks the class/session before creating the context and snapshot. */
@Component
public class PlanningLogSnapshots {
    private final JdbcClient jdbc;
    public PlanningLogSnapshots(JdbcClient jdbc) { this.jdbc=jdbc; }

    @Transactional(propagation=Propagation.MANDATORY)
    public void capture(UUID contextId,UUID classId,List<UUID> logs) {
        if(logs.size()>100 || logs.stream().anyMatch(java.util.Objects::isNull) || new HashSet<>(logs).size()!=logs.size()) throw invalid();
        if(jdbc.sql("select id from preparation_contexts where id=? and class_id=? for update")
                .params(contextId,classId).query(UUID.class).optional().isEmpty()) throw invalid();
        if(logs.isEmpty()) return;
        // Share locks keep a concurrent withdrawal from changing eligibility until this snapshot commits.
        var eligible=jdbc.sql("""
                select log_version_id from planning_log_projections where class_id=:classId
                  and log_version_id in (:logs) and confirmed_at is not null
                  and (withdrawn_at is null or confirmed_at>withdrawn_at)
                order by log_version_id for share
                """).param("classId",classId).param("logs",logs).query(UUID.class).list();
        if(eligible.size()!=logs.size()) throw invalid();
        jdbc.sql("""
                insert into context_logs(context_id,log_version_id,class_id,summary,confirmed_at)
                select :contextId,log_version_id,class_id,summary,confirmed_at from planning_log_projections
                where class_id=:classId and log_version_id in (:logs)
                """).param("contextId",contextId).param("classId",classId).param("logs",logs).update();
    }

    private static ApiException invalid() {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"CONTEXT_LOG_NOT_ELIGIBLE",
                "Nhật ký chưa đủ xác nhận hoặc không thuộc bối cảnh này.");
    }
}
