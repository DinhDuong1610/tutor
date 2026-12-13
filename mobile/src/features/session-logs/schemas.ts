import { z } from "zod";
import {
  parseVietnamDate,
  parseVietnamTime,
  splitVietnamDateTime,
  vietnamMinutesToIso,
} from "@/shared/form/dateTime";
import { lengthOf } from "@/shared/form/length";
import type { LogInput, LogVersion } from "./labels";

export const SECTION_MAX = 5000;

export type LessonLogFormInput = {
  reportedAttendance: "PRESENT" | "ABSENT";
  actualDate: string;
  actualStartTime: string;
  actualEndTime: string;
  taughtContent: string;
  professionalFeedback: string;
  nextPlan: string;
};

export type LessonLogFormOutput = LogInput;

/**
 * Validates CL04 form fields (`0..5.000` code points per section, and actual start/end when `PRESENT`
 * with `actualStart < actualEnd` and `actualEnd <= now`). When `ABSENT`, `actualDuring` is omitted
 * (`f05` / `LessonLogValidation.java`).
 */
export function lessonLogSchema(now: () => Date) {
  return z
    .object({
      reportedAttendance: z.enum(["PRESENT", "ABSENT"]),
      actualDate: z.string(),
      actualStartTime: z.string(),
      actualEndTime: z.string(),
      taughtContent: z.string(),
      professionalFeedback: z.string(),
      nextPlan: z.string(),
    })
    .superRefine((values, ctx) => {
      const sections: readonly [keyof LessonLogFormInput, string][] = [
        ["taughtContent", "Nội dung đã dạy"],
        ["professionalFeedback", "Nhận xét chuyên môn"],
        ["nextPlan", "Kế hoạch buổi tiếp theo"],
      ];
      for (const [key, label] of sections) {
        if (lengthOf(values[key]) > SECTION_MAX) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: `${label} tối đa 5.000 ký tự.`,
          });
        }
      }

      if (values.reportedAttendance === "PRESENT") {
        const isoDate = parseVietnamDate(values.actualDate);
        if (isoDate === null) {
          ctx.addIssue({
            code: "custom",
            path: ["actualDate"],
            message: "Nhập ngày thực tế theo dạng ngày/tháng/năm, ví dụ 18/11/2026.",
          });
        }
        const startMins = parseVietnamTime(values.actualStartTime);
        if (startMins === null) {
          ctx.addIssue({
            code: "custom",
            path: ["actualStartTime"],
            message: "Nhập giờ bắt đầu theo dạng 24 giờ, ví dụ 18:00.",
          });
        }
        const endMins = parseVietnamTime(values.actualEndTime);
        if (endMins === null) {
          ctx.addIssue({
            code: "custom",
            path: ["actualEndTime"],
            message: "Nhập giờ kết thúc theo dạng 24 giờ, ví dụ 19:30.",
          });
        }
        if (isoDate !== null && startMins !== null && endMins !== null) {
          const endIso = vietnamMinutesToIso(isoDate, endMins);
          if (endMins <= startMins || Date.parse(endIso) > now().getTime()) {
            ctx.addIssue({
              code: "custom",
              path: ["actualEndTime"],
              message: "Giờ kết thúc phải sau giờ bắt đầu và không vượt quá hiện tại.",
            });
          }
        }
      }
    })
    .transform((values): LessonLogFormOutput => {
      const base: LessonLogFormOutput = {
        reportedAttendance: values.reportedAttendance,
        taughtContent: values.taughtContent,
        professionalFeedback: values.professionalFeedback,
        nextPlan: values.nextPlan,
      };
      if (values.reportedAttendance === "PRESENT") {
        const isoDate = parseVietnamDate(values.actualDate)!;
        const start = vietnamMinutesToIso(isoDate, parseVietnamTime(values.actualStartTime)!);
        const end = vietnamMinutesToIso(isoDate, parseVietnamTime(values.actualEndTime)!);
        base.actualDuring = { start, end };
      }
      return base;
    });
}

export function initialLessonLogValues(
  source: Pick<LogVersion, "reportedAttendance" | "actualDuring" | "taughtContent" | "professionalFeedback" | "nextPlan"> | null,
  plannedDuring: { start: string; end: string },
  now: Date,
): LessonLogFormInput {
  if (source) {
    const window = source.actualDuring;
    const startParts = window ? splitVietnamDateTime(window.start) : splitVietnamDateTime(plannedDuring.start);
    const endParts = window ? splitVietnamDateTime(window.end) : splitVietnamDateTime(plannedDuring.end);
    return {
      reportedAttendance: source.reportedAttendance,
      actualDate: window ? startParts.date : splitVietnamDateTime(plannedDuring.start).date,
      actualStartTime: window ? startParts.time : "",
      actualEndTime: window ? endParts.time : "",
      taughtContent: source.taughtContent,
      professionalFeedback: source.professionalFeedback,
      nextPlan: source.nextPlan,
    };
  }
  const plannedEnded = Date.parse(plannedDuring.end) <= now.getTime();
  const startParts = splitVietnamDateTime(plannedDuring.start);
  const endParts = splitVietnamDateTime(plannedDuring.end);
  return {
    reportedAttendance: "PRESENT",
    actualDate: startParts.date,
    actualStartTime: plannedEnded ? startParts.time : "",
    actualEndTime: plannedEnded ? endParts.time : "",
    taughtContent: "",
    professionalFeedback: "",
    nextPlan: "",
  };
}

export type DisputeAttendanceForm = {
  note: string;
};

/** Validates CL05 `DISPUTE` explanation (`1..5.000` trimmed code points per `LessonLogValidation.java`). */
export const disputeAttendanceSchema = z
  .object({
    note: z.string(),
  })
  .superRefine((values, ctx) => {
    const trimmed = values.note.trim();
    if (lengthOf(trimmed) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Nhập điểm khác biệt cần báo cho gia sư.",
      });
    } else if (lengthOf(trimmed) > SECTION_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["note"],
        message: "Mô tả điểm khác biệt tối đa 5.000 ký tự.",
      });
    }
  })
  .transform((values): DisputeAttendanceForm => ({
    note: values.note.trim(),
  }));
