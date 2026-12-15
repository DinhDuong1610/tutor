import type { components } from "@tutorbridge/api-client";
import { z } from "zod";
import {
  CURRICULUM_ORDER,
  LEARNING_GOAL_ORDER,
  MAX_TEACHING_STYLES,
  MAX_TUTOR_CURRICULA,
  MAX_TUTOR_LEARNING_GOALS,
  ONLINE_TOOL_ORDER,
  TEACHING_AREA_MAX_DIVISIONS,
  TEACHING_AREA_RADIUS_MAX,
  TEACHING_AREA_RADIUS_MIN,
  TEACHING_MODE_ORDER,
  TEACHING_STYLE_ORDER,
  TUTOR_GENDER_ORDER,
  TUTOR_OCCUPATION_ORDER,
} from "@/shared/cr017Labels";
import { lengthOf } from "@/shared/form/length";

export type TutorProfileInput = components["schemas"]["TutorProfileInput"];
export type TutorProfileDraft = components["schemas"]["TutorProfileDraft"];

export const TRAVEL_BUFFER_MIN = 0;
export const TRAVEL_BUFFER_MAX = 120;
export const DEFAULT_TRAVEL_BUFFER_MINUTES = 30;
export const MAX_ACTIVE_CLASSES_MIN = 1;
export const MAX_ACTIVE_CLASSES_MAX = 20;
export const GENDER_UNDECLARED_VALUE = "__NONE__";

// Limits from the contract (TutorProfileInput, AC-UC03-01). The server checks them again.
export const DESCRIPTION_MIN = 50;
export const DESCRIPTION_MAX = 3000;
export const EXPERIENCE_MAX = 600;
/** Fixed by the contract (`subject: const MATH8_ALGEBRA`): shown as text, never an input (GS02). */
export const SUBJECT = "MATH8_ALGEBRA";
/** The subject as GS02 and GS03 write it (approved frames). */
export const SUBJECT_LABEL = "Toán 8, đại số";

/**
 * The scope a tutor reads. A verification that is still waiting carries the subject code of its version
 * (`MATH8_ALGEBRA`), not text; only a verifier's decision writes words. Never show the code.
 */
export function scopeLabel(scope: string | null | undefined): string {
  return !scope || scope === SUBJECT ? SUBJECT_LABEL : scope;
}

/** Digits only, as months are typed ("24"). "0.5" is not a number of months: it is refused, never read as 5. */
function plainNumber(value: string): number | null {
  const typed = value.trim();
  return /^\d+$/.test(typed) ? Number(typed) : null;
}

/**
 * A price as typed or shown: digits only ("250000"), or thousands grouped by one "." or one space each three
 * digits ("250.000", "1 500 000"). Anything else, "1.5" or "25.00" included, is refused, never read as
 * another number (Codex review of #209).
 */
export function priceNumber(value: string): number | null {
  const typed = value.trim();
  if (/^\d+$/.test(typed)) return Number(typed);
  return /^\d{1,3}(\.\d{3})+$/.test(typed) || /^\d{1,3}( \d{3})+$/.test(typed)
    ? Number(typed.replace(/[. ]/g, ""))
    : null;
}

/** 250000 → "250.000", as in the approved copy. */
export function formatThousands(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** Formats ISO date `YYYY-MM-DD` to Vietnamese `dd/mm/yyyy` for GS02 input & display. */
export function isoToDisplayDate(iso: string | null | undefined): string {
  if (!iso) return "";
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return match ? `${match[3]}/${match[2]}/${match[1]}` : "";
}

function parseDateInputToIso(raw: string): string | null | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let day: number;
  let month: number;
  let year: number;
  const dmy = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(trimmed);
  const ymd = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dmy) {
    day = Number(dmy[1]);
    month = Number(dmy[2]);
    year = Number(dmy[3]);
  } else if (ymd) {
    year = Number(ymd[1]);
    month = Number(ymd[2]);
    day = Number(ymd[3]);
  } else {
    return "invalid";
  }
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return "invalid";
  }
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const teachingAreaSchema = z.object({
  kind: z.enum(["RADIUS", "LIST"]),
  radiusKm: z
    .number()
    .int()
    .min(TEACHING_AREA_RADIUS_MIN)
    .max(TEACHING_AREA_RADIUS_MAX)
    .nullable()
    .optional(),
  divisionCodes: z.array(z.string()).max(TEACHING_AREA_MAX_DIVISIONS).optional(),
});

/**
 * GS02 form schema covering legacy fields + CR-017 location, teaching area, matching criteria
 * and tutor metadata. Numbers are typed as text so half-typed values stay preserved (INV-23).
 */
