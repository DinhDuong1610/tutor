package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.api.MatchingEvents;
import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.platform.api.Actor;
import com.tutorbridge.platform.api.ApiException;
import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class MatchingEventService implements MatchingEvents {
    private final JdbcClient jdbc;
    private final MatchingRepository runs;
    private final Parties parties;
    private final Clock clock;
    MatchingEventService(JdbcClient jdbc, MatchingRepository runs, Parties parties, Clock clock) {
        this.jdbc=jdbc; this.runs=runs; this.parties=parties; this.clock=clock;
    }
    @Override
    public List<Distribution> distribution(Instant from, Instant to, UUID after, int limit) {
        if (from==null || to==null || !to.isAfter(from) || limit<1 || limit>200) {
            throw new IllegalArgumentException("Invalid distribution page");
        }
        return jdbc.sql("""
                select tutor_id,count(*) filter(where event_type='DISPLAYED'),
                  count(*) filter(where event_type='PROFILE_VIEWED'),count(*) filter(where event_type='OFFER_SENT')
                from matching_events where created_at>=? and created_at<? and (?::uuid is null or tutor_id>?)
                group by tutor_id order by tutor_id limit ?
                """).params(from.atOffset(ZoneOffset.UTC),to.atOffset(ZoneOffset.UTC),after,after,limit)
                .query((r,n)->new Distribution(r.getObject(1,UUID.class),r.getLong(2),r.getLong(3),r.getLong(4))).list();
    }
    @Override
    @Transactional
    public void profileViewed(Actor actor, UUID runId, UUID tutor, UUID event) {
        if (actor.role()!=Actor.Role.PARENT) throw new ApiException(HttpStatus.FORBIDDEN,"ACCESS_UNAVAILABLE",
                "Tài khoản không thể thực hiện thao tác này.");
        var run=runs.findRun(runId).orElse(null);
        if (run==null || !parties.isOwnStudent(actor.accountId(),run.studentId())
                || runs.candidates(runId).stream().noneMatch(c->c.tutorId().equals(tutor))) {
            throw new ApiException(HttpStatus.NOT_FOUND,"MATCHING_RUN_NOT_FOUND","Không tìm thấy kết quả gợi ý.");
        }
        jdbc.sql("""
                insert into matching_events(run_id,tutor_id,event_type,object_id,created_at)
                values (?,?,'PROFILE_VIEWED',?,?) on conflict do nothing
                """).params(runId,tutor,event,clock.instant().atOffset(ZoneOffset.UTC)).update();
    }
}
