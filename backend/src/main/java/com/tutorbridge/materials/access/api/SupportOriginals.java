package com.tutorbridge.materials.access.api;

import java.io.InputStream;
import java.util.Optional;
import java.util.UUID;

/**
 * The original file of a material version, for {@code readSupportOriginal} (UC14, INV-04). Privacy owns
 * the support grant and checks it first; this port only opens the bytes. Implemented by
 * {@code materials.access} (S1).
 *
 * <p>The caller streams the bytes inline, never as a download, never to AI, and audits every read.
 */
public interface SupportOriginals {

    /** Media types that may be shown inline: PDF and plain text. Others are refused by the caller. */
    record Original(String mediaType, long sizeBytes, InputStream bytes) {}

    /**
     * Opens the original of a version that is not purged. Empty when the version does not exist or its
     * bytes are gone (revoked and purged, UC16).
     */
    Optional<Original> open(UUID materialVersionId);
}
