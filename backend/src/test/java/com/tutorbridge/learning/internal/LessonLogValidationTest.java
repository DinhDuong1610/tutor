package com.tutorbridge.learning.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.tutorbridge.learning.api.LessonLogData.AttendanceInput;
import com.tutorbridge.learning.api.LessonLogData.Decision;
import com.tutorbridge.learning.api.LessonLogData.Input;
import com.tutorbridge.learning.api.LessonLogData.Publish;
import com.tutorbridge.learning.api.LessonLogData.ReportedAttendance;
import com.tutorbridge.learning.api.LessonLogData.Window;
import com.tutorbridge.platform.api.ApiException;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import org.junit.jupiter.params.provider.MethodSource;
import org.springframework.http.HttpStatus;

class LessonLogValidationTest {

    private static final Instant NOW = Instant.parse("2026-12-13T10:00:00Z");
    private static final UUID VERSION = UUID.fromString("7fe432ee-5431-48c2-a045-bca7b19b4881");
    private static final Window DURING = new Window(NOW.minusSeconds(3600), NOW);

    @Test
    void AC_UC09_01_present_accepts_actual_end_equal_to_server_time() {
        assertThatCode(() -> LessonLogValidation.input(present(DURING), NOW)).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @MethodSource("invalidWindows")
    void AC_UC09_01_present_rejects_missing_reversed_empty_or_future_actual_time(Window during) {
        assertInvalid(() -> LessonLogValidation.input(present(during), NOW), "actualDuring");
    }

    static java.util.stream.Stream<Window> invalidWindows() {
        return java.util.stream.Stream.of(null, new Window(null, NOW), new Window(NOW, null),
                new Window(NOW, NOW), new Window(NOW, NOW.minusSeconds(1)),
                new Window(NOW.minusSeconds(1), NOW.plusNanos(1)));
    }

    @Test
    void AC_UC09_01_absence_has_no_fabricated_actual_time() {
        assertThatCode(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.ABSENT, null, "", "", ""), NOW)).doesNotThrowAnyException();
        assertInvalid(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.ABSENT, DURING, "", "", ""), NOW), "actualDuring");
    }

    @Test
    void AC_UC09_02_each_section_has_its_own_5000_character_limit() {
        String maximum = "a".repeat(5000);
        assertThatCode(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.PRESENT, DURING, maximum, maximum, maximum), NOW))
                .doesNotThrowAnyException();
        assertInvalid(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.PRESENT, DURING, maximum + "a", "", ""), NOW), "taughtContent");
        assertInvalid(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.PRESENT, DURING, "", maximum + "a", ""), NOW), "professionalFeedback");
        assertInvalid(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.PRESENT, DURING, "", "", maximum + "a"), NOW), "nextPlan");
    }

    @Test
    void AC_UC09_02_character_limit_matches_json_schema_for_supplementary_characters() {
        String maximum = "\uD83D\uDCD6".repeat(5000);
        assertThatCode(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.PRESENT, DURING, maximum, "", ""), NOW)).doesNotThrowAnyException();
        assertInvalid(() -> LessonLogValidation.input(
                new Input(ReportedAttendance.PRESENT, DURING, maximum + "a", "", ""), NOW), "taughtContent");
    }

    @Test
    void AC_UC09_02_missing_required_fields_are_typed_validation_errors() {
        assertInvalid(() -> LessonLogValidation.input(null, NOW), "body");
        assertInvalid(() -> LessonLogValidation.input(new Input(null, null, null, null, null), NOW),
                "reportedAttendance", "taughtContent", "professionalFeedback", "nextPlan");
    }

    @Test
    void AC_UC09_02_publication_requires_exact_version_and_explicit_professional_confirmation() {
        assertThatCode(() -> LessonLogValidation.publication(new Publish(VERSION, true))).doesNotThrowAnyException();
        assertInvalid(() -> LessonLogValidation.publication(new Publish(VERSION, false)), "professionalReviewConfirmed");
        assertInvalid(() -> LessonLogValidation.publication(new Publish(VERSION, null)), "professionalReviewConfirmed");
        assertInvalid(() -> LessonLogValidation.publication(new Publish(null, true)), "logVersionId");
        assertInvalid(() -> LessonLogValidation.publication(null), "logVersionId", "professionalReviewConfirmed");
    }

    @Test
    void AC_UC09_01_dispute_requires_nonblank_note() {
        for (String note : new String[] { null, "", " \n\t" }) {
            assertInvalid(() -> LessonLogValidation.attendance(new AttendanceInput(VERSION, Decision.DISPUTE, note)),
                    "note");
        }
        assertThatCode(() -> LessonLogValidation.attendance(
                new AttendanceInput(VERSION, Decision.DISPUTE, "Giờ kết thúc khác."))).doesNotThrowAnyException();
    }

    @ParameterizedTest
    @EnumSource(Decision.class)
    void AC_UC09_02_parent_note_has_5000_character_limit(Decision decision) {
        assertThatCode(() -> LessonLogValidation.attendance(new AttendanceInput(VERSION, decision, "a".repeat(5000))))
                .doesNotThrowAnyException();
        assertInvalid(() -> LessonLogValidation.attendance(new AttendanceInput(VERSION, decision, "a".repeat(5001))),
                "note");
    }

    @Test
    void AC_UC09_02_agreement_note_is_optional_but_version_and_decision_are_required() {
        assertThatCode(() -> LessonLogValidation.attendance(new AttendanceInput(VERSION, Decision.AGREE, null)))
                .doesNotThrowAnyException();
        assertInvalid(() -> LessonLogValidation.attendance(new AttendanceInput(null, null, null)), "logVersionId", "decision");
        assertInvalid(() -> LessonLogValidation.attendance(null), "logVersionId", "decision");
    }

    private static Input present(Window during) {
        return new Input(ReportedAttendance.PRESENT, during, "Nội dung đã dạy", "Nhận xét", "Kế hoạch tiếp");
    }

    private static void assertInvalid(Runnable action, String... fields) {
        assertThatThrownBy(action::run).isInstanceOfSatisfying(ApiException.class, failure -> {
            assertThat(failure.status()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
            assertThat(failure.code()).isEqualTo("VALIDATION_FAILED");
            assertThat(failure.fields()).extracting(ApiException.FieldProblem::path).contains(fields);
        });
    }
}
