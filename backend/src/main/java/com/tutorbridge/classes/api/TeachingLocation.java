package com.tutorbridge.classes.api;

/** Visible only to the parent and tutor of an offer/class; never contains precise coordinates. */
public record TeachingLocation(String teachingMode, String wardCode, String wardName) {}
