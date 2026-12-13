package com.tutorbridge.materials.access.api;

import com.tutorbridge.platform.api.Actor;
import java.util.UUID;

/** TX09/TX14: locks class then source and checks current epoch/capability in the caller's transaction.
 * Call in sorted source-id order for multiple sources. A failed check must roll back the caller.
 */
public interface MaterialAccess {
    enum Capability { VIEW_ORIGINAL, DOWNLOAD_ORIGINAL, USE_AI, READ_DERIVATIVE }
    void lockAndCheck(Actor actor, UUID materialVersionId, long expectedEpoch, Capability capability);
}
