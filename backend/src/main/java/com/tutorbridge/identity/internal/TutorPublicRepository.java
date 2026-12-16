package com.tutorbridge.identity.internal;

import com.tutorbridge.identity.api.Parties;
import com.tutorbridge.identity.api.Parties.PublicTutor;
import java.time.Clock;
import java.time.LocalDate;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * The current approved version of tutors that parents may see (BR01, BR07, INV-30). Both getTutorPublic
 * and matching read through here, so the two never disagree on who is shown.
 */
@Repository
class TutorPublicRepository {

    /** R0's only segment (INV-30); the subject column holds the code since V6. */
    static final String SUBJECT = "MATH8_ALGEBRA";

    // A tutor is shown only with an ACTIVE account, a display name and a current APPROVED profile; missing
    // data is not a pass (INV-35). Scopes are this version's VERIFIED decisions, at most 20 (TutorPublic).
    private static final String COLUMNS = """
            p.id as profile_id, a.display_name, p.*,
            array(select distinct v.scope from tutor_verifications v
                  where v.profile_id = coalesce(p.verification_profile_id,p.id) and v.status='VERIFIED'
                  order by 1 limit 20) as scopes,
            array(select distinct k from tutor_verifications v cross join lateral unnest(v.verified_kinds) k
                  where v.profile_id=coalesce(p.verification_profile_id,p.id) and v.status='VERIFIED'
                  and (k<>'CRIMINAL_RECORD' or
                      (v.criminal_record_issued_on<=:today and v.criminal_record_issued_on+interval '12 months'>:today))
                  order by 1) as verified_kinds
            """;
    private static final String SELECT = "select " + COLUMNS + """
            from accounts a join tutor_profiles p on p.tutor_id=a.id
            where a.role='TUTOR' and a.status='ACTIVE' and a.display_name is not null
            and p.current and p.status='APPROVED' and p.subject=:subject
            """;
    private final JdbcClient jdbc;
    private final Clock clock;
    TutorPublicRepository(JdbcClient jdbc,Clock clock) { this.jdbc=jdbc; this.clock=clock; }
    private JdbcClient.StatementSpec query(String sql) {
        return jdbc.sql(sql).param("today",LocalDate.now(clock)).param("subject",SUBJECT);
    }
    private static void bounded(int limit) {
        if (limit<1 || limit>200) throw new IllegalArgumentException("limit must be 1..200");
    }

    Optional<PublicTutor> findCurrent(UUID tutorId) {
        return query(SELECT + " and a.id = :id").param("id",tutorId).query(TutorPublicRepository::row).optional();
    }

    List<PublicTutor> listMatchable(int maxRateVnd60, UUID afterTutorId, int limit) {
        bounded(limit);
        return query(SELECT + " and p.rate_vnd_60<=:rate and (:after::uuid is null or a.id>:after) order by a.id limit :limit")
                .param("rate",maxRateVnd60).param("after",afterTutorId).param("limit",limit)
                .query(TutorPublicRepository::row).list();
    }

    List<Parties.MatchableTutor> listMatchable(Parties.TutorFilter filter,UUID after,int limit) {
        bounded(limit);
        // CR-017 table: BOTH accepts all modes; classes must still check the area for IN_PERSON tutors.
        String modes="IN_PERSON".equals(filter.teachingMode())?"('IN_PERSON','BOTH')":
                "BOTH".equals(filter.teachingMode())?"('ONLINE','IN_PERSON','BOTH')":"('ONLINE','BOTH')";
        return query("select * from ("+SELECT+" and p.teaching_mode in "+modes+"""
                 and p.rate_vnd_60<=:rate and (:gender::text is null or p.gender_self_declared=:gender)
                 ) candidates where (not :criminal or 'CRIMINAL_RECORD'=any(verified_kinds))
                 and (:after::uuid is null or tutor_id>:after) order by tutor_id limit :limit
                """).param("rate",filter.maxRateVnd60()).param("gender",filter.genderSelfDeclared())
                .param("criminal",filter.criminalRecordRequired()).param("after",after).param("limit",limit)
                .query((rs,n) -> {
                    var a=ProfileAttributes.read(rs); var tutor=row(rs,n);
                    double v=(tutor.verifiedKinds().contains("DEGREE")?0.5:0)+(tutor.verifiedKinds().contains("EXPERIENCE")?0.5:0);
                    return new Parties.MatchableTutor(tutor,a.baseWardCode(),a.teachingArea(),a.travelBufferMinutes(),
                            a.maxActiveClasses(),a.availableUntil(),a.learningGoalsTaught(),a.curricula(),a.teachingStyles(),v);
                }).list();
    }
    List<Parties.EmbeddingProfile> embeddingProfiles(UUID after,int limit) {
        bounded(limit);
        return query(SELECT+" and (:after::uuid is null or a.id>:after) order by a.id limit :limit")
                .param("after",after).param("limit",limit).query((rs,n) -> new Parties.EmbeddingProfile(
                        rs.getObject("tutor_id",UUID.class),rs.getObject("profile_id",UUID.class),rs.getString("description"),
                        ProfileAttributes.strings(rs,"learning_goals_taught"),ProfileAttributes.strings(rs,"curricula"),
                        ProfileAttributes.strings(rs,"teaching_styles"),rs.getString("display_name"))).list();
    }

    Optional<Parties.EmbeddingProfile> embeddingProfile(UUID id) {
        return query(SELECT+" and p.id=:id").param("id",id).query((rs,n) -> new Parties.EmbeddingProfile(
                rs.getObject("tutor_id",UUID.class),rs.getObject("profile_id",UUID.class),rs.getString("description"),
                ProfileAttributes.strings(rs,"learning_goals_taught"),ProfileAttributes.strings(rs,"curricula"),
                ProfileAttributes.strings(rs,"teaching_styles"),rs.getString("display_name"))).optional();
    }

    boolean supportsTeachingMode(UUID id, String mode) {
        if (!"ONLINE".equals(mode) && !"IN_PERSON".equals(mode) && !"BOTH".equals(mode)) return false;
        return query(SELECT+" and p.id=:id and (p.teaching_mode=:mode or p.teaching_mode='BOTH')")
                .param("id",id).param("mode",mode).query(TutorPublicRepository::row).optional().isPresent();
    }

    /** The run's own versions (#17 Q7): no status or current filter, the version is what parents were shown. */
    List<PublicTutor> listByProfile(Collection<UUID> profileIds) {
        if (profileIds.isEmpty()) {
            return List.of();
        }
        if (profileIds.size() > 5) {
            throw new IllegalArgumentException("a run has at most 5 candidates");
        }
        return query("select "+COLUMNS+" from tutor_profiles p join accounts a on a.id=p.tutor_id where p.id=any(:ids)")
                .param("ids",profileIds.toArray(UUID[]::new)).query(TutorPublicRepository::row).list();
    }

    private static PublicTutor row(ResultSet rs, int n) throws SQLException {
        String[] scopes = (String[]) rs.getArray("scopes").getArray();
        return new PublicTutor(rs.getObject("tutor_id", UUID.class), rs.getObject("profile_id", UUID.class),
                rs.getString("display_name"), rs.getString("description"), rs.getInt("rate_vnd_60"),
                rs.getInt("experience_months"), List.copyOf(Arrays.asList(scopes)), rs.getLong("revision"),rs.getString("teaching_mode"),
                ProfileAttributes.strings(rs,"verified_kinds"),rs.getString("occupation"),ProfileAttributes.strings(rs,"online_tools"));
    }
}
