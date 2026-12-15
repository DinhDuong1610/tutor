package com.tutorbridge.identity.api;

import java.util.List;

/** Self-declared area. Identity validates codes syntactically; classes resolves the catalog. */
public record TeachingArea(String kind, Integer radiusKm, List<String> divisionCodes) {
    public TeachingArea {
        divisionCodes = divisionCodes == null ? List.of() : java.util.Collections.unmodifiableList(new java.util.ArrayList<>(divisionCodes));
    }
}
