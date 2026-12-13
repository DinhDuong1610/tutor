package com.tutorbridge.materials.source.api;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

/** Source retrieval for TX11. Callers must check access through materials.access/planning. */
public interface SourceSegments {
    /** {@code usable} is false when the tutor marked the segment as not used (V24); only {@link #find} returns such. */
    record Segment(UUID id, String locator, String text, boolean usable) {
        public Segment(UUID id, String locator, String text) {
            this(id, locator, text, true);
        }
    }

    /**
     * Returns usable segments in ordinal order, only for a READY version at the expected epoch.
     * Text is capped at 20,000 Unicode code points per segment. Missing/ineligible versions return
     * an empty list. This method does not check permissions or lock the source; callers must recheck
     * access and epoch at the subsequent TX11 boundaries.
     *
     * @throws IllegalArgumentException if limit is outside 1–200
     */
    List<Segment> usable(UUID sourceVersionId, long epoch, int limit);

    /**
     * Looks up at most 200 IDs (including duplicates) across all segments of a READY version
     * at the expected epoch, including unusable segments. Returns matches in ordinal order;
     * missing IDs and IDs belonging to other versions are omitted. Text is capped at 20,000
     * Unicode code points. Does not check permissions or lock; callers must recheck access
     * and epoch at the subsequent use boundaries.
     *
     * @throws IllegalArgumentException if more than 200 IDs are supplied
     */
    List<Segment> find(UUID sourceVersionId, long epoch, Collection<UUID> segmentIds);
}
