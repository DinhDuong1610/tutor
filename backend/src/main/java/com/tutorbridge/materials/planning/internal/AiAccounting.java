package com.tutorbridge.materials.planning.internal;

import com.tutorbridge.platform.api.ApiException;
import java.time.*;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.*;

/** Caller holds class/session, sources and policy head before the budget lock. No provider I/O. */
@Component
@Transactional(propagation=Propagation.MANDATORY)
public class AiAccounting {
    private final JdbcClient jdbc;
    private final Clock clock;
    public AiAccounting(JdbcClient jdbc,Clock clock) { this.jdbc=jdbc; this.clock=clock; }
    public void reserve(UUID attempt,UUID job,UUID classroom,UUID tutor,String policy,long token,long estimate) {
        if(estimate<1) throw new IllegalArgumentException("Positive estimate required");
        jdbc.sql("select policy_version from budget_ledgers where policy_version=? for update").param(policy).query(String.class).single();
        int changed=jdbc.sql("""
            update budget_ledgers b set reserved_vnd=reserved_vnd+:estimate from ai_policies p
            where b.policy_version=:policy and p.version=b.policy_version and p.enabled
              and b.reserved_vnd+b.spent_vnd<=p.money_cap_vnd-:estimate
            """).param("estimate",estimate).param("policy",policy).update();
        if(changed!=1) throw new ApiException(HttpStatus.TOO_MANY_REQUESTS,"AI_BUDGET_EXHAUSTED","AI đã hết hạn mức chi phí.");
        jdbc.sql("""
            insert into ai_attempts(id,job_id,attempt_number,fencing_token,state,estimated_cost_vnd)
            values (?,?,1,?,'SENT',?)
            """).params(attempt,job,token,estimate).update();
        jdbc.sql("""
            insert into ai_reservations(attempt_id,class_id,tutor_id,local_date,policy_version,reserved_vnd,state)
            values (?,?,?,?,?,?,'HELD')
            """).params(attempt,classroom,tutor,clock.instant().atZone(ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate(),policy,estimate).update();
    }
    public void settle(UUID job,long token,String request,Long actual,boolean success) {
        if(actual!=null && actual<0) throw new IllegalArgumentException("Negative cost");
        var rows=jdbc.sql("""
            select a.id,r.policy_version,r.reserved_vnd,r.state from ai_attempts a
            join ai_reservations r on r.attempt_id=a.id where a.job_id=? and a.fencing_token=?
            """).params(job,token).query((rs,n)->new Reservation(rs.getObject(1,UUID.class),rs.getString(2),rs.getLong(3),rs.getString(4))).list();
        if(rows.isEmpty()) return; // A queued job has never contacted a provider.
        var row=rows.getFirst();
        jdbc.sql("select policy_version from budget_ledgers where policy_version=? for update").param(row.policy()).query(String.class).single();
        // State is re-read after waiting on the shared budget lock.
        String state=jdbc.sql("select state from ai_reservations where attempt_id=? for update").param(row.id()).query(String.class).single();
        if(!state.equals("HELD")) return;
        if(actual!=null) jdbc.sql("update budget_ledgers set reserved_vnd=reserved_vnd-?,spent_vnd=spent_vnd+? where policy_version=?")
                .params(row.reserved(),actual,row.policy()).update();
        jdbc.sql("update ai_reservations set state=? where attempt_id=?").params(actual==null?"UNKNOWN":"SETTLED",row.id()).update();
        jdbc.sql("update ai_attempts set state=?,provider_request_id=?,actual_cost_vnd=? where id=?")
                .params(actual==null?"UNKNOWN":success?"SUCCEEDED":"FAILED",request,actual,row.id()).update();
    }
    private record Reservation(UUID id,String policy,long reserved,String state) {}
}
