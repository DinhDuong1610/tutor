package com.tutorbridge.classes.api;

import java.util.UUID;

/** Integration seam for M2's identity adapter. Read the specified approved profile version.
 * No adapter means only the legacy ONLINE profile capability is known.
 */
public interface TutorTeachingModes {
    boolean supports(UUID profileVersionId, String teachingMode);
}
