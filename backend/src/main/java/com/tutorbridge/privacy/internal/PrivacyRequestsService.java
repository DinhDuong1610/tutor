package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.*;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class PrivacyRequestsService {
    private final PrivacyRequestsRepository requests;
    private final AdminCapabilities capabilities;
    private final AuditEvents audit;
    PrivacyRequestsService(PrivacyRequestsRepository requests, AdminCapabilities capabilities, AuditEvents audit) {
        this.requests=requests; this.capabilities=capabilities; this.audit=audit;
    }
    @Transactional
    public PrivacyRequestsRepository.Request get(Actor actor, UUID id) {
        var head=requests.find(id).orElseThrow(PrivacyRequestsService::missing);
        boolean operator=operator(actor);
        if (!operator && !head.requesterId().equals(actor.accountId())) throw missing();
        var report=requests.reports(List.of(head),operator).getFirst();
        audit.record(actor.accountId(),null,"PRIVACY_REQUEST_READ","PRIVACY_REQUEST",id,"READ");
        return report;
    }
    @Transactional
    public Page<PrivacyRequestsRepository.Request> list(Actor actor, String state, String scope, String cursor, Integer limit) {
        if (state!=null && !Set.of("BLOCKED_PENDING_PURGE","PURGING","PARTIAL_FAILURE","ACTIVE_STORES_PURGED","CLOSED").contains(state)
                || scope!=null && !Set.of("ACCOUNT","STUDENT","MATERIAL_VERSION").contains(scope))
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Bộ lọc yêu cầu xóa không hợp lệ.");
        boolean operator=operator(actor);
        var page=requests.list(operator ? null : actor.accountId(),state,scope,cursor,limit);
        var reports=requests.reports(page.items(),operator);
        audit.record(actor.accountId(),null,"PRIVACY_REQUESTS_READ","ACCOUNT",actor.accountId(),"READ");
        return new Page<>(reports,page.nextCursor());
    }
    private boolean operator(Actor actor) {
        return actor.role()==Actor.Role.ADMIN && capabilities.has(actor.accountId(),"PRIVACY");
    }
    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND,"PRIVACY_REQUEST_NOT_FOUND","Không tìm thấy yêu cầu xóa trong quyền.");
    }
    static ApiException unavailable() {
        return new ApiException(HttpStatus.SERVICE_UNAVAILABLE,"PRIVACY_REPORT_UNAVAILABLE","Chưa thể trả đủ báo cáo giữ dữ liệu tối thiểu.");
    }
}
