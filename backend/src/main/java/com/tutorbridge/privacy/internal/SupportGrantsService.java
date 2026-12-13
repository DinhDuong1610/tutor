package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.materials.source.api.SourceVersions;
import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.SupportGrantsRepository.Grant;
import com.tutorbridge.privacy.internal.SupportGrantsRepository.Request;
import com.tutorbridge.privacy.internal.SupportRepository.Case;
import java.time.Clock;
import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.IdGenerator;

@Service
public class SupportGrantsService {
    public record OriginalScope(UUID materialVersionId) {}
    private record Locked(Case supportCase, Request request, Grant grant) {}
    private final SupportGrantsRepository grants;
    private final SupportRepository cases;
    private final AdminCapabilities capabilities;
    private final CommandReceipts receipts;
    private final AuditEvents audit;
    private final Clock clock;
    private final Parties parties;
    private final ObjectProvider<SupportSourceAuthorization> sources;
    private final SourceVersions versions;
    private final ClassAccess classes;
    private final IdGenerator ids;

    SupportGrantsService(SupportGrantsRepository grants, SupportRepository cases, AdminCapabilities capabilities,
            CommandReceipts receipts, AuditEvents audit, Clock clock,
            ObjectProvider<SupportSourceAuthorization> sources, Parties parties, SourceVersions versions,
            ClassAccess classes, IdGenerator ids) {
        this.grants = grants; this.cases = cases; this.capabilities = capabilities;
        this.receipts = receipts; this.audit = audit; this.clock = clock; this.sources = sources;
        this.parties = parties;
        this.versions = versions;
        this.classes = classes; this.ids = ids;
    }

    @Transactional
    public Receipted<Grant> approve(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, Instant expiresAt, String capability) {
        var request=ownerDecisionScope(actor,id,true);
        if (!"VIEW_ORIGINAL".equals(capability) || expiresAt==null)
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Quyền hỗ trợ không hợp lệ.");
        var receipt=receipts.begin(actor.accountId(),"APPROVE_SUPPORT_ACCESS",key.value(),
                Map.of("id",id,"revision",expected.version(),"expiresAt",expiresAt,"capability",capability));
        if (receipt.replay()) return new Receipted<>(grants.grantForRequest(id).orElseThrow(SupportGrantsService::missing),receipt.id());
        if (request.revision()!=expected.version()) throw WritePrecondition.stale();
        if (!"PENDING".equals(request.state()) || !expiresAt.isAfter(clock.instant())
                || expiresAt.isAfter(request.requestedUntil()) || expiresAt.isAfter(clock.instant().plusSeconds(86400))) throw conflict();
        grants.decide(id,"APPROVED",null);
        UUID grantId=ids.generateId();
        grants.approve(grantId,request,actor.accountId(),clock.instant(),expiresAt);
        audit.record(actor.accountId(),receipt.id(),"SUPPORT_ACCESS_APPROVED","SUPPORT_GRANT",grantId,"VIEW_ORIGINAL");
        receipts.succeed(receipt.id(),"SUPPORT_GRANT",grantId);
        return new Receipted<>(grants.grant(grantId,false).orElseThrow(),receipt.id());
    }

    @Transactional
    public Receipted<Request> reject(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, String reason) {
        reason(reason);
        var request=ownerDecisionScope(actor,id,false);
        var receipt=receipts.begin(actor.accountId(),"REJECT_SUPPORT_ACCESS",key.value(),
                Map.of("id",id,"revision",expected.version(),"reason",reason));
        if (receipt.replay()) return new Receipted<>(request,receipt.id());
        if (request.revision()!=expected.version()) throw WritePrecondition.stale();
        if (!"PENDING".equals(request.state())) throw conflict();
        grants.decide(id,"REJECTED",reason);
        audit.record(actor.accountId(),receipt.id(),"SUPPORT_ACCESS_REJECTED","SUPPORT_GRANT_REQUEST",id,"REJECTED");
        receipts.succeed(receipt.id(),"SUPPORT_GRANT_REQUEST",id);
        return new Receipted<>(grants.request(id,false).orElseThrow(),receipt.id());
    }

