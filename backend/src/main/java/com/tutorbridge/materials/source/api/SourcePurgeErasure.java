package com.tutorbridge.materials.source.api;

import java.util.UUID;

/** UC16 physical stores. Invoked only for an already blocked version, outside a DB transaction. */
public interface SourcePurgeErasure {
    String purge(UUID versionId, String store) throws java.io.IOException;
}
