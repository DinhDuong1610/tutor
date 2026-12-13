package com.tutorbridge.privacy.internal;

import com.tutorbridge.classes.api.ClassAccess;
import com.tutorbridge.identity.api.AdminCapabilities;
import com.tutorbridge.platform.api.*;
import com.tutorbridge.privacy.internal.SupportRepository.Case;
import com.tutorbridge.privacy.internal.SupportRepository.Message;
import java.time.Clock;
import java.time.Instant;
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
    public record TransitionInput(String state, String reason, String result) {}
    private static final Set<String> STATES = Set.of("NEW","IN_PROGRESS","WAITING_INFO","RESOLVED","CLOSED");
    private final SupportRepository cases;
    private final ClassAccess classes;
    private final CommandReceipts receipts;
    private final IdGenerator ids;
    private final Clock clock;
    private final Outbox outbox;
    private final AdminCapabilities capabilities;
    private final AuditEvents audit;

    SupportService(SupportRepository cases, ClassAccess classes, CommandReceipts receipts, IdGenerator ids, Clock clock,
            Outbox outbox, AdminCapabilities capabilities, AuditEvents audit) {
        this.cases=cases; this.classes=classes; this.receipts=receipts; this.ids=ids; this.clock=clock; this.outbox=outbox;
        this.capabilities=capabilities; this.audit=audit;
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

    public Case get(Actor actor, UUID id) { return accessible(actor,id,false,false); }

    public Page<Case> list(Actor actor, String queue, String state, UUID assigneeId, String cursor, Integer limit) {
        if (queue!=null && !Set.of("MINE","ASSIGNED_TO_ME","UNASSIGNED","ALL").contains(queue)) throw invalid();
        String selected=queue==null ? "MINE" : queue;
        if (selected.equals("ASSIGNED_TO_ME")) require(actor,"SUPPORT");
        if (selected.equals("ALL") || selected.equals("UNASSIGNED")) require(actor,"MANAGE_SUPPORT");
        if (state!=null && !STATES.contains(state)) throw invalid();
        return cases.list(actor.accountId(),selected,state,assigneeId,cursor,limit);
    }

    public Page<Message> messages(Actor actor, UUID id, String cursor, Integer limit) {
        Case c=accessible(actor,id,false,true);
        return cases.messages(id,c.reporterId().equals(actor.accountId()) || !supportAccess(actor,c,true),cursor,limit);
    }

    @Transactional
    public Receipted<WrittenMessage> append(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, MessageInput input) {
        text(input.text(),2000);
        String audience=input.audience()==null ? "REPORTER_AND_SUPPORT" : input.audience();
        Case c=accessible(actor,id,true,false);
        boolean staff=!c.reporterId().equals(actor.accountId()) && supportAccess(actor,c,false);
        if (!Set.of("REPORTER_AND_SUPPORT","INTERNAL_SUPPORT").contains(audience)) throw invalid();
        if (!"REPORTER_AND_SUPPORT".equals(audience) && !staff) throw forbidden();
        var receipt=receipts.begin(actor.accountId(),"APPEND_SUPPORT_MESSAGE",key.value(),
                Map.of("caseId",id,"revision",expected.version(),"text",input.text(),"audience",audience));
        if (receipt.replay()) {
            Message message=cases.message(receipt.resultId()).orElseThrow(SupportService::missing);
            if (!message.caseId().equals(id) || (!staff && !"REPORTER_AND_SUPPORT".equals(message.audience()))) throw missing();
            return new Receipted<>(new WrittenMessage(message,c.revision()),receipt.id());
        }
        if (c.revision()!=expected.version()) throw WritePrecondition.stale();
        Message message=cases.append(ids.generateId(),c,actor.accountId(),audience,input.text(),clock.instant());
        UUID recipient=c.reporterId().equals(actor.accountId()) ? c.assigneeId() : c.reporterId();
        if (recipient!=null && !recipient.equals(actor.accountId()) && "REPORTER_AND_SUPPORT".equals(audience)) {
            outbox.publish("SUPPORT_CASE",id,"SUPPORT_MESSAGE_APPENDED",
                    Map.of("recipientId",recipient,"revision",c.revision()+1),"support-message:"+message.id());
        }
        receipts.succeed(receipt.id(),"SUPPORT_MESSAGE",message.id());
        return new Receipted<>(new WrittenMessage(message,c.revision()+1),receipt.id());
    }

    public Page<AdminCapabilities.Staff> staff(Actor actor, String cursor, Integer limit) {
        require(actor,"MANAGE_SUPPORT");
        int size=Page.limit(limit);
        Cursor after=Cursor.decode(cursor);
        return Page.of(capabilities.supportStaff(after==null ? null : after.id(),size+1),size,
                s -> new Cursor(Instant.EPOCH,s.accountId()));
    }

    @Transactional
    public Receipted<Case> assign(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, UUID assignee) {
        Case c=cases.find(id,true).orElseThrow(SupportService::missing);
        require(actor,"MANAGE_SUPPORT");
        var receipt=receipts.begin(actor.accountId(),"ASSIGN_SUPPORT_CASE",key.value(),
                Map.of("caseId",id,"revision",expected.version(),"assigneeId",assignee));
        if (receipt.replay()) return new Receipted<>(c,receipt.id());
        if (c.revision()!=expected.version()) throw WritePrecondition.stale();
        if (!capabilities.has(assignee,"SUPPORT")) throw invalid();
        cases.assign(c,assignee,clock.instant());
        cases.event(ids.generateId(),c,actor.accountId(),c.state(),"ASSIGNMENT_CHANGED",assignee,null,clock.instant());
        audit.record(actor.accountId(),receipt.id(),"SUPPORT_CASE_ASSIGNED","SUPPORT_CASE",id,"ASSIGNED");
        notifyCase(c,assignee,"SUPPORT_CASE_ASSIGNED");
        receipts.succeed(receipt.id(),"SUPPORT_CASE",id);
        return new Receipted<>(cases.find(id,false).orElseThrow(SupportService::missing),receipt.id());
    }

    @Transactional
    public Receipted<Case> transition(Actor actor, UUID id, IdempotencyKey key,
            WritePrecondition.Expected expected, TransitionInput input) {
        text(input.reason(),2000);
        if (input.state()==null || !STATES.contains(input.state()) || "NEW".equals(input.state())) throw invalid();
        if (input.result()!=null && input.result().length()>2000) throw invalid();
        Case c=cases.find(id,true).orElseThrow(SupportService::missing);
        require(actor,"SUPPORT");
        if (!actor.accountId().equals(c.assigneeId())) throw forbidden();
        var receipt=receipts.begin(actor.accountId(),"TRANSITION_SUPPORT_CASE",key.value(),
                Map.of("caseId",id,"revision",expected.version(),"input",input));
        if (receipt.replay()) return new Receipted<>(get(actor,id),receipt.id());
        if (c.revision()!=expected.version()) throw WritePrecondition.stale();
        boolean allowed=switch(c.state()) {
            case "NEW", "WAITING_INFO" -> "IN_PROGRESS".equals(input.state());
            case "IN_PROGRESS" -> Set.of("WAITING_INFO","RESOLVED").contains(input.state());
            case "RESOLVED" -> Set.of("CLOSED","IN_PROGRESS").contains(input.state());
            default -> false;
        };
        if (!allowed) throw new ApiException(HttpStatus.CONFLICT,"SUPPORT_STATE_CONFLICT","Không thể chuyển trạng thái vụ việc.");
        boolean resolving="RESOLVED".equals(input.state());
        if (resolving) text(input.result(),2000);
        else if (input.result()!=null) throw invalid();
        String resolution=resolving ? input.result() : c.resolution();
        cases.transition(c,input.state(),resolution,clock.instant());
        cases.event(ids.generateId(),c,actor.accountId(),input.state(),input.reason(),c.assigneeId(),
                resolving ? input.result() : null,clock.instant());
        audit.record(actor.accountId(),receipt.id(),"SUPPORT_CASE_TRANSITIONED","SUPPORT_CASE",id,input.state());
        notifyCase(c,c.reporterId(),"SUPPORT_CASE_TRANSITIONED");
        receipts.succeed(receipt.id(),"SUPPORT_CASE",id);
        return new Receipted<>(get(actor,id),receipt.id());
    }

    private void notifyCase(Case c, UUID recipient, String event) {
        outbox.publish("SUPPORT_CASE",c.id(),event,Map.of("recipientId",recipient,"revision",c.revision()+1),
                event+":"+c.id()+":"+(c.revision()+1));
    }

    private boolean supportAccess(Actor actor, Case c, boolean allowManager) {
        if (actor.role()!=Actor.Role.ADMIN) return false;
        Set<String> held=capabilities.of(actor.accountId());
        return (allowManager && held.contains("MANAGE_SUPPORT")) || (held.contains("SUPPORT") && actor.accountId().equals(c.assigneeId()));
    }

    private void require(Actor actor, String capability) {
        if (actor.role()!=Actor.Role.ADMIN || !capabilities.has(actor.accountId(),capability)) throw forbidden();
    }

    private Case accessible(Actor actor, UUID id, boolean lock, boolean allowManager) {
        Case c=cases.find(id,lock).orElseThrow(SupportService::missing);
        if (!c.reporterId().equals(actor.accountId()) && !supportAccess(actor,c,allowManager)) throw missing();
        return c;
    }

    public boolean mayRead(Actor actor, String type, UUID id) {
        if ("SUPPORT_MESSAGE".equals(type)) {
            Message m=cases.message(id).orElse(null);
            if (m==null) return false;
            Case c=cases.find(m.caseId(),false).orElse(null);
            return c!=null && (c.reporterId().equals(actor.accountId())
                    ? "REPORTER_AND_SUPPORT".equals(m.audience()) : supportAccess(actor,c,false));
        }
        return cases.find(id,false).map(c -> c.reporterId().equals(actor.accountId()) || supportAccess(actor,c,true)).orElse(false);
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
