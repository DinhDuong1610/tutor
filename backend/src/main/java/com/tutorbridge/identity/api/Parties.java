package com.tutorbridge.identity.api;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.UUID;

/** What other modules may ask about accounts and profiles, without reading identity tables. */
public interface Parties {

    /**
     * What parents may see of a tutor before an agreement (the {@code TutorPublic} schema; BR07): no
     * contact, no evidence. {@code verificationScopes} are the VERIFIED decisions of this very version.
     */
    record PublicTutor(UUID tutorId, UUID profileVersionId, String displayName, String description, int rateVnd60,
            int experienceMonths, List<String> verificationScopes, long revision, String teachingMode, List<String> verifiedKinds,
            String occupation,List<String> onlineTools) {}

    /** CR-017 K11. Gender is used only when explicitly set by the parent; never returned publicly. */
    record TutorFilter(String teachingMode, String genderSelfDeclared, boolean criminalRecordRequired, int maxRateVnd60) {
        public TutorFilter {
            teachingMode=teachingMode==null?"ONLINE":teachingMode;
            if (!List.of("ONLINE","IN_PERSON","BOTH").contains(teachingMode) || maxRateVnd60<1
                    || genderSelfDeclared!=null && !List.of("FEMALE","MALE").contains(genderSelfDeclared)) {
                throw new IllegalArgumentException("Invalid matching filter");
            }
        }
    }
    /** Private inter-module projection for classes; never serialize it as TutorPublic. */
    record MatchableTutor(PublicTutor tutor,String baseWardCode,TeachingArea teachingArea,int travelBufferMinutes,
            Integer maxActiveClasses,LocalDate availableUntil,List<String> learningGoalsTaught,List<String> curricula,
            List<String> teachingStyles,double v) {}

    List<MatchableTutor> matchableTutors(TutorFilter filter,UUID afterTutorId,int limit);

    /** K14: no rate ceiling. Pages ordered by tutorId, next cursor is the last tutorId. Max 200. */
    record EmbeddingProfile(UUID tutorId,UUID profileVersionId,String description,List<String> learningGoalsTaught,
            List<String> curricula,List<String> teachingStyles,String displayName) {}
    List<EmbeddingProfile> embeddingProfiles(UUID afterTutorId,int limit);
    Optional<EmbeddingProfile> embeddingProfile(UUID profileVersionId);
    boolean supportsTeachingMode(UUID profileVersionId, String mode);
    Map<UUID,Integer> travelBufferMinutes(Collection<UUID> profileVersionIds);

    /** K15: names of the owning parent and all their children; internal PII filtering only. */
    List<String> familyDisplayNames(UUID studentId);

    /**
     * The first hard filters of BR01 for matching (TB-17): an ACTIVE tutor account with a display name and
     * a current APPROVED profile in R0's subject (INV-30), whose rate is at most {@code maxRateVnd60}. Missing
     * data is not a pass (INV-35). One bounded page ordered by tutor id, after {@code afterTutorId} when given
     * (INV-81); the caller asks again with the last id until a page comes back short.
     */
    List<PublicTutor> matchableTutors(int maxRateVnd60, UUID afterTutorId, int limit);

    /**
     * These profile versions as parents saw them in a stored matching run (getMatchingRun, #17 Q7): the
     * version's own text, rate and VERIFIED scopes, whatever its status is now, with the tutor's display
     * name. At most 5 ids (a run's candidates); an unknown id is left out.
     */
    List<PublicTutor> publicTutorsByProfile(Collection<UUID> profileIds);

    /**
     * This tutor as parents may find them now (sendOffer, TB-18 Q2): the same filters as
     * {@link #matchableTutors} without the rate bound, with the current APPROVED profile version. Empty when
     * the tutor is no longer matchable.
     */
    Optional<PublicTutor> currentPublicTutor(UUID tutorId);

    /** Most children one parent has (CR-015, Đính on #232): createStudent refuses the 11th (TB-18 Q6). */
    int MAX_OWN_STUDENTS = 10;

    /**
     * The students of this parent account while it is an ACTIVE parent, otherwise none. At most
     * {@link #MAX_OWN_STUDENTS} (INV-81), which createStudent enforces (CR-015); should a parent still have
     * more, this fails with an IllegalStateException rather than show part of their offers.
     */
    List<UUID> ownStudentIds(UUID parentId);

    /**
     * The parent account of this student, whatever its status, for the inbox (TB-21): a notification is
     * only metadata, and reading its target checks access again. Empty for an unknown student.
     */
    Optional<UUID> parentOf(UUID studentId);

    /**
     * The display names of these students, for the parties of their classes (OP-25, #97): the classes module
     * checks who may read the class before it asks. An unknown id has no entry.
     */
    Map<UUID, String> studentDisplayNames(Collection<UUID> studentIds);

    boolean isActiveTutor(UUID accountId);

    /**
     * Whether this student profile belongs to this parent account, and that account is still an
     * ACTIVE parent ("Verified owning PARENT" in the contract). Another family's student, an unknown
     * id and a parent locked or deleted meanwhile all answer false, so callers give one reply for all
     * of them (INV-06). Used by the classes module for the student's calendar (TB-15, INV-82).
     */
    boolean isOwnStudent(UUID parentId, UUID studentId);

    /**
     * {@link #isOwnStudent} under FOR SHARE on the student and the parent account, so a lock or a deletion
     * of that account waits for the caller's transaction, and one committed while the caller waited for an
     * earlier lock is seen here (TB-18, Codex on #235). Takes the student, then the account, as
     * {@link #lockAgreementParties} does.
     */
    boolean lockOwnStudent(UUID parentId, UUID studentId);

    /** {@link #isActiveTutor} under FOR SHARE on the account, for the same reason as {@link #lockOwnStudent}. */
    boolean lockActiveTutor(UUID tutorId);

    /**
     * Locks both accounts and the profile against change until the transaction ends, then rechecks
     * them. Returns the parent account, or empty when the agreement can no longer be made.
     */
    Optional<UUID> lockAgreementParties(UUID tutorId, UUID profileId, int rateVnd60, UUID studentId);
}
