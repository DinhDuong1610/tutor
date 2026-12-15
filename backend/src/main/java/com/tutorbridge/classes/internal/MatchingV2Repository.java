package com.tutorbridge.classes.internal;

import com.tutorbridge.classes.internal.MatchingRunService.ReasonItem;
import com.tutorbridge.classes.internal.MatchingRunService.Scores;
import com.tutorbridge.identity.api.Parties.MatchableTutor;
import java.math.BigDecimal;
import java.sql.Array;
import java.sql.SQLException;
import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;
import java.util.stream.Collectors;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.databind.ObjectMapper;

/** Only classes-owned tables. Identity projections are supplied by Parties. */
@Repository
class MatchingV2Repository {
    record Criteria(String mode, String ward, List<String> goals, String curriculum, List<String> styles,
            String gender, boolean criminal, String goal) {}
    record Place(String province, Double latitude, Double longitude) {}
    record Meta(String algorithmVersion, int excludedMissingVector) {}
    record Snapshot(Scores scores, Double distanceKm, boolean pinnedPrevious, String history,
            BigDecimal responseTimeHours, List<ReasonItem> reasonItems) {}

    private final JdbcClient jdbc;
    private final ObjectMapper json;
    MatchingV2Repository(JdbcClient jdbc, ObjectMapper json) { this.jdbc=jdbc; this.json=json; }

    Criteria criteria(UUID version) {
        return jdbc.sql("select * from need_versions where id=?").param(version).query((r,n) -> new Criteria(
                r.getString("teaching_mode"),r.getString("ward_code"),strings(r.getArray("learning_goals")),
                r.getString("curriculum"),strings(r.getArray("teaching_styles")),r.getString("tutor_gender_required"),
                r.getBoolean("criminal_record_required"),r.getString("goal"))).single();
    }

    Optional<Place> place(String code) {
        if (code == null) return Optional.empty();
        return jdbc.sql("select province_code,latitude,longitude from admin_divisions where code=? and level='WARD'")
                .param(code).query((r,n) -> new Place(r.getString(1),r.getObject(2,Double.class),r.getObject(3,Double.class))).optional();
    }

    /** Null confirmation is deliberately not treated as recent (Manager D8). */
    boolean eligible(UUID need, UUID tutor, UUID calendar, Instant now, Integer maxClasses, LocalDate until,
            LocalDate cycleEnd) {
        if (until != null && until.isBefore(cycleEnd)) return false;
        return jdbc.sql("""
                select exists(select 1 from calendars where id=:calendar
                    and confirmed_at between :since and :now)
                  and not exists(select 1 from need_hidden_tutors where need_id=:need and tutor_id=:tutor)
                  and not exists(select 1 from class_offers where need_id=:need and tutor_id=:tutor and state='REJECTED')
                  and (:maxClasses is null or (select count(*) from classes where tutor_id=:tutor
                    and status in ('WAITING','ACTIVE')) < :maxClasses)
                """).param("calendar",calendar).param("now",at(now)).param("since",at(now.minusSeconds(30L*86400)))
                .param("need",need).param("tutor",tutor).param("maxClasses",maxClasses,java.sql.Types.INTEGER)
                .query(Boolean.class).single();
    }

    String history(UUID tutor, UUID student, List<UUID> siblings) {
        if (jdbc.sql("select exists(select 1 from classes where tutor_id=? and student_id=? and status='ENDED')")
                .params(tutor,student).query(Boolean.class).single()) return "THIS_STUDENT";
        if (!siblings.isEmpty() && jdbc.sql("select exists(select 1 from classes where tutor_id=? and student_id=any(?) and student_id<>?)")
                .params(tutor,siblings.toArray(UUID[]::new),student).query(Boolean.class).single()) return "SIBLING";
        return "NONE";
    }

    BigDecimal responseHours(UUID tutor) {
        return jdbc.sql("""
                select case when count(*)>=5 then round(avg(extract(epoch from (concluded_at-sent_at)))/3600,1) end
                from class_offers where tutor_id=? and state in ('ACCEPTED','REJECTED') and concluded_at>=sent_at
                """).param(tutor).query(BigDecimal.class).optional().orElse(null);
    }

