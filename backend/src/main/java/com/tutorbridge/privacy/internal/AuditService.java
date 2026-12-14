package com.tutorbridge.privacy.internal;

import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuditService {
    private final AdminCapabilities capabilities;
    private final AuditLog log;
    private final AuditEvents audit;

    AuditService(AdminCapabilities capabilities, AuditLog log, AuditEvents audit) {
        this.capabilities=capabilities; this.log=log; this.audit=audit;
    }

    @Transactional
    public Page<AuditLog.Entry> list(Actor actor, AuditLog.Filter filter, String cursor, Integer limit) {
        if (actor.role()!=Actor.Role.ADMIN || !capabilities.has(actor.accountId(),"AUDIT"))
            throw new ApiException(HttpStatus.FORBIDDEN,"AUDIT_FORBIDDEN","Bạn không có quyền xem nhật ký kiểm toán.");
        for (String text : new String[]{filter.objectType(),filter.eventType(),filter.traceId()})
            if (text!=null && text.length()>100) throw invalid();
        if (cursor!=null && cursor.length()>500) throw invalid();
        if (filter.from()!=null && filter.to()!=null && filter.from().isAfter(filter.to())) throw invalid();
        var page=log.page(filter,Cursor.decode(cursor),Page.limit(limit));
        audit.record(actor.accountId(),null,"AUDIT_LOG_READ","AUDIT_LOG",actor.accountId(),"READ");
        return page;
    }

    private static ApiException invalid() {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"AUDIT_FILTER_INVALID","Bộ lọc nhật ký kiểm toán không hợp lệ.");
    }
}