export const tutorProfileSchema = z
  .object({
    description: z.string(),
    experienceMonths: z.string(),
    rateVnd60: z.string(),
    teachingMode: z.enum(TEACHING_MODE_ORDER).default("ONLINE"),
    baseWardCode: z.string().nullable().default(null),
    teachingArea: teachingAreaSchema.nullable().default(null),
    travelBufferMinutes: z.string().default(""),
    onlineTools: z.array(z.enum(ONLINE_TOOL_ORDER)).default([]),
    learningGoalsTaught: z
      .array(z.enum(LEARNING_GOAL_ORDER))
      .max(MAX_TUTOR_LEARNING_GOALS, `Chọn tối đa ${MAX_TUTOR_LEARNING_GOALS} mục tiêu.`)
      .default([]),
    curricula: z
      .array(z.enum(CURRICULUM_ORDER))
      .max(MAX_TUTOR_CURRICULA, `Chọn tối đa ${MAX_TUTOR_CURRICULA} bộ sách.`)
      .default([]),
    teachingStyles: z
      .array(z.enum(TEACHING_STYLE_ORDER))
      .max(MAX_TEACHING_STYLES, `Chọn tối đa ${MAX_TEACHING_STYLES} phong cách dạy.`)
      .default([]),
    occupation: z.union([z.literal(""), z.enum(TUTOR_OCCUPATION_ORDER)]).default(""),
    genderSelfDeclared: z
      .union([z.literal(GENDER_UNDECLARED_VALUE), z.enum(TUTOR_GENDER_ORDER)])
      .default(GENDER_UNDECLARED_VALUE),
    availableUntil: z.string().default(""),
    maxActiveClasses: z.string().default(""),
  })
  .superRefine((data, ctx) => {
    const descLen = lengthOf(data.description.trim());
    if (descLen < DESCRIPTION_MIN) {
      ctx.addIssue({
        code: "custom",
        path: ["description"],
        message: `Mô tả cần ít nhất 50 ký tự (hiện ${descLen}).`,
      });
    } else if (descLen > DESCRIPTION_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["description"],
        message: "Mô tả cần từ 50 đến 3000 ký tự.",
      });
    }

    const months = plainNumber(data.experienceMonths);
    if (months === null || months > EXPERIENCE_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["experienceMonths"],
        message: "Kinh nghiệm cần từ 0 đến 600 tháng.",
      });
    }

    const rate = priceNumber(data.rateVnd60);
    if (rate === null || rate < 1 || !Number.isSafeInteger(rate)) {
      ctx.addIssue({
        code: "custom",
        path: ["rateVnd60"],
        message: "Học phí phải là số nguyên lớn hơn 0.",
      });
    }

    const travelTrimmed = data.travelBufferMinutes.trim();
    const travelNum = travelTrimmed ? plainNumber(travelTrimmed) : null;
    if (travelTrimmed && (travelNum === null || travelNum < TRAVEL_BUFFER_MIN || travelNum > TRAVEL_BUFFER_MAX)) {
      ctx.addIssue({
        code: "custom",
        path: ["travelBufferMinutes"],
        message: "Thời gian đệm di chuyển cần từ 0 đến 120 phút.",
      });
    }

    if (parseDateInputToIso(data.availableUntil) === "invalid") {
      ctx.addIssue({
        code: "custom",
        path: ["availableUntil"],
        message: "Ngày không hợp lệ. Nhập theo dạng dd/mm/yyyy (ví dụ 31/12/2026).",
      });
    }

    const maxClassesTrimmed = data.maxActiveClasses.trim();
    const maxClassesNum = maxClassesTrimmed ? plainNumber(maxClassesTrimmed) : null;
    if (
      maxClassesTrimmed &&
      (maxClassesNum === null || maxClassesNum < MAX_ACTIVE_CLASSES_MIN || maxClassesNum > MAX_ACTIVE_CLASSES_MAX)
    ) {
      ctx.addIssue({
        code: "custom",
        path: ["maxActiveClasses"],
        message: "Số lớp tối đa cần từ 1 đến 20.",
      });
    }

    if (data.teachingMode === "IN_PERSON" || data.teachingMode === "BOTH") {
      if (!data.baseWardCode) {
        ctx.addIssue({
          code: "custom",
          path: ["baseWardCode"],
          message: "Chọn xã/phường làm điểm gốc khi dạy trực tiếp.",
        });
      }
      if (!data.teachingArea) {
        ctx.addIssue({
          code: "custom",
          path: ["teachingArea"],
          message: "Chọn bán kính hoặc tỉnh/xã nơi bạn nhận dạy.",
        });
      } else if (
        data.teachingArea.kind === "LIST" &&
        (data.teachingArea.divisionCodes?.length ?? 0) === 0
      ) {
        ctx.addIssue({
          code: "custom",
          path: ["teachingArea"],
          message: "Chọn ít nhất 1 tỉnh hoặc xã/phường trong vùng dạy.",
        });
      }
      if (!travelTrimmed) {
        ctx.addIssue({
          code: "custom",
          path: ["travelBufferMinutes"],
          message: "Nhập thời gian đệm di chuyển từ 0 đến 120 phút.",
        });
      }
    }
  })
  .transform((data) => {
    const travelTrimmed = data.travelBufferMinutes.trim();
    const maxClassesTrimmed = data.maxActiveClasses.trim();
    const parsedIso = parseDateInputToIso(data.availableUntil);
    return {
      description: data.description.trim(),
      experienceMonths: plainNumber(data.experienceMonths) ?? 0,
      rateVnd60: priceNumber(data.rateVnd60) ?? 0,
      teachingMode: data.teachingMode,
      baseWardCode: data.baseWardCode,
      teachingArea: data.teachingArea,
      travelBufferMinutes: travelTrimmed ? plainNumber(travelTrimmed) : null,
      onlineTools: data.onlineTools,
      learningGoalsTaught: data.learningGoalsTaught,
      curricula: data.curricula,
      teachingStyles: data.teachingStyles,
      occupation: data.occupation,
      genderSelfDeclared: data.genderSelfDeclared,
      availableUntil: parsedIso === "invalid" ? null : parsedIso,
      maxActiveClasses: maxClassesTrimmed ? plainNumber(maxClassesTrimmed) : null,
    };
  });