    String activeConfig() {
        return jdbc.sql("select version from embedding_configs where active for share")
                .query(String.class).optional().orElse(null);
    }

    boolean needVector(UUID needVersion, String config, String sha) {
        return jdbc.sql("""
                select exists(select 1 from need_version_embeddings where need_version_id=? and config_version=?
                    and content_sha256=? and vector_norm(embedding)>0)
                """).params(needVersion,config,sha).query(Boolean.class).single();
    }

    Optional<Double> cosine(UUID needVersion, UUID profile, String config, String sha) {
        return jdbc.sql("""
                select 1-(t.embedding <=> n.embedding) from tutor_profile_embeddings t, need_version_embeddings n
                where n.need_version_id=? and t.profile_id=? and t.config_version=? and n.config_version=t.config_version
                    and t.content_sha256=? and vector_norm(t.embedding)>0
                """).params(needVersion,profile,config,sha).query(Double.class).optional();
    }

    void metadata(UUID run, String config, int excluded) {
        jdbc.sql("update matching_runs set config_version=?,excluded_missing_vector=? where id=?")
                .params(config==null?"none":config,excluded,run).update();
    }
    Meta metadata(UUID run) {
        return jdbc.sql("select algorithm_version,excluded_missing_vector from matching_runs where id=?")
                .param(run).query((r,n)->new Meta(r.getString(1),r.getInt(2))).single();
    }

    void snapshot(UUID run, UUID tutor, Snapshot value) {
        var s=value.scores();
        jdbc.sql("""
                update matching_candidates set s=?,m=?,v=?,d=?,distance_km=?,pinned_previous=?,history=?,
                    response_time_hours=?,reason_items=?::jsonb where run_id=? and tutor_id=?
                """).params(s.s(),s.m(),s.v(),s.d(),value.distanceKm(),value.pinnedPrevious(),value.history(),
                        value.responseTimeHours(),json.writeValueAsString(value.reasonItems()),run,tutor).update();
        jdbc.sql("""
                insert into matching_events(run_id,tutor_id,event_type,object_id,created_at)
                select run_id,tutor_id,'DISPLAYED',run_id,created_at from matching_candidates
                join matching_runs on id=run_id where run_id=? and tutor_id=? on conflict do nothing
                """).params(run,tutor).update();
    }

    Map<UUID,Snapshot> snapshots(UUID run) {
        record Entry(UUID tutor, Snapshot value) {}
        return jdbc.sql("select * from matching_candidates where run_id=? and m is not null").param(run)
                .query((r,n)->new Entry(r.getObject("tutor_id",UUID.class),new Snapshot(
                        new Scores(r.getBigDecimal("s"),r.getBigDecimal("e"),r.getBigDecimal("a"),r.getBigDecimal("m"),
                                r.getBigDecimal("v"),r.getBigDecimal("d"),r.getBigDecimal("score")),
                        r.getBigDecimal("distance_km")==null?null:r.getBigDecimal("distance_km").doubleValue(),r.getBoolean("pinned_previous"),r.getString("history"),
                        r.getBigDecimal("response_time_hours"),Arrays.asList(json.readValue(r.getString("reason_items"),ReasonItem[].class)))))
                .list().stream().collect(Collectors.toMap(Entry::tutor,Entry::value));
    }

    boolean wasSuggested(UUID need, UUID tutor) {
        return jdbc.sql("""
                select exists(select 1 from matching_candidates c join matching_runs r on r.id=c.run_id
                join need_versions v on v.id=r.need_version_id where v.need_id=? and c.tutor_id=?)
                """)
                .params(need,tutor).query(Boolean.class).single();
    }

    void hide(UUID need, UUID tutor, Instant now) {
        jdbc.sql("insert into need_hidden_tutors(need_id,tutor_id,hidden_at) values (?,?,?) on conflict do nothing")
                .params(need,tutor,at(now)).update();
    }

    private static List<String> strings(Array a) throws SQLException { return Arrays.asList((String[]) a.getArray()); }
    private static OffsetDateTime at(Instant i) { return i.atOffset(ZoneOffset.UTC); }
}