    private Request ownerDecisionScope(Actor actor, UUID id, boolean approving) {
        if (actor.role()!=Actor.Role.TUTOR) throw missing();
        var initial=grants.request(id,false).orElseThrow(SupportGrantsService::missing);
        var initialCase=cases.find(initial.caseId(),false).orElseThrow(SupportGrantsService::missing);
        if (initialCase.relatedClassId()==null) throw unavailable();
        classes.lockClass(actor,initialCase.relatedClassId());
        var c=cases.find(initial.caseId(),true).orElseThrow(SupportGrantsService::missing);
        var request=grants.request(id,true).orElseThrow(SupportGrantsService::missing);
        var source=versions.owned(actor,request.materialVersionId(),true);
        if (!source.ownerId().equals(actor.accountId()) || !source.classroom().classId().equals(c.relatedClassId())
                || approving && Set.of("REVOKED","DELETED").contains(source.state())
                || !parties.lockActiveTutor(actor.accountId())) throw missing();
        if (approving && (!Set.of("IN_PROGRESS","WAITING_INFO").contains(c.state()) || !request.requesterId().equals(c.assigneeId())
                || !capabilities.has(request.requesterId(),"SUPPORT"))) throw conflict();
        return request;
    }

    @Transactional
    public Request getRequest(Actor actor, UUID id) {
        var request = grants.request(id, false).orElseThrow(SupportGrantsService::missing);
        Case c = cases.find(request.caseId(), false).orElseThrow(SupportGrantsService::missing);
        if (!mayReadRequest(actor,request,c)) throw missing();
        audit.record(actor.accountId(), null, "SUPPORT_REQUEST_READ", "SUPPORT_GRANT_REQUEST", id, "READ");
        return request;
    }

    @Transactional
    public Page<SupportGrantsRepository.View> listCase(Actor actor, UUID id, String cursor, Integer limit) {
        Case c = cases.find(id, false).orElseThrow(SupportGrantsService::missing);
        if (!assigned(actor, c) && !(actor.role() == Actor.Role.ADMIN && capabilities.has(actor.accountId(), "MANAGE_SUPPORT"))) {
            // An owner-filtered query needs a source ownership projection; never expose all requests to the reporter.
            if (actor.accountId().equals(c.reporterId()) && actor.role() == Actor.Role.TUTOR) throw unavailable();
            throw missing();
        }
        var result = grants.listCase(id, cursor, limit);
        audit.record(actor.accountId(), null, "SUPPORT_REQUESTS_READ", "SUPPORT_CASE", id, "READ");
        return result;
    }

    @Transactional
    public Grant get(Actor actor, UUID id) {
        var scope = scope(id, false);
        if (!mayRead(actor, scope)) throw missing();
        audit.record(actor.accountId(), null, "SUPPORT_GRANT_READ", "SUPPORT_GRANT", id, "READ");
        return scope.grant();
    }

    @Transactional
    public Receipted<Request> cancel(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, String reason) {
        reason(reason);
        Request initial = grants.request(id, false).orElseThrow(SupportGrantsService::missing);
        Case c = cases.find(initial.caseId(), true).orElseThrow(SupportGrantsService::missing);
        Request request = grants.request(id, true).orElseThrow(SupportGrantsService::missing);
        if (!actor.accountId().equals(request.requesterId()) || !assigned(actor, c)) throw missing();
        var receipt = receipts.begin(actor.accountId(), "CANCEL_SUPPORT_ACCESS", key.value(),
                Map.of("id", id, "revision", expected.version(), "reason", reason));
        if (receipt.replay()) return new Receipted<>(request, receipt.id());
        if (request.revision() != expected.version()) throw WritePrecondition.stale();
        if (!"PENDING".equals(request.state())) throw conflict();
        grants.cancel(id, reason);
        // Audit holds only the decision code: free text may contain personal data (INV-63).
        audit.record(actor.accountId(), receipt.id(), "SUPPORT_ACCESS_CANCELLED", "SUPPORT_GRANT_REQUEST", id, "CANCELLED");
        receipts.succeed(receipt.id(), "SUPPORT_GRANT_REQUEST", id);
        return new Receipted<>(grants.request(id, false).orElseThrow(), receipt.id());
    }

    @Transactional
    public Receipted<Grant> revoke(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, String reason) {
        reason(reason);
        var scope = scope(id, true);
        // Only the explicitly authorized grantor branch until S0 defines other revokers.
        if (!grantor(actor, scope.grant())) throw missing();
        var receipt = receipts.begin(actor.accountId(), "REVOKE_SUPPORT_ACCESS", key.value(),
                Map.of("id", id, "revision", expected.version(), "reason", reason));
        if (receipt.replay()) return new Receipted<>(scope.grant(), receipt.id());
        if (scope.grant().revision() != expected.version()) throw WritePrecondition.stale();
        if (scope.grant().revokedAt() != null) throw conflict();
        grants.revoke(id, clock.instant(), reason);
        audit.record(actor.accountId(), receipt.id(), "SUPPORT_ACCESS_REVOKED", "SUPPORT_GRANT", id, "REVOKED");
        receipts.succeed(receipt.id(), "SUPPORT_GRANT", id);
        return new Receipted<>(grants.grant(id, false).orElseThrow(), receipt.id());
    }

