package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.AccountStatus;
import com.tutorbridge.classes.api.AccountClasses;
import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.*;
import java.time.Clock;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SupportAccountsService {
    public record Input(UUID caseId, String reason) {}
    private final AccountStatus accounts;
    private final AdminCapabilities capabilities;
    private final SupportRepository cases;
    private final SupportAccountsRepository decisions;
    private final CommandReceipts receipts;
    private final AuditEvents audit;
    private final Clock clock;
    private final Outbox outbox;
    private final AccountClasses classes;
    private final com.tutorbridge.classes.api.ClassesErasure erasureClasses;
    public record View(UUID accountId, String role, String status, int activeClassCount, long revision) {}

    SupportAccountsService(AccountStatus accounts, AdminCapabilities capabilities, SupportRepository cases,
            SupportAccountsRepository decisions, CommandReceipts receipts, AuditEvents audit, Clock clock, Outbox outbox,
            AccountClasses classes, com.tutorbridge.classes.api.ClassesErasure erasureClasses) {
        this.accounts=accounts; this.capabilities=capabilities; this.cases=cases; this.decisions=decisions;
        this.receipts=receipts; this.audit=audit; this.clock=clock;
        this.outbox=outbox;
        this.classes=classes;
        this.erasureClasses=erasureClasses;
    }

    @Transactional
    public View view(Actor actor, UUID id) {
        if (!manager(actor) && !(actor.role()==Actor.Role.ADMIN
                && capabilities.has(actor.accountId(),"SUPPORT") && relatedAssignedCase(actor.accountId(),id)))
            throw missing();
        var account=accounts.view(id).orElseThrow(SupportAccountsService::missing);
        var result=new View(id,account.role(),account.status(),classes.activeClassCount(id),account.revision());
        audit.record(actor.accountId(),null,"SUPPORT_ACCOUNT_READ","SUPPORT_ACCOUNT",id,"READ");
        return result;
    }

    @Transactional
    public Receipted<AccountStatus.View> change(Actor actor, UUID id, boolean lock, Input input,
            IdempotencyKey key, WritePrecondition.Expected expected) {
        if (input.reason() == null || input.reason().isBlank() || input.reason().length()>500)
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Lý do không hợp lệ.");
        authorize(actor,id,input.caseId());
        var receipt=receipts.begin(actor.accountId(),lock ? "LOCK_ACCOUNT" : "UNLOCK_ACCOUNT",key.value(),
                Map.of("accountId",id,"input",input,"revision",expected.version()));
        // A duplicate receipt may have waited for another transaction.
        authorize(actor,id,input.caseId());
        if (receipt.replay()) return new Receipted<>(accounts.view(id).orElseThrow(SupportAccountsService::missing),receipt.id());
        var changed=(lock ? accounts.lock(id,expected.version()) : accounts.unlock(id,expected.version()))
                .orElseThrow(SupportAccountsService::missing);
        authorize(actor,id,input.caseId()); // Account-row locking may also have waited for a revocation.
        decisions.decision(receipt.id(),id,actor.accountId(),input.caseId(),lock ? "LOCK" : "UNLOCK",
                input.reason(),changed.revision(),clock.instant());
        audit.record(actor.accountId(),receipt.id(),lock ? "ACCOUNT_LOCKED" : "ACCOUNT_UNLOCKED","SUPPORT_ACCOUNT",id,
                lock ? "LOCKED" : "ACTIVE");
        if (lock) {
            outbox.publish("SUPPORT_ACCOUNT",id,"SUPPORT_ACCOUNT_LOCKED",
                    Map.of("accountId",id,"revision",changed.revision(),"operationId",receipt.id()),
                    "support-account-lock:"+receipt.id());
        }
        receipts.succeed(receipt.id(),"SUPPORT_ACCOUNT",id);
        return new Receipted<>(changed,receipt.id());
    }

    private void authorize(Actor actor, UUID id, UUID caseId) {
        boolean manager=manager(actor);
        if (!manager && (actor.role()!=Actor.Role.ADMIN || !capabilities.has(actor.accountId(),"SUPPORT"))) throw missing();
        if (caseId == null) {
            if (!manager) throw missing();
            return;
        }
        var c=cases.find(caseId,true).orElseThrow(SupportAccountsService::missing);
        // Recheck after the case-row lock wait; do not keep an earlier capability decision.
        if (manager(actor)) return;
        if (!capabilities.has(actor.accountId(),"SUPPORT")) throw missing();
        if (!actor.accountId().equals(c.assigneeId()) || !Set.of("NEW","IN_PROGRESS","WAITING_INFO").contains(c.state())) throw missing();
        if (!id.equals(c.reporterId()) && !classMember(c.relatedClassId(),id)) throw missing();
    }

    private boolean classMember(UUID classroom,UUID account) {
        return classroom!=null && erasureClasses.scope(classroom).map(c -> c.containsAccount(account)).orElse(false);
    }
    private boolean relatedAssignedCase(UUID assignee,UUID target) {
        UUID after=null;
        while (true) {
            var page=decisions.assignedCases(assignee,after);
            for (var c : page) if (target.equals(c.reporterId()) || classMember(c.classId(),target)) return true;
            if (page.size()<200) return false;
            after=page.getLast().id();
        }
    }

    public boolean manager(Actor actor) {
        return actor.role()==Actor.Role.ADMIN && capabilities.has(actor.accountId(),"MANAGE_SUPPORT");
    }
    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND,"SUPPORT_ACCOUNT_NOT_FOUND","Không tìm thấy tài khoản trong phạm vi hỗ trợ.");
    }
}