export type TutorProfileFormInput = z.input<typeof tutorProfileSchema>;
export type TutorProfileForm = z.output<typeof tutorProfileSchema>;

/** Converts validated form output to a clean `TutorProfileInput` payload, clearing removed fields. */
export function toTutorProfileInput(
  parsed: TutorProfileForm,
  previous: TutorProfileDraft | null,
): TutorProfileInput {
  const needsInPerson = parsed.teachingMode === "IN_PERSON" || parsed.teachingMode === "BOTH";
  const needsOnline = parsed.teachingMode === "ONLINE" || parsed.teachingMode === "BOTH";

  const payload: TutorProfileInput = {
    subject: SUBJECT,
    description: parsed.description,
    experienceMonths: parsed.experienceMonths,
    rateVnd60: parsed.rateVnd60,
    teachingMode: parsed.teachingMode,
  };

  if (needsInPerson) {
    payload.baseWardCode = parsed.baseWardCode;
    payload.teachingArea = parsed.teachingArea
      ? parsed.teachingArea.kind === "RADIUS"
        ? { kind: "RADIUS", radiusKm: parsed.teachingArea.radiusKm ?? 10 }
        : { kind: "LIST", divisionCodes: parsed.teachingArea.divisionCodes ?? [] }
      : null;
    payload.travelBufferMinutes = parsed.travelBufferMinutes ?? DEFAULT_TRAVEL_BUFFER_MINUTES;
  } else {
    if (previous?.baseWardCode) payload.baseWardCode = null;
    if (previous?.teachingArea) payload.teachingArea = null;
  }

  if (needsOnline) {
    if (parsed.onlineTools.length > 0 || (previous?.onlineTools?.length ?? 0) > 0) {
      payload.onlineTools = parsed.onlineTools;
    }
  } else if ((previous?.onlineTools?.length ?? 0) > 0) {
    payload.onlineTools = [];
  }

  if (parsed.learningGoalsTaught.length > 0 || (previous?.learningGoalsTaught?.length ?? 0) > 0) {
    payload.learningGoalsTaught = parsed.learningGoalsTaught;
  }
  if (parsed.curricula.length > 0 || (previous?.curricula?.length ?? 0) > 0) {
    payload.curricula = parsed.curricula;
  }
  if (parsed.teachingStyles.length > 0 || (previous?.teachingStyles?.length ?? 0) > 0) {
    payload.teachingStyles = parsed.teachingStyles;
  }

  const nextOccupation = parsed.occupation === "" ? null : parsed.occupation;
  if (nextOccupation !== null || previous?.occupation != null) {
    payload.occupation = nextOccupation;
  }

  const nextGender =
    parsed.genderSelfDeclared === GENDER_UNDECLARED_VALUE ? null : parsed.genderSelfDeclared;
  if (nextGender !== null || previous?.genderSelfDeclared != null) {
    payload.genderSelfDeclared = nextGender;
  }

  if (parsed.availableUntil !== null || previous?.availableUntil != null) {
    payload.availableUntil = parsed.availableUntil;
  }
  if (parsed.maxActiveClasses !== null || previous?.maxActiveClasses != null) {
    payload.maxActiveClasses = parsed.maxActiveClasses;
  }

  return payload;
}
