package com.tutorbridge.materials.planning.api;

import java.util.UUID;

/** Executes the constrained, audited UC16 scrub of approved content (K12). */
public interface PlanningErasure {
    String purge(UUID requestId);
}
