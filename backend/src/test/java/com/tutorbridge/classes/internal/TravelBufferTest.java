package com.tutorbridge.classes.internal;

import static org.assertj.core.api.Assertions.assertThat;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class TravelBufferTest {
    private final Instant start = Instant.parse("2026-12-20T10:00:00Z");

    @Test void INV39_mode_ward_and_exact_boundary_matrix() {
        for (String left : new String[]{"ONLINE", "IN_PERSON"}) {
            for (String right : new String[]{"ONLINE", "IN_PERSON"}) {
                for (String ward : new String[]{"00001", "00002"}) {
                    var a = new TravelBuffer.Slot(start, start.plusSeconds(3600), left, "00001", 30);
                    boolean buffer = !(left.equals("ONLINE") && right.equals("ONLINE"))
                            && !(left.equals("IN_PERSON") && right.equals("IN_PERSON") && ward.equals("00001"));
                    for (int gap : new int[]{0, 29, 30}) {
                        var b = new TravelBuffer.Slot(a.end().plusSeconds(gap * 60L),
                                a.end().plusSeconds(gap * 60L + 3600), right, ward, 30);
                        assertThat(TravelBuffer.conflicts(a, b)).isEqualTo(buffer && gap < 30);
                        assertThat(TravelBuffer.conflicts(b, a)).isEqualTo(buffer && gap < 30);
                    }
                    var overlap = new TravelBuffer.Slot(start.plusSeconds(1800), start.plusSeconds(5400), right, ward, 30);
                    assertThat(TravelBuffer.conflicts(a, overlap)).isTrue();
                }
            }
        }
    }

    @Test void INV39_each_in_person_snapshot_sets_its_minimum_gap_without_adding_two_buffers() {
        var a = new TravelBuffer.Slot(start, start.plusSeconds(3600), "IN_PERSON", "00001", 20);
        var b = new TravelBuffer.Slot(a.end().plusSeconds(40 * 60), a.end().plusSeconds(100 * 60), "IN_PERSON", "00002", 40);
        assertThat(TravelBuffer.conflicts(a, b)).isFalse();
        assertThat(TravelBuffer.conflicts(a, new TravelBuffer.Slot(b.start().minusSeconds(60), b.end(), b.mode(), b.ward(), b.buffer()))).isTrue();
        assertThat(TravelBuffer.conflicts(a, new TravelBuffer.Slot(a.end(), b.end(), "ONLINE", null, 120))).isTrue();
        var zero = new TravelBuffer.Slot(start, a.end(), "IN_PERSON", null, 0);
        assertThat(TravelBuffer.conflicts(zero, new TravelBuffer.Slot(a.end(), b.end(), "ONLINE", null, 120))).isFalse();
    }
}
