package com.tutorbridge.classes.internal;

import com.tutorbridge.platform.api.LocalSeed;
import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component @Profile("local") @Order(20)
@ConditionalOnBooleanProperty("tutorbridge.demo-seed.enabled")
public class ClassesDemoSeed implements LocalSeed {
    private static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");
    private final JdbcClient jdbc;
    private final Clock clock;
    private final CalendarService calendars;
    private final EmbeddingService embeddings;
    private final AdminDivisions divisions;
    public ClassesDemoSeed(JdbcClient jdbc, Clock clock, CalendarService calendars, EmbeddingService embeddings, AdminDivisions divisions) {
        this.jdbc=jdbc; this.clock=clock; this.calendars=calendars; this.embeddings=embeddings; this.divisions=divisions;
    }
    private static UUID id(String key) { return UUID.nameUUIDFromBytes(("tutorbridge-demo-v1:"+key).getBytes(StandardCharsets.UTF_8)); }
    @Override public void seed() {
        OffsetDateTime now=clock.instant().atOffset(ZoneOffset.UTC).withNano(0);
        for (String key:List.of("A1","A2","B1","B2","GS-1","GS-2","GS-3","GS-4","GS-5","GS-6","GS-7")) {
            String kind=key.startsWith("GS") ? "TUTOR" : "STUDENT";
            int created=jdbc.sql("insert into calendars(id,owner_kind,owner_id,version,effective) values (?,?,?,1,true) on conflict do nothing")
                    .params(id(key+"-calendar"),kind,id(key)).update();
            if (kind.equals("TUTOR")) {
                if (created>0) {
                    // Finite daily evening slots (18:00-21:00 Vietnam) for every demo tutor, so matching never
                    // proposes night-time sessions; includes the demo's weekend sessions.
                    for (int day=-28;day<56;day++) {
                        OffsetDateTime start=evening(now).plusDays(day);
                        jdbc.sql("insert into availability_windows(id,calendar_id,during,kind) values (?,?,tstzrange(?,?,'[)'),'AVAILABLE')")
                                .params(id(key+"-window-"+day),id(key+"-calendar"),start,start.plusHours(3)).update();
                    }
                    calendars.confirmTutorAvailability(new com.tutorbridge.platform.api.Actor(id(key),
                            com.tutorbridge.platform.api.Actor.Role.TUTOR,id("M9-calendar-session:"+key)),
                            new com.tutorbridge.platform.api.IdempotencyKey("demo-m9-confirm:"+key));
                }
                continue;
            }
            jdbc.sql("insert into availability_windows(id,calendar_id,during,kind) values (?,?,tstzrange(?,?,'[)'),'AVAILABLE') on conflict do nothing")
                    .params(id(key+"-window"),id(key+"-calendar"),now.minusDays(30),now.plusDays(60)).update();
        }
        // Two future slots at every hour of the seed day; session 6 stays on the previous day.
        classroom("L1","A1","GS-1",evening(now).plusDays(3));
        classroom("L2","B1","GS-2",evening(now));
        // Past bookings remain active: the ended series uses a separate set of days from L1.
        classroom("L-END","A2","GS-1",evening(now).plusDays(1));
        // Adjacent slots preserve both the tutor's and B1's existing L2 bookings.
        classroom("L3","B1","GS-1",evening(now).plusMinutes(90));
        pendingOffer(now);
        matchingNeed("M9-in-person","B1","IN_PERSON",now);
        matchingNeed("M9-both","B2","BOTH",now);
        // Production scanner resolves canonical hashes and queues work; only the real worker writes vectors.
        embeddings.scan();
    }
    private void matchingNeed(String key,String student,String mode,OffsetDateTime now) {
        if (jdbc.sql("select count(*) from learning_needs where id=? or (student_id=? and status<>'CLOSED')")
                .params(id(key),id(student)).query(Integer.class).single()>0) return;
        String ward="00001";
        if (!divisions.isWard(ward)) throw new IllegalStateException("Demo seed requires active catalog ward 00001");
        divisions.bindActiveCatalog();
        jdbc.sql("insert into learning_needs(id,student_id,status) values (?,?,'CONFIRMED')").params(id(key),id(student)).update();
        jdbc.sql("""
                insert into need_versions(id,need_id,version,goal,budget_vnd_session,duration_minutes,frequency,start_date,
                    confirmed_at,student_calendar_id,teaching_mode,ward_code,learning_goals,curriculum,teaching_styles,criminal_record_required)
                values (?,?,1,'Củng cố nhân đa thức và hằng đẳng thức bằng bài tập từng bước',200000,90,1,?,?,?,?,?,
                    '{FOUNDATION,CONSOLIDATE}','KET_NOI_TRI_THUC','{PATIENT_EXPLAINING}',false)
                """).params(id(key+"-version"),id(key),evening(now).plusDays(7).toLocalDate(),now,id(student+"-calendar"),mode,ward).update();
        jdbc.sql("update learning_needs set current_version_id=? where id=?").params(id(key+"-version"),id(key)).update();
        embeddings.enqueueNeed(id(key+"-version"));
    }
    private static OffsetDateTime evening(OffsetDateTime time) {
        return time.atZoneSameInstant(VIETNAM).toLocalDate().atTime(18,0).atZone(VIETNAM).toOffsetDateTime();
    }
    private void pendingOffer(OffsetDateTime now) {
        // Never reopen a need, renew an offer or overwrite a user's later demo actions.
        if (jdbc.sql("select count(*) from learning_needs where id=? or (student_id=? and status<>'CLOSED')")
                .params(id("UI-open-need"),id("A2")).query(Integer.class).single()>0) return;
        OffsetDateTime first=evening(now).plusDays(2);
        var startDate=first.atZoneSameInstant(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate();
        jdbc.sql("insert into learning_needs(id,student_id,status) values (?,?,'CONFIRMED')")
                .params(id("UI-open-need"),id("A2")).update();
        jdbc.sql("""
                insert into need_versions(id,need_id,version,goal,budget_vnd_session,duration_minutes,frequency,start_date,confirmed_at,student_calendar_id)
                values (?,?,1,'Ôn đại số lớp 8: nhân đa thức, hằng đẳng thức và phân tích nhân tử',200000,90,2,?,?,?)
                """).params(id("UI-open-need-version"),id("UI-open-need"),startDate,now,id("A2-calendar")).update();
        jdbc.sql("update learning_needs set current_version_id=? where id=?")
                .params(id("UI-open-need-version"),id("UI-open-need")).update();
        jdbc.sql("""
                insert into matching_runs(id,need_version_id,mode,algorithm_version,config_version,status,created_at,expires_at)
                values (?,?,'B','DEMO-v1','DEMO-v1','COMPLETED',?,?)
                """).params(id("UI-open-run"),id("UI-open-need-version"),now,now.plusHours(48)).update();
        // Explicit synthetic B fixture, as with the accepted DEMO-v1 runs above; no AI score or evaluation event.
        var e=MatchingSchedule.e(24);
        var a=MatchingSchedule.a(0,0);
        jdbc.sql("""
                insert into matching_candidates(run_id,tutor_id,profile_id,tutor_calendar_id,rank,s,e,a,score,quoted_price,hard_filters_passed)
                values (?,?,?,?,1,null,?,?,?,150000,true)
                """).params(id("UI-open-run"),id("GS-1"),id("GS-1-profile"),id("GS-1-calendar"),e,a,MatchingSchedule.b(e,a)).update();
        jdbc.sql("""
                insert into class_offers(id,need_id,need_version_id,tutor_id,profile_id,tutor_calendar_id,student_calendar_id,run_id,state,
                    goal_snapshot,duration_minutes,frequency,cycle_start_date,rate_vnd_60,price_vnd_session,sent_at,expires_at)
                values (?,?,?,?,?,?,?,?,'PENDING','Ôn đại số lớp 8: nhân đa thức, hằng đẳng thức và phân tích nhân tử',90,2,?,100000,150000,?,?)
                """).params(id("UI-pending-offer"),id("UI-open-need"),id("UI-open-need-version"),id("GS-1"),id("GS-1-profile"),
                        id("GS-1-calendar"),id("A2-calendar"),id("UI-open-run"),startDate,now,
                        first.isBefore(now.plusHours(48)) ? first : now.plusHours(48)).update();
        for (int i=1;i<=8;i++) {
            OffsetDateTime start=first.plusDays(((i-1)/2)*7+((i-1)%2)*3);
            jdbc.sql("insert into matching_candidate_sessions(run_id,tutor_id,ordinal,during) values (?,?,?,tstzrange(?,?,'[)'))")
                    .params(id("UI-open-run"),id("GS-1"),i,start,start.plusMinutes(90)).update();
            jdbc.sql("insert into offer_sessions(offer_id,ordinal,during) values (?,?,tstzrange(?,?,'[)'))")
                    .params(id("UI-pending-offer"),i,start,start.plusMinutes(90)).update();
        }
    }
    private void classroom(String key,String student,String tutor,OffsetDateTime now) {
        if (jdbc.sql("select count(*) from classes where id=?").param(id(key)).query(Integer.class).single()>0) return;
        OffsetDateTime first=now.minusDays(21).withSecond(0);
        // Each seven-day block has exactly two slots; use original accepted terms, not API clock shortcuts.
        jdbc.sql("insert into learning_needs(id,student_id,status) values (?,?,'CLOSED') on conflict do nothing")
                .params(id(key+"-need"),id(student)).update();
        jdbc.sql("""
                insert into need_versions(id,need_id,version,goal,budget_vnd_session,duration_minutes,frequency,start_date,confirmed_at,student_calendar_id)
                values (?,?,1,'Củng cố phép nhân đa thức và vận dụng các hằng đẳng thức',200000,90,2,?,?,?) on conflict do nothing
                """).params(id(key+"-need-version"),id(key+"-need"),first.atZoneSameInstant(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate(),first.minusDays(1),id(student+"-calendar")).update();
        jdbc.sql("update learning_needs set current_version_id=? where id=? and current_version_id is null")
                .params(id(key+"-need-version"),id(key+"-need")).update();
        jdbc.sql("insert into matching_runs(id,need_version_id,mode,algorithm_version,config_version,status,expires_at) values (?,?,'B','DEMO-v1','DEMO-v1','COMPLETED',?) on conflict do nothing")
                .params(id(key+"-run"),id(key+"-need-version"),first).update();
        jdbc.sql("""
                insert into class_offers(id,need_id,need_version_id,tutor_id,profile_id,tutor_calendar_id,student_calendar_id,run_id,state,
                    goal_snapshot,duration_minutes,frequency,cycle_start_date,rate_vnd_60,price_vnd_session,sent_at,expires_at,concluded_at)
                values (?,?,?,?,?,?,?,?,'ACCEPTED','Củng cố phép nhân đa thức và vận dụng các hằng đẳng thức',90,2,?,100000,150000,?,?,?) on conflict do nothing
                """).params(id(key+"-offer"),id(key+"-need"),id(key+"-need-version"),id(tutor),id(tutor+"-profile"),
                        id(tutor+"-calendar"),id(student+"-calendar"),id(key+"-run"),first.atZoneSameInstant(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).toLocalDate(),first.minusHours(24),first,first.minusHours(1)).update();
        for (int i=1;i<=8;i++) {
            OffsetDateTime start=first.plusDays(((i-1)/2)*7+((i-1)%2)*3);
            jdbc.sql("insert into offer_sessions(offer_id,ordinal,during) values (?,?,tstzrange(?,?,'[)')) on conflict do nothing")
                    .params(id(key+"-offer"),i,start,start.plusMinutes(90)).update();
        }
        boolean ended=key.equals("L-END");
        jdbc.sql("""
                insert into classes(id,originating_need_id,accepted_offer_id,student_id,tutor_id,status,duration_minutes,price_vnd_session,ended_at)
                values (?,?,?,?,?,?,90,150000,?) on conflict do nothing
                """).params(id(key),id(key+"-need"),id(key+"-offer"),id(student),id(tutor),ended ? "ENDED" : "ACTIVE",ended ? clock.instant().atOffset(ZoneOffset.UTC) : null).update();
        jdbc.sql("""
                insert into class_goal_versions(id,class_id,version,goal,status,proposed_by,parent_approved_at,tutor_approved_at)
                values (?,?,1,?,'EFFECTIVE',?,?,?) on conflict do nothing
                """).params(id(key+"-goal"),id(key),"Toán 8 – Đại số ("+switch(student) {
                    case "A1" -> "Minh Anh"; case "A2" -> "Gia Bảo"; default -> "Khánh Chi";
                }+"): củng cố nhân đa thức và hằng đẳng thức",id(tutor),first.minusHours(1),first.minusHours(1)).update();
        for (int i=1;i<=8;i++) {
            OffsetDateTime start=first.plusDays(((i-1)/2)*7+((i-1)%2)*3);
            boolean cancelled=ended && start.toInstant().isAfter(clock.instant());
            jdbc.sql("insert into lesson_sessions(id,class_id,ordinal,during,state,result_state) values (?,?,?,tstzrange(?,?,'[)'),?,?) on conflict do nothing")
                    .params(id(key+"-session-"+i),id(key),i,start,start.plusMinutes(90),cancelled ? "CANCELLED" : "SCHEDULED",
                            cancelled ? "CANCELLED" : "UPCOMING").update();
        }
        if (ended) jdbc.sql("""
                insert into class_end_records(class_id,actor_id,reason,ended_at,ended_revision,command_id,cancelled_future_sessions)
                values (?,?,'Đã hoàn thành đợt ôn tập, gia đình tạm nghỉ để tự luyện thêm',?,1,?,
                    (select count(*) from lesson_sessions where class_id=? and state='CANCELLED')) on conflict do nothing
                """).params(id(key),id(tutor),clock.instant().atOffset(ZoneOffset.UTC),id(key+"-end-command"),id(key)).update();
    }
}
