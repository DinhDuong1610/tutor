package com.tutorbridge.classes.api;

import java.util.UUID;

/** M3 adapter must enqueue in the caller's transaction. Never invoke a worker here.
 * Input contains identifiers only; M3 owns filtering text before embedding.
 */
public interface NeedEmbeddingTasks {
    void enqueueNeed(UUID needVersionId);
}
