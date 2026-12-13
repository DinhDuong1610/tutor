package com.tutorbridge.learning.api;
import java.util.UUID;
public interface LearningErasure {
    /** Scrubs personal log text after a class was ended by account erasure. */
    void purgeClass(UUID classId);
}