    /** Runs before storage I/O. Controller rechecks after opening the stream and before returning it. */
    @Transactional
    public OriginalScope original(Actor actor, UUID id, boolean recordRead) {
        var scope = scope(id, true);
        Grant g = scope.grant();
        Case c = scope.supportCase();
        if (!actor.accountId().equals(g.granteeId()) || !assigned(actor, c)
                || !Set.of("IN_PROGRESS", "WAITING_INFO").contains(c.state())
                || !"APPROVED".equals(scope.request().state()) || !"VIEW_ORIGINAL".equals(g.capability())
                || g.revokedAt() != null || !g.expiresAt().isAfter(clock.instant())
                || !grants.hasStarted(id, clock.instant())) throw missing();
        var source = sources.getIfAvailable();
        if (source == null) throw unavailable();
        if (!source.mayRead(scope.request().materialVersionId(), g.approvedBy(), c.relatedClassId())) throw missing();
        if (recordRead) audit.record(actor.accountId(), null, "SUPPORT_ORIGINAL_READ", "SUPPORT_GRANT", id, "VIEW_ORIGINAL");
        return new OriginalScope(scope.request().materialVersionId());
    }

    public boolean visibleTo(Actor actor, String type, UUID id) {
        if ("SUPPORT_GRANT_REQUEST".equals(type)) {
            var request = grants.request(id, false).orElse(null);
            if (request == null) return false;
            return cases.find(request.caseId(), false).map(c -> mayReadRequest(actor, request, c)).orElse(false);
        }
        var grant = grants.grant(id, false).orElse(null);
        return grant != null && mayRead(actor, scope(id, false));
    }

    private boolean mayReadRequest(Actor actor, Request request, Case c) {
        if (actor.accountId().equals(request.requesterId()) && assigned(actor,c)) return true;
        if (actor.role()!=Actor.Role.TUTOR || !parties.isActiveTutor(actor.accountId())) return false;
        try {
            var source=versions.owned(actor,request.materialVersionId(),false);
            return source.ownerId().equals(actor.accountId()) && source.classroom().classId().equals(c.relatedClassId());
        } catch (ApiException denied) {
            if (denied.status()!=HttpStatus.NOT_FOUND && denied.status()!=HttpStatus.FORBIDDEN) throw denied;
            return false;
        }
    }

    private boolean mayRead(Actor actor, Locked scope) {
        return grantor(actor, scope.grant())
                || actor.role() == Actor.Role.ADMIN && capabilities.has(actor.accountId(), "SUPPORT")
                    && (actor.accountId().equals(scope.grant().granteeId()) || assigned(actor, scope.supportCase()));
    }

    private boolean grantor(Actor actor, Grant grant) {
        return actor.role() == Actor.Role.TUTOR && actor.accountId().equals(grant.approvedBy())
                && parties.isActiveTutor(actor.accountId());
    }

    private boolean assigned(Actor actor, Case c) {
        return actor.role() == Actor.Role.ADMIN && actor.accountId().equals(c.assigneeId())
                && capabilities.has(actor.accountId(), "SUPPORT");
    }

    private Locked scope(UUID id, boolean lock) {
        Grant initial = grants.grant(id, false).orElseThrow(SupportGrantsService::missing);
        Request request = grants.request(initial.requestId(), false).orElseThrow(SupportGrantsService::missing);
        Case c = cases.find(request.caseId(), lock).orElseThrow(SupportGrantsService::missing);
        if (lock) request = grants.request(request.id(), true).orElseThrow(SupportGrantsService::missing);
        return new Locked(c, request, grants.grant(id, lock).orElseThrow(SupportGrantsService::missing));
    }

    private static void reason(String reason) {
        if (reason == null || reason.isBlank() || reason.length() > 500)
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED", "Lý do không hợp lệ.");
    }
    public static ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "SUPPORT_SOURCE_UNAVAILABLE", "Chưa thể kiểm tra và đọc nguồn hỗ trợ. Vui lòng thử lại sau.");
    }
    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND, "SUPPORT_GRANT_NOT_FOUND", "Không tìm thấy quyền hỗ trợ.");
    }
    private static ApiException conflict() {
        return new ApiException(HttpStatus.CONFLICT, "SUPPORT_GRANT_STATE_CONFLICT", "Trạng thái quyền hỗ trợ không cho phép thao tác này.");
    }
}
