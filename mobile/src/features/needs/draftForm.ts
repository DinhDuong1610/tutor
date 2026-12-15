import type { components } from "@tutorbridge/api-client";
import { z } from "zod";
import { DAY_NAMES, addDays, weekdayOf } from "@/features/calendar/weekly";
import { formatThousands, priceNumber } from "@/features/tutor-profile/schemas";
import {
  CURRICULUM_ORDER,
  LEARNING_GOAL_ORDER,
  MAX_PARENT_LEARNING_GOALS,
  MAX_TEACHING_STYLES,
  TEACHING_MODE_ORDER,
  TEACHING_STYLE_ORDER,
  TUTOR_GENDER_ORDER,
  type Curriculum,
  type DivisionCode,
  type LearningGoal,
  type TeachingMode,
  type TeachingStyle,
  type TutorGender,
} from "@/shared/cr017Labels";
import { lengthOf } from "@/shared/form/length";

export type NeedDraftInput = components["schemas"]["NeedDraftInput"];

// Limits of NeedDraftInput and confirmNeed (goal 20–2000, start in today..today+28). The server checks them again.
export const GOAL_MIN = 20;
export const GOAL_MAX = 2000;
const START_WINDOW_DAYS = 28;
export const DURATIONS = ["60", "90", "120"] as const;
export const FREQUENCIES = ["1", "2", "3"] as const;

/** What the form holds: text and controlled CR-017 selections so half-typed values stay as typed. */
export type DraftFormValues = {
  goal: string;
  durationMinutes: string;
  frequencyPer7Days: string;
  budgetVndSession: string;
  /** dd/mm/yyyy, typed (Đính, #70 Q5 on #264, 28/11/2026). */
  cycleStartDate: string;
  teachingMode: TeachingMode | "";
  wardCode: DivisionCode | null;
  learningGoals: LearningGoal[];
  curriculum: Curriculum | null;
  teachingStyles: TeachingStyle[];
  tutorGenderRequired: TutorGender | null;
  criminalRecordRequired: boolean;
};

export function emptyForm(): DraftFormValues {
  return {
    goal: "",
    durationMinutes: "",
    frequencyPer7Days: "",
    budgetVndSession: "",
    cycleStartDate: "",
    teachingMode: "",
    wardCode: null,
    learningGoals: [],
    curriculum: null,
    teachingStyles: [],
    tutorGenderRequired: null,
    criminalRecordRequired: false,
  };
}

/** "18/11/2026" from "2026-11-18". */
function dateLabel(date: string): string {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

/** "Thứ 4, 18/11/2026", as the approved frames show the start date. */
export function weekdayLabel(date: string): string {
  return `${DAY_NAMES[weekdayOf(date)]}, ${dateLabel(date)}`;
}

/** "Ngân sách tối đa cho một buổi 90 phút (VND)": the label follows the chosen duration (PH04 "Hành vi"). */
export function budgetLabel(duration: string): string {
  return duration ? `Ngân sách tối đa cho một buổi ${duration} phút (VND)` : "Ngân sách tối đa cho một buổi (VND)";
}

export function startDateHint(today: string): string {
  return `Từ hôm nay đến ${dateLabel(addDays(today, START_WINDOW_DAYS))}. Chu kỳ gồm 4 tuần liên tiếp kể từ ngày này.`;
}

/** "18/11/2026" to "2026-11-18", or null when it is not a real date in that form. */
function typedDate(value: string): string | null {
  const match = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso) ? iso : null;
}

const optional = <T>(value: T | null): T | undefined => (value === null ? undefined : value);

/**
 * PH04's fields for {@code today} (Vietnam date). An empty field is no value, so an incomplete draft still
 * saves (PH04 "Hành vi"). The copy for a short goal and a bad budget is PH04.md verbatim; Đính approved the copy
 * for a long goal and a bad date on #264 (28/11/2026, #70 Q5).
 */
