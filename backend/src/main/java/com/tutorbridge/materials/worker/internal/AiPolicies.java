package com.tutorbridge.materials.worker.internal;

import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.*;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.util.IdGenerator;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionOperations;

/** Versioned policy and budget ledger. Provider credentials never enter this service. */
@Service
public class AiPolicies {
    public record Input(@NotNull Boolean enabled,@Size(max=100) String provider,@Size(max=100) String model,
            @Min(1) Long moneyCapVnd,@NotBlank @Size(max=500) String reason) {}
    public record Policy(String version,boolean enabled,String provider,String model,Long moneyCapVnd,
            long spentVnd,int queuedJobs,int runningJobs,int classDayLimit,int tutorDayLimit,int queueLimit,int timeoutSeconds) {}
    public record Result(Policy body,long revision,UUID operationId) {}
    private record Head(String version,long revision) {}
    private final JdbcClient jdbc;
    private final AdminCapabilities capabilities;
    private final CommandReceipts receipts;
    private final AuditEvents audit;
    private final Outbox outbox;
    private final TransactionOperations tx;
    private final IdGenerator ids;
    public AiPolicies(JdbcClient jdbc,AdminCapabilities capabilities,CommandReceipts receipts,AuditEvents audit,
            Outbox outbox,TransactionOperations tx,IdGenerator ids) {
        this.jdbc=jdbc; this.capabilities=capabilities; this.receipts=receipts; this.audit=audit; this.outbox=outbox; this.tx=tx;
        this.ids=ids;
    }
    public Result get(Actor actor) {
        authorize(actor);
        Head head=head(false);
        return new Result(policy(head.version()),head.revision(),null);
    }
    public Result update(Actor actor,IdempotencyKey key,long expected,Input input) {
        return tx.execute(s->{
            authorize(actor);
            Head head=head(true);
            authorize(actor);
            var receipt=receipts.begin(actor.accountId(),"UPDATE_AI_POLICY",key.value(),
                    java.util.Map.of("input",input,"revision",expected));
            if(receipt.replay()) {
                var prior=jdbc.sql("select policy_version as version,revision from ai_policy_commands where command_id=?")
                        .param(receipt.id()).query(Head.class).single();
                return new Result(policy(prior.version()),prior.revision(),receipt.id());
            }
            if(head.revision()!=expected) throw WritePrecondition.stale();
            if(input.enabled()==null || input.reason()==null || input.reason().isBlank()
                    || input.moneyCapVnd()!=null && input.moneyCapVnd()<1
                    || Boolean.TRUE.equals(input.enabled()) && (blank(input.provider()) || blank(input.model()) || input.moneyCapVnd()==null))
                throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"AI_POLICY_INVALID","Cấu hình AI cần nhà cung cấp, model và trần chi hợp lệ.");
            String version=ids.generateId().toString();
            // Limits are configuration already stored in the previous policy, never hardcoded here.
            jdbc.sql("""
                    insert into ai_policies(version,enabled,provider,model,money_cap_vnd,class_day_limit,tutor_day_limit,
                      global_running_limit,tutor_running_limit,queue_limit,timeout_seconds,change_reason,created_by)
                    select ?,?,?,?,?,class_day_limit,tutor_day_limit,global_running_limit,tutor_running_limit,
                      queue_limit,timeout_seconds,?,? from ai_policies where version=?
                    """).params(version,input.enabled(),input.provider(),input.model(),input.moneyCapVnd(),input.reason(),actor.accountId(),head.version()).update();
            jdbc.sql("insert into budget_ledgers(policy_version) values (?)").param(version).update();
            jdbc.sql("update ai_policy_head set policy_version=?,revision=revision+1 where singleton").param(version).update();
            jdbc.sql("insert into ai_policy_commands(command_id,policy_version,revision) values (?,?,?)")
                    .params(receipt.id(),version,head.revision()+1).update();
            audit.record(actor.accountId(),receipt.id(),"AI_POLICY_UPDATED","AI_POLICY",receipt.id(),"SUCCEEDED");
            outbox.publish("AI_POLICY",receipt.id(),"AI_POLICY_UPDATED",java.util.Map.of("policyVersion",version),"ai-policy:"+receipt.id());
            receipts.succeed(receipt.id(),"AI_POLICY_UPDATE",receipt.id());
            return new Result(policy(version),head.revision()+1,receipt.id());
        });
    }
    void authorize(Actor actor) {
        if(actor.role()!=Actor.Role.ADMIN || !capabilities.has(actor.accountId(),"CONFIGURE_AI"))
            throw new ApiException(HttpStatus.FORBIDDEN,"AI_POLICY_FORBIDDEN","Bạn không có quyền cấu hình AI.");
    }
    private Head head(boolean lock) {
        return jdbc.sql("select policy_version as version,revision from ai_policy_head where singleton"+(lock?" for update":""))
                .query(Head.class).single();
    }
    private Policy policy(String version) {
        return jdbc.sql("""
                select p.*,coalesce(b.reserved_vnd,0)+coalesce(b.spent_vnd,0) as total,
                  (select count(*) from ai_jobs j where j.policy_version=p.version and j.state='QUEUED') as queued,
                  (select count(*) from ai_jobs j where j.policy_version=p.version and j.state='RUNNING') as running
                from ai_policies p left join budget_ledgers b on b.policy_version=p.version where p.version=?
                """).param(version).query((rs,n)->new Policy(rs.getString("version"),rs.getBoolean("enabled"),rs.getString("provider"),
                        rs.getString("model"),rs.getObject("money_cap_vnd",Long.class),rs.getLong("total"),rs.getInt("queued"),rs.getInt("running"),
                        rs.getInt("class_day_limit"),rs.getInt("tutor_day_limit"),rs.getInt("queue_limit"),rs.getInt("timeout_seconds"))).single();
    }
    private static boolean blank(String value) { return value==null || value.isBlank(); }
}
