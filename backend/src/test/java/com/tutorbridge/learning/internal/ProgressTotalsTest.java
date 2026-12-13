package com.tutorbridge.learning.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.time.Instant;
import org.junit.jupiter.api.Test;

class ProgressTotalsTest {
    private static final Instant FROM = Instant.parse("2026-12-01T00:00:00Z");
    private static final Instant TO = Instant.parse("2026-12-29T00:00:00Z");
    private static final Instant AS_OF = Instant.parse("2026-12-13T10:00:00Z");
    private static final Instant START = AS_OF.minusSeconds(5400);

    @Test void AC_UC13_01_all_due_states_remain_in_denominator() {
        var totals = new ProgressTotals();
        for (String result : new String[]{"COMPLETED", "ABSENT", "AWAITING_TUTOR", "AWAITING_PARENT", "DISPUTED"}) {
            totals.include(START, AS_OF, false, result, FROM, TO, AS_OF);
        }
        totals.include(START, AS_OF, true, "COMPLETED", FROM, TO, AS_OF);
        totals.include(START, AS_OF, false, null, FROM, TO, AS_OF);
        assertThat(totals.counts()).isEqualTo(new ProgressTotals.Counts(1, 1, 1, 2, 1, 1));
        assertThat(totals.ratio()).isEqualTo(new ProgressTotals.Ratio(1, 7, 1.0 / 7, "AVAILABLE"));
    }

    @Test void AC_UC13_01_effective_start_uses_half_open_period_and_end_includes_asOf() {
        var totals = new ProgressTotals();
        assertThat(totals.include(FROM, FROM.plusSeconds(5400), false, "COMPLETED", FROM, TO, AS_OF)).isTrue();
        assertThat(totals.include(FROM.minusSeconds(1), FROM.plusSeconds(5400), false, "COMPLETED", FROM, TO, AS_OF)).isFalse();
        assertThat(totals.include(TO, TO.plusSeconds(5400), false, "COMPLETED", FROM, TO, AS_OF)).isFalse();
        totals.include(START, AS_OF, false, "COMPLETED", FROM, TO, AS_OF);
        totals.include(START, AS_OF.plusNanos(1000), false, "COMPLETED", FROM, TO, AS_OF);
        assertThat(totals.ratio().denominator()).isEqualTo(2);
        assertThat(totals.notYetDue()).isEqualTo(1);
    }

    @Test void INV_70_empty_or_only_future_is_not_applicable() {
        var totals = new ProgressTotals();
        assertThat(totals.ratio()).isEqualTo(new ProgressTotals.Ratio(0, 0, null, "NOT_APPLICABLE"));
        totals.include(AS_OF.plusSeconds(1), AS_OF.plusSeconds(5401), false, null, FROM, TO, AS_OF);
        assertThat(totals.ratio()).isEqualTo(new ProgressTotals.Ratio(0, 0, null, "NOT_APPLICABLE"));
        assertThat(totals.notYetDue()).isEqualTo(1);
    }

    @Test void AC_UC13_01_completed_makeup_does_not_replace_original_absence() {
        var totals = new ProgressTotals();
        totals.include(START.minusSeconds(86400), AS_OF.minusSeconds(86400), false, "ABSENT", FROM, TO, AS_OF);
        totals.include(START, AS_OF, false, "COMPLETED", FROM, TO, AS_OF);
        assertThat(totals.counts().absent()).isEqualTo(1);
        assertThat(totals.ratio()).isEqualTo(new ProgressTotals.Ratio(1, 2, 0.5, "AVAILABLE"));
    }

    @Test void INV_53_republished_or_disputed_current_version_is_not_completed() {
        for (String result : new String[]{"AWAITING_PARENT", "DISPUTED"}) {
            var totals = new ProgressTotals();
            totals.include(START, AS_OF, false, result, FROM, TO, AS_OF);
            assertThat(totals.ratio()).isEqualTo(new ProgressTotals.Ratio(0, 1, 0.0, "AVAILABLE"));
        }
    }

    @Test void INV_70_unknown_result_cannot_silently_reduce_denominator() {
        var totals = new ProgressTotals();
        assertThatThrownBy(() -> totals.include(START, AS_OF, false, "UNKNOWN", FROM, TO, AS_OF))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