export function draftFormSchema(today: string) {
  const last = addDays(today, START_WINDOW_DAYS);
  return z.object({
    goal: z
      .string()
      .superRefine((value, ctx) => {
        const length = lengthOf(value.trim());
        if (length > 0 && length < GOAL_MIN) {
          ctx.addIssue({ code: "custom", message: `Mục tiêu cần ít nhất 20 ký tự (hiện ${length}).` });
        } else if (length > GOAL_MAX) {
          ctx.addIssue({ code: "custom", message: "Mục tiêu tối đa 2.000 ký tự." });
        }
      })
      .transform((value) => optional(value.trim() || null)),
    durationMinutes: z.string().transform((value) => optional(value ? Number(value) : null)),
    frequencyPer7Days: z.string().transform((value) => optional(value ? Number(value) : null)),
    budgetVndSession: z.string().transform((value, ctx) => {
      if (!value.trim()) return undefined;
      const budget = priceNumber(value);
      if (budget === null || budget < 1 || !Number.isSafeInteger(budget)) {
        ctx.addIssue({ code: "custom", message: "Ngân sách phải là số nguyên lớn hơn 0." });
        return z.NEVER;
      }
      return budget;
    }),
    cycleStartDate: z.string().transform((value, ctx) => {
      if (!value.trim()) return undefined;
      const date = typedDate(value);
      if (date === null) {
        ctx.addIssue({ code: "custom", message: "Nhập ngày theo dạng ngày/tháng/năm, ví dụ 18/11/2026." });
        return z.NEVER;
      }
      if (date < today || date > last) {
        ctx.addIssue({ code: "custom", message: `Chọn ngày từ ${dateLabel(today)} đến ${dateLabel(last)}.` });
        return z.NEVER;
      }
      return date;
    }),
    teachingMode: z
      .enum(["", ...TEACHING_MODE_ORDER])
      .transform((value) => (value === "" ? undefined : value)),
    wardCode: z
      .string()
      .nullable()
      .transform((value) => (value && value.trim() ? value.trim() : null)),
    learningGoals: z.array(z.enum(LEARNING_GOAL_ORDER)).max(MAX_PARENT_LEARNING_GOALS),
    curriculum: z.enum(CURRICULUM_ORDER).nullable(),
    teachingStyles: z.array(z.enum(TEACHING_STYLE_ORDER)).max(MAX_TEACHING_STYLES),
    tutorGenderRequired: z.enum(TUTOR_GENDER_ORDER).nullable(),
    criminalRecordRequired: z.boolean(),
  });
}

export type DraftForm = z.output<ReturnType<typeof draftFormSchema>>;

/**
 * The body of createNeedDraft or updateNeedDraft: the whole draft (#16 Q3).
 * When `previous` is given (PATCH), explicitly sends `null`/`[]`/`false` for cleared optional CR-017 fields;
 * when `teachingMode === "ONLINE"`, hides and omits `wardCode` unless clearing a previously stored one.
 */
export function toDraftInput(form: DraftForm, previous?: NeedDraftInput | null): NeedDraftInput {
  const input: NeedDraftInput = {};
  if (form.goal !== undefined) input.goal = form.goal;
  if (form.durationMinutes !== undefined) input.durationMinutes = form.durationMinutes as 60 | 90 | 120;
  if (form.frequencyPer7Days !== undefined) input.frequencyPer7Days = form.frequencyPer7Days as 1 | 2 | 3;
  if (form.budgetVndSession !== undefined) input.budgetVndSession = form.budgetVndSession;
  if (form.cycleStartDate !== undefined) input.cycleStartDate = form.cycleStartDate;
  if (form.teachingMode !== undefined) input.teachingMode = form.teachingMode;

  const effectiveMode = form.teachingMode ?? previous?.teachingMode ?? "ONLINE";
  if (effectiveMode === "IN_PERSON" || effectiveMode === "BOTH") {
    if (form.wardCode !== null) {
      input.wardCode = form.wardCode;
    } else if (previous?.wardCode) {
      input.wardCode = null;
    }
  } else if (previous?.wardCode) {
    input.wardCode = null;
  }

  if (form.learningGoals.length > 0 || (previous?.learningGoals?.length ?? 0) > 0) {
    input.learningGoals = form.learningGoals;
  }
  if (form.curriculum !== null || (previous?.curriculum ?? null) !== null) {
    input.curriculum = form.curriculum;
  }
  if (form.teachingStyles.length > 0 || (previous?.teachingStyles?.length ?? 0) > 0) {
    input.teachingStyles = form.teachingStyles;
  }
  if (form.tutorGenderRequired !== null || (previous?.tutorGenderRequired ?? null) !== null) {
    input.tutorGenderRequired = form.tutorGenderRequired;
  }
  if (form.criminalRecordRequired || previous?.criminalRecordRequired) {
    input.criminalRecordRequired = form.criminalRecordRequired;
  }
  return input;
}

/** A stored draft as the form shows it. */
export function toFormValues(draft: NeedDraftInput): DraftFormValues {
  return {
    goal: draft.goal ?? "",
    durationMinutes: draft.durationMinutes ? String(draft.durationMinutes) : "",
    frequencyPer7Days: draft.frequencyPer7Days ? String(draft.frequencyPer7Days) : "",
    budgetVndSession: draft.budgetVndSession ? formatThousands(draft.budgetVndSession) : "",
    cycleStartDate: draft.cycleStartDate ? dateLabel(draft.cycleStartDate) : "",
    teachingMode: draft.teachingMode ?? "",
    wardCode: draft.wardCode ?? null,
    learningGoals: draft.learningGoals ? [...draft.learningGoals] : [],
    curriculum: draft.curriculum ?? null,
    teachingStyles: draft.teachingStyles ? [...draft.teachingStyles] : [],
    tutorGenderRequired: draft.tutorGenderRequired ?? null,
    criminalRecordRequired: draft.criminalRecordRequired ?? false,
  };
}
