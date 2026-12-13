package com.tutorbridge.classes.api;

import java.util.Optional;
import java.util.UUID;

/**
 * The effective goal of a class, for the AI planning context (materials.planning, S2). The caller has
 * already checked access to the class (ClassAccess); this read adds no permission of its own.
 */
public interface ClassGoals {

    /** The text of the EFFECTIVE goal version, or empty when the class has none or does not exist. */
    Optional<String> effectiveGoal(UUID classId);

    /** The EFFECTIVE goal version with its id, so a plan can pin the version it used (TX10). */
    record Goal(UUID versionId, String text) {}

    /** The EFFECTIVE goal version, or empty when the class has none or does not exist. */
    Optional<Goal> effective(UUID classId);
}
