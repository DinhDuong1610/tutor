package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.*;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PrivacyRetryService {
    public record Input(String reason) {}
    private final PrivacyRequestsRepository requests;
    private final AdminCapabilities capabilities;
    private final CommandReceipts receipts;
    private final AuditEvents audit;
    private final JdbcClient jdbc;

    PrivacyRetryService(PrivacyRequestsRepository requests, AdminCapabilities capabilities,
            CommandReceipts receipts, AuditEvents audit, JdbcClient jdbc) {
        this.requests=requests; this.capabilities=capabilities; this.receipts=receipts;
        this.audit=audit; this.jdbc=jdbc;
    }

    @Transactional
    public Receipted<PrivacyRequestsRepository.Request> retry(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, Input input) {
        require(actor);
        var head=requests.lock(id).orElseThrow(PrivacyRetryService::missing);
        require(actor);
        if (input.reason()==null || input.reason().isBlank() || input.reason().length()>2000)
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Lý do phải có từ 1 đến 2.000 ký tự.");
        var receipt=receipts.begin(actor.accountId(),"RETRY_PRIVACY_STORES",key.value(),
                Map.of("requestId",id,"revision",expected.version(),"input",input));
        require(actor);
        if (receipt.replay()) return new Receipted<>(requests.reports(List.of(head),true).getFirst(),receipt.id());
        if (head.revision()!=expected.version()) throw WritePrecondition.stale();
        if (!Set.of("ACCOUNT","MATERIAL_VERSION").contains(head.scope())
                || !Set.of("PARTIAL_FAILURE","PURGING").contains(head.state())) throw conflict();
        // Keep attempts monotonic: a result from an expired lease must never match a new lease.
        int queued=jdbc.sql("""
                update privacy_store_tasks set state='PENDING',last_error_code=null,retry_at=null,
                  lease_until=null,evidence_ref=null,completed_at=null
                where request_id=? and state='FAILED'
                """).param(id).update();
        if (queued==0) throw conflict();
        jdbc.sql("update privacy_requests set state='PURGING',revision=revision+1 where id=?").param(id).update();
        audit.record(actor.accountId(),receipt.id(),"PRIVACY_STORES_RETRIED","PRIVACY_REQUEST",id,"QUEUED");
        receipts.succeed(receipt.id(),"PRIVACY_REQUEST",id);
        return new Receipted<>(requests.reports(List.of(requests.find(id).orElseThrow()),true).getFirst(),receipt.id());
    }

    private void require(Actor actor) {
        if (actor.role()!=Actor.Role.ADMIN || !capabilities.has(actor.accountId(),"PRIVACY")) throw missing();
    }
    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND,"PRIVACY_REQUEST_NOT_FOUND","Không tìm thấy yêu cầu xóa trong quyền.");
    }
    private static ApiException conflict() {
        return new ApiException(HttpStatus.CONFLICT,"PRIVACY_RETRY_STATE_CONFLICT","Không có kho lỗi có thể thử lại trong trạng thái hiện hành.");
    }
}
