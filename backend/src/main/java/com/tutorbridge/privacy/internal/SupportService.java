package com.tutorbridge.privacy.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.SupportRepository.Case;
import com.tutorbridge.privacy.internal.SupportRepository.Message;
import java.time.Clock;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.IdGenerator;

@Service
public class SupportService {
    public record CaseInput(String category, UUID relatedClassId, String description) {}
    public record MessageInput(String text, String audience) {}
    public record WrittenMessage(Message message, long revision) {}
    private static final Set<String> STATES = Set.of("NEW","IN_PROGRESS","WAITING_INFO","RESOLVED","CLOSED");
    private final SupportRepository cases;
    private final ClassAccess classes;
    private final CommandReceipts receipts;
    private final IdGenerator ids;
    private final Clock clock;
    private final Outbox outbox;

    SupportService(SupportRepository cases, ClassAccess classes, CommandReceipts receipts, IdGenerator ids, Clock clock, Outbox outbox) {
        this.cases=cases; this.classes=classes; this.receipts=receipts; this.ids=ids; this.clock=clock; this.outbox=outbox;
    }

    @Transactional
    public Receipted<Case> create(Actor actor, IdempotencyKey key, CaseInput input) {
        text(input.category(),100); text(input.description(),2000);
        // ClassAccess checks the current relationship, including for an ended class (UC14, BR08).
        if (input.relatedClassId()!=null) classes.lockClass(actor,input.relatedClassId());
        var receipt=receipts.begin(actor.accountId(),"CREATE_SUPPORT_CASE",key.value(),input);
        if (receipt.replay()) return new Receipted<>(get(actor,receipt.resultId()),receipt.id());
        UUID id=ids.generateId();
        cases.insert(id,actor.accountId(),input.relatedClassId(),input.category(),input.description(),clock.instant());
        receipts.succeed(receipt.id(),"SUPPORT_CASE",id);
        return new Receipted<>(get(actor,id),receipt.id());
    }

    public Case get(Actor actor, UUID id) { return own(actor,id,false); }

    public Page<Case> list(Actor actor, String queue, String state, UUID assigneeId, String cursor, Integer limit) {
        if (queue!=null && !Set.of("MINE","ASSIGNED_TO_ME","UNASSIGNED","ALL").contains(queue)) throw invalid();
        if (queue!=null && !"MINE".equals(queue)) throw forbidden();
        if (state!=null && !STATES.contains(state)) throw invalid();
        return cases.own(actor.accountId(),state,assigneeId,cursor,limit);
    }

    public Page<Message> messages(Actor actor, UUID id, String cursor, Integer limit) {
        own(actor,id,false);
        return cases.messages(id,true,cursor,limit);
    }

    @Transactional
    public Receipted<WrittenMessage> append(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, MessageInput input) {
        text(input.text(),2000);
        String audience=input.audience()==null ? "REPORTER_AND_SUPPORT" : input.audience();
        Case c=own(actor,id,true);
        if (!"REPORTER_AND_SUPPORT".equals(audience)) throw forbidden();
        var receipt=receipts.begin(actor.accountId(),"APPEND_SUPPORT_MESSAGE",key.value(),
                Map.of("caseId",id,"revision",expected.version(),"text",input.text(),"audience",audience));
        if (receipt.replay()) {
            Message message=cases.message(receipt.resultId()).orElseThrow(SupportService::missing);
            if (!message.caseId().equals(id) || !"REPORTER_AND_SUPPORT".equals(message.audience())) throw missing();
            return new Receipted<>(new WrittenMessage(message,c.revision()),receipt.id());
        }
        if (c.revision()!=expected.version()) throw WritePrecondition.stale();
        Message message=cases.append(ids.generateId(),c,actor.accountId(),audience,input.text(),clock.instant());
        if (c.assigneeId()!=null && !c.assigneeId().equals(actor.accountId())) {
            outbox.publish("SUPPORT_CASE",id,"SUPPORT_MESSAGE_APPENDED",
                    Map.of("recipientId",c.assigneeId(),"revision",c.revision()+1),"support-message:"+message.id());
        }
        receipts.succeed(receipt.id(),"SUPPORT_MESSAGE",message.id());
        return new Receipted<>(new WrittenMessage(message,c.revision()+1),receipt.id());
    }

    private Case own(Actor actor, UUID id, boolean lock) {
        Case c=cases.find(id,lock).orElseThrow(SupportService::missing);
        if (!c.reporterId().equals(actor.accountId())) throw missing();
        return c;
    }

    public boolean mayRead(Actor actor, String type, UUID id) {
        if ("SUPPORT_MESSAGE".equals(type)) {
            Message m=cases.message(id).orElse(null);
            if (m==null || !"REPORTER_AND_SUPPORT".equals(m.audience())) return false;
            id=m.caseId();
        }
        return cases.find(id,false).map(c -> c.reporterId().equals(actor.accountId())).orElse(false);
    }

    private static void text(String value, int max) {
        if (value==null || value.isBlank() || value.length()>max) throw invalid();
    }
    private static ApiException invalid() {
        return new ApiException(HttpStatus.UNPROCESSABLE_CONTENT,"VALIDATION_FAILED","Thông tin vụ việc không hợp lệ.");
    }
    private static ApiException forbidden() {
        return new ApiException(HttpStatus.FORBIDDEN,"SUPPORT_FORBIDDEN","Bạn không có quyền thực hiện thao tác này.");
    }
    private static ApiException missing() {
        return new ApiException(HttpStatus.NOT_FOUND,"SUPPORT_CASE_NOT_FOUND","Không tìm thấy vụ việc hỗ trợ.");
    }
}
