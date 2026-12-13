package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.*;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.IdGenerator;

@Service
public class PrivacyHoldsService {
    public record Input(String minimalScope, String reason, Instant reviewAt) {}
    public record Result(PrivacyRequestsRepository.Hold hold, long revision) {}
    private final PrivacyRequestsRepository requests;
    private final AdminCapabilities capabilities;
    private final CommandReceipts receipts;
    private final AuditEvents audit;
    private final Notifications notifications;
    private final IdGenerator ids;
    private final Clock clock;
    PrivacyHoldsService(PrivacyRequestsRepository requests, AdminCapabilities capabilities, CommandReceipts receipts,
            AuditEvents audit, Notifications notifications, IdGenerator ids, Clock clock) {
        this.requests=requests; this.capabilities=capabilities; this.receipts=receipts;
        this.audit=audit; this.notifications=notifications; this.ids=ids; this.clock=clock;
    }
    @Transactional
    public Receipted<Result> hold(Actor actor, UUID id, IdempotencyKey key, WritePrecondition.Expected expected, Input input) {
        require(actor);
        var request=requests.lock(id).orElseThrow(PrivacyHoldsService::missing);
        require(actor); // Recheck after waiting for the request lock.
        if (input.minimalScope()==null || input.minimalScope().isBlank() || input.minimalScope().length()>1000
                || input.reason()==null || input.reason().isBlank() || input.reason().length()>2000 || input.reviewAt()==null)
            throw invalid();
        var receipt=receipts.begin(actor.accountId(),"HOLD_MINIMAL_PRIVACY_DATA",key.value(),
                Map.of("requestId",id,"revision",expected.version(),"input",input));
        require(actor);
        if (receipt.replay()) return new Receipted<>(new Result(requests.hold(receipt.resultId()).orElseThrow(PrivacyHoldsService::missing),
                request.revision()),receipt.id());
        if (request.revision()!=expected.version()) throw WritePrecondition.stale();
        if (requests.hasRunningStore(id))
            throw new ApiException(HttpStatus.CONFLICT,"PRIVACY_HOLD_STATE_CONFLICT","Một kho đang được xử lý. Vui lòng thử lại sau.");
        Instant now=clock.instant();
        if (!input.reviewAt().isAfter(now) || input.reviewAt().isAfter(now.plusSeconds(30L*86400))) throw invalid();
        // A hold cannot resurrect purged content or create an unbounded collection in the wire report.
        if (!requests.hasClasses(id))
            throw new ApiException(HttpStatus.CONFLICT,"PRIVACY_HOLD_EMPTY","Yêu cầu không có dữ liệu lớp để giữ tối thiểu.");
        if (requests.contentPurged(id) || requests.totalHolds(id)>=10
                || (java.util.Set.of("CLOSED","ACTIVE_STORES_PURGED").contains(request.state()) && !requests.contentHeld(id)))
            throw new ApiException(HttpStatus.CONFLICT,"PRIVACY_HOLD_STATE_CONFLICT","Không thể giữ thêm dữ liệu trong trạng thái hiện hành.");
        UUID holdId=ids.generateId();
        requests.addHold(holdId,id,actor.accountId(),input.minimalScope(),input.reason(),input.reviewAt(),now);
        // UC16 uses direct module APIs (K2); the in-app notification commits with the hold.
        notifications.deliver(request.requesterId(),holdId,"privacy.held","PRIVACY_REQUEST",id,Long.toString(request.revision()+1));
        audit.record(actor.accountId(),receipt.id(),"PRIVACY_MINIMAL_HOLD_CREATED","PRIVACY_REQUEST",id,"HELD_MINIMAL");
        receipts.succeed(receipt.id(),"PRIVACY_HOLD",holdId);
        return new Receipted<>(new Result(requests.hold(holdId).orElseThrow(),request.revision()+1),receipt.id());
    }
    public record ReleaseInput(String reason) {}
    @Transactional
    public Receipted<Result> release(Actor actor, UUID id, UUID holdId, IdempotencyKey key,
            WritePrecondition.Expected expected, ReleaseInput input) {
        require(actor);
        var request=requests.lock(id).orElseThrow(PrivacyHoldsService::missing);
        require(actor);
        var hold=requests.hold(holdId).filter(h -> h.requestId().equals(id)).orElseThrow(PrivacyHoldsService::missing);
        if (input.reason()==null || input.reason().isBlank() || input.reason().length()>2000) throw invalid();
        var receipt=receipts.begin(actor.accountId(),"RELEASE_MINIMAL_PRIVACY_HOLD",key.value(),
                Map.of("requestId",id,"holdId",holdId,"revision",expected.version(),"input",input));
        require(actor);
        if (receipt.replay()) return new Receipted<>(new Result(hold,request.revision()),receipt.id());
        if (request.revision()!=expected.version()) throw WritePrecondition.stale();
        if (hold.releasedAt()!=null || requests.hasRunningStore(id))
            throw new ApiException(HttpStatus.CONFLICT,"PRIVACY_HOLD_STATE_CONFLICT","Quyết định đã giải phóng hoặc một kho đang được xử lý.");
        requests.releaseHold(id,holdId,clock.instant(),input.reason());
        notifications.deliver(request.requesterId(),receipt.id(),"privacy.hold-released","PRIVACY_REQUEST",id,holdId.toString());
        audit.record(actor.accountId(),receipt.id(),"PRIVACY_MINIMAL_HOLD_RELEASED","PRIVACY_REQUEST",id,"RELEASED");
        receipts.succeed(receipt.id(),"PRIVACY_HOLD",holdId);
        return new Receipted<>(new Result(requests.hold(holdId).orElseThrow(),request.revision()+1),receipt.id());
    }
    public boolean visibleTo(Actor actor, UUID id) {
        return operator(actor) && requests.hold(id).isPresent();
    }
    private boolean operator(Actor actor) {
        return actor.role()==Actor.Role.ADMIN && capabilities.has(actor.accountId(),"PRIVACY");
    }
    private void require(Actor actor) { if (!operator(actor)) throw missing(); }
    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND,"PRIVACY_REQUEST_NOT_FOUND","Không tìm thấy yêu cầu xóa trong quyền.");
    }
    private static ApiException invalid() {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Phạm vi, lý do hoặc hạn rà lại không hợp lệ.");
    }
}
