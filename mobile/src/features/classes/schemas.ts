import { z } from "zod";
import { addMinutesIso, parseVietnamDate, parseVietnamTime, vietnamMinutesToIso } from "@/shared/form/dateTime";
import { lengthOf } from "@/shared/form/length";

export const REASON_MAX = 500;
export const GOAL_MIN = 20;
export const GOAL_MAX = 2000;

export function reasonSchema(label = "lý do") {
  return z.object({
    reason: z
      .string()
      .superRefine((value, ctx) => {
        const len = lengthOf(value.trim());
        if (len === 0) {
          ctx.addIssue({ code: "custom", message: `Nhập ${label}.` });
        } else if (len > REASON_MAX) {
          ctx.addIssue({ code: "custom", message: "Lý do tối đa 500 ký tự." });
        }
      })
      .transform((value) => value.trim()),
  });
}

export type ReasonFormInput = { reason: string };
export type ReasonForm = z.output<ReturnType<typeof reasonSchema>>;

export type ScheduleChangeFormInput = {
  date: string;
  startTime: string;
  reason: string;
};

/**
 * Validates proposed date (`dd/mm/yyyy`), 24h start time (`HH:mm`), and reason (`1..500` chars).
 * Keeps class duration unchanged (`INV-15`, `UC08`), and verifies the new start time is in the future.
 */
export function scheduleChangeSchema(durationMinutes: number, now: () => Date) {
  return z
    .object({
      date: z.string(),
      startTime: z.string(),
      reason: z.string(),
    })
    .superRefine((values, ctx) => {
      const isoDate = parseVietnamDate(values.date);
      if (isoDate === null) {
        ctx.addIssue({
          code: "custom",
          path: ["date"],
          message: "Nhập ngày theo dạng ngày/tháng/năm, ví dụ 25/11/2026.",
        });
      }
      const startMinutes = parseVietnamTime(values.startTime);
      if (startMinutes === null) {
        ctx.addIssue({
          code: "custom",
          path: ["startTime"],
          message: "Nhập giờ bắt đầu theo dạng 24 giờ, ví dụ 18:00.",
        });
      }
      if (isoDate !== null && startMinutes !== null) {
        const startIso = vietnamMinutesToIso(isoDate, startMinutes);
        if (Date.parse(startIso) <= now().getTime()) {
          ctx.addIssue({
            code: "custom",
            path: ["startTime"],
            message: "Thời gian đề xuất phải ở tương lai.",
          });
        }
      }
      const reasonLen = lengthOf(values.reason.trim());
      if (reasonLen === 0) {
        ctx.addIssue({ code: "custom", path: ["reason"], message: "Nhập lý do." });
      } else if (reasonLen > REASON_MAX) {
        ctx.addIssue({ code: "custom", path: ["reason"], message: "Lý do tối đa 500 ký tự." });
      }
    })
    .transform((values) => {
      const isoDate = parseVietnamDate(values.date)!;
      const startMinutes = parseVietnamTime(values.startTime)!;
      const start = vietnamMinutesToIso(isoDate, startMinutes);
      const end = addMinutesIso(start, durationMinutes);
      return {
        proposedDuring: { start, end },
        reason: values.reason.trim(),
      };
    });
}

export type ScheduleChangeForm = z.output<ReturnType<typeof scheduleChangeSchema>>;

export const goalProposalSchema = z.object({
  goal: z
    .string()
    .superRefine((value, ctx) => {
      const len = lengthOf(value.trim());
      if (len < GOAL_MIN) {
        ctx.addIssue({ code: "custom", message: `Mục tiêu cần ít nhất 20 ký tự (hiện ${len}).` });
      } else if (len > GOAL_MAX) {
        ctx.addIssue({ code: "custom", message: "Mục tiêu tối đa 2.000 ký tự." });
      }
    })
    .transform((value) => value.trim()),
});

export type GoalProposalFormInput = { goal: string };
export type GoalProposalForm = z.output<typeof goalProposalSchema>;
