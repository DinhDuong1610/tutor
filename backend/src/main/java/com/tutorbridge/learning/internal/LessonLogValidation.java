package com.tutorbridge.learning.internal;

import com.tutorbridge.learning.api.LessonLogData.AttendanceInput;
import com.tutorbridge.learning.api.LessonLogData.Decision;
import com.tutorbridge.learning.api.LessonLogData.Input;
import com.tutorbridge.learning.api.LessonLogData.Publish;
import com.tutorbridge.learning.api.LessonLogData.ReportedAttendance;
import com.tutorbridge.platform.api.ApiException;
import com.tutorbridge.platform.api.ApiException.FieldProblem;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.HttpStatus;

/** Content validation only. Session authorization and locking must precede it in the service. */
final class LessonLogValidation {

    private LessonLogValidation() {}

    static void input(Input input, Instant now) {
        List<FieldProblem> errors = new ArrayList<>();
        if (input == null) {
            errors.add(new FieldProblem("body", "Thiếu nội dung nhật ký."));
            check(errors);
            return;
        }
        if (input.reportedAttendance() == null) {
            errors.add(new FieldProblem("reportedAttendance", "Chọn có mặt hoặc vắng."));
        }
        section(errors, "taughtContent", input.taughtContent(), true);
        section(errors, "professionalFeedback", input.professionalFeedback(), true);
        section(errors, "nextPlan", input.nextPlan(), true);
        var during = input.actualDuring();
        if (input.reportedAttendance() == ReportedAttendance.ABSENT && during != null) {
            errors.add(new FieldProblem("actualDuring", "Buổi vắng không có thời gian dạy thực tế."));
        } else if (input.reportedAttendance() == ReportedAttendance.PRESENT || during != null) {
            if (during == null || during.start() == null || during.end() == null) {
                errors.add(new FieldProblem("actualDuring", "Cần đủ giờ bắt đầu và kết thúc thực tế."));
            } else if (!during.start().isBefore(during.end()) || during.end().isAfter(now)) {
                errors.add(new FieldProblem("actualDuring", "Giờ bắt đầu phải trước giờ kết thúc và không ở tương lai."));
            }
        }
        check(errors);
    }

    static void publication(Publish input) {
        List<FieldProblem> errors = new ArrayList<>();
        if (input == null || input.logVersionId() == null) {
            errors.add(new FieldProblem("logVersionId", "Chọn đúng phiên bản nhật ký."));
        }
        if (input == null || !Boolean.TRUE.equals(input.professionalReviewConfirmed())) {
            errors.add(new FieldProblem("professionalReviewConfirmed", "Gia sư cần xác nhận chuyên môn trước khi công bố."));
        }
        check(errors);
    }

    static void attendance(AttendanceInput input) {
        List<FieldProblem> errors = new ArrayList<>();
        if (input == null || input.logVersionId() == null) {
            errors.add(new FieldProblem("logVersionId", "Chọn đúng phiên bản nhật ký."));
        }
        if (input == null || input.decision() == null) {
            errors.add(new FieldProblem("decision", "Chọn đồng ý hoặc báo khác biệt."));
        }
        if (input != null) {
            section(errors, "note", input.note(), false);
            if (input.decision() == Decision.DISPUTE && (input.note() == null || input.note().isBlank())) {
                errors.add(new FieldProblem("note", "Nêu nội dung khác biệt."));
            }
        }
        check(errors);
    }

    private static void section(List<FieldProblem> errors, String path, String value, boolean required) {
        if (value == null && required) {
            errors.add(new FieldProblem(path, "Thiếu nội dung."));
        } else if (value != null && value.codePointCount(0, value.length()) > 5000) {
            errors.add(new FieldProblem(path, "Nội dung không vượt quá 5.000 ký tự."));
        }
    }

    private static void check(List<FieldProblem> errors) {
        if (!errors.isEmpty()) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_CONTENT, "VALIDATION_FAILED",
                    "Dữ liệu nhật ký chưa hợp lệ.", errors);
        }
    }
}
