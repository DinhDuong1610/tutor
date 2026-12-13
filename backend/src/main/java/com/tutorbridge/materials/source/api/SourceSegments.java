package com.tutorbridge.materials.source.api;

import java.util.List;
import java.util.UUID;

/** Source retrieval for TX11. Callers must check access through materials.access/planning. */
public interface SourceSegments {
    record Segment(UUID id, String locator, String text) {}

    /**
     * Returns usable segments in ordinal order, only for a READY version at the expected epoch.
     * Text is capped at 20,000 Unicode code points per segment. Missing/ineligible versions return
     * an empty list. This method does not check permissions or lock the source; callers must recheck
     * access and epoch at the subsequent TX11 boundaries.
     *
     * @throws IllegalArgumentException if limit is outside 1–200
     */
    List<Segment> usable(UUID sourceVersionId, long epoch, int limit);
}
