package com.tutorbridge.identity.internal;

import java.util.Optional;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * {@code tutor_profiles} and the verification state of a version (module identity). Only a DRAFT row
 * is ever updated here; a version sent for verification, approved or rejected stays as it was (INV-54).
 */
@Repository
class TutorProfileRepository {

    record Row(UUID id, int version, long revision, String status, String description, int experienceMonths,
            int rateVnd60, ProfileAttributes attributes, String subject) {}

    private static final String COLUMNS =
            "id, version, revision, status, subject, description, experience_months, rate_vnd_60 as rate_vnd60, "
            + "teaching_mode, base_ward_code, teaching_area_kind, radius_km, teaching_division_codes, "
            + "travel_buffer_minutes, gender_self_declared, learning_goals_taught, curricula, teaching_styles, "
            + "online_tools, available_until, max_active_classes, occupation";

    private final JdbcClient jdbc;

    TutorProfileRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    private static Row row(java.sql.ResultSet rs,int n) throws java.sql.SQLException {
        return new Row(rs.getObject("id",UUID.class),rs.getInt("version"),rs.getLong("revision"),rs.getString("status"),
                rs.getString("description"),rs.getInt("experience_months"),rs.getInt("rate_vnd60"),ProfileAttributes.read(rs),rs.getString("subject"));
    }
    boolean isCurrent(UUID id) {
        return jdbc.sql("select current from tutor_profiles where id=?").param(id).query(Boolean.class).single();
    }
    @Transactional(propagation = Propagation.MANDATORY)
    void saveAttributes(UUID id,ProfileAttributes a) {
        jdbc.sql("""
                update tutor_profiles set teaching_mode=?,base_ward_code=?,teaching_area_kind=?,radius_km=?,
                    teaching_division_codes=?,travel_buffer_minutes=?,gender_self_declared=?,learning_goals_taught=?,
                    curricula=?,teaching_styles=?,online_tools=?,available_until=?,max_active_classes=?,occupation=?
                where id=? and status='DRAFT'
                """).params(a.teachingMode(),a.baseWardCode(),a.teachingArea()==null?null:a.teachingArea().kind(),
                        a.teachingArea()==null?null:a.teachingArea().radiusKm(),
                        a.teachingArea()==null?new String[0]:a.teachingArea().divisionCodes().toArray(String[]::new),
                        a.travelBufferMinutes(),a.genderSelfDeclared(),a.learningGoalsTaught().toArray(String[]::new),
                        a.curricula().toArray(String[]::new),a.teachingStyles().toArray(String[]::new),a.onlineTools().toArray(String[]::new),
                        a.availableUntil(),a.maxActiveClasses(),a.occupation(),id).update();
    }
    @Transactional(propagation = Propagation.MANDATORY)
    void insertLogisticsVersion(UUID id,UUID tutorId,Row old,TutorProfiles.Input input) {
        // Lock the previous current version and preserve the original decision as provenance.
        jdbc.sql("update tutor_profiles set current=false where id=?").param(old.id()).update();
        insertDraft(id,tutorId,old.version()+1,old.revision()+1,input.description(),input.experienceMonths(),input.rateVnd60(),input.subject());
        saveAttributes(id,input.attributes());
        jdbc.sql("""
                update tutor_profiles set status='APPROVED',current=true,
                    verification_profile_id=(select coalesce(verification_profile_id,id) from tutor_profiles where id=?)
                where id=?
                """).params(old.id(),id).update();
    }

    /** Verified tutors only: an UNVERIFIED account has no session, a LOCKED one is refused here. */
    @Transactional(propagation = Propagation.MANDATORY)
    boolean lockActiveTutor(UUID accountId) {
        return jdbc.sql("select 1 from accounts where id = ? and role = 'TUTOR' and status = 'ACTIVE' for share")
                .param(accountId).query((rs, n) -> 1).optional().isPresent();
    }

    Optional<Row> findLatest(UUID tutorId) {
        return jdbc.sql("select " + COLUMNS + " from tutor_profiles where tutor_id = ? order by version desc limit 1")
                .param(tutorId).query(TutorProfileRepository::row).optional();
    }

    /** The newest version under a row lock. With no version yet there is nothing to lock: see the unique key. */
    @Transactional(propagation = Propagation.MANDATORY)
    Optional<Row> lockLatest(UUID tutorId) {
        return jdbc.sql("select " + COLUMNS
                        + " from tutor_profiles where tutor_id = ? order by version desc limit 1 for update")
                .param(tutorId).query(TutorProfileRepository::row).optional();
    }

    Optional<Row> find(UUID id, UUID tutorId) {
        return jdbc.sql("select " + COLUMNS + " from tutor_profiles where id = ? and tutor_id = ?")
                .params(id, tutorId).query(TutorProfileRepository::row).optional();
    }

    /**
     * NEEDS_INFO is a PENDING verification with a reason (G3-D07-05). Without such a verification a
     * PENDING version is waiting, the safe reading when no verification row exists at all.
     */
    boolean needsInformation(UUID profileId) {
        return jdbc.sql("""
                select coalesce(bool_and(reason is not null), false) from tutor_verifications
                where profile_id = ? and status = 'PENDING'
                """).param(profileId).query(Boolean.class).single();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    void insertDraft(UUID id, UUID tutorId, int version, long revision, String description, int experienceMonths,
            int rateVnd60, String subject) {
        jdbc.sql("""
                insert into tutor_profiles(id, tutor_id, version, revision, status, description, experience_months,
                                           rate_vnd_60, subject, current)
                values (?, ?, ?, ?, 'DRAFT', ?, ?, ?, ?, false)
                """).params(id, tutorId, version, revision, description, experienceMonths, rateVnd60, subject)
                .update();
    }

    @Transactional(propagation = Propagation.MANDATORY)
    void updateDraft(UUID id, long revision, String description, int experienceMonths, int rateVnd60, String subject) {
        int updated = jdbc.sql("""
                update tutor_profiles
                set revision = ?, description = ?, experience_months = ?, rate_vnd_60 = ?, subject = ?
                where id = ? and status = 'DRAFT'
                """).params(revision, description, experienceMonths, rateVnd60, subject, id).update();
        if (updated != 1) {
            throw new IllegalStateException("Only a locked DRAFT version is edited in place");
        }
    }
}
