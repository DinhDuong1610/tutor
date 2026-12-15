import type { components } from "@tutorbridge/api-client";
import { shortCode } from "@/shared/lib/short-code";
import type { StatusTone } from "@/shared/ui/status-label";

export { shortCode };

export type AssignedVerification = components["schemas"]["AssignedVerification"];
export type AssignedVerificationDetail = components["schemas"]["AssignedVerificationDetail"];
export type DecisionResult = components["schemas"]["VerificationDecisionInput"]["result"];
export type VerificationKind = components["schemas"]["VerificationKind"];

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const CRIMINAL_RECORD_VALIDITY_MONTHS = 12;

export const VERIFICATION_KINDS = [
  { value: "DEGREE", label: "Bằng cấp" },
  { value: "EXPERIENCE", label: "Kinh nghiệm" },
  { value: "CRIMINAL_RECORD", label: "Lý lịch tư pháp" },
] as const satisfies readonly { value: VerificationKind; label: string }[];

export function verificationKindLabel(kind: VerificationKind): string {
  return VERIFICATION_KINDS.find((item) => item.value === kind)?.label ?? kind;
}

export function normalizeVerifiedKinds(kinds: readonly VerificationKind[] | undefined): VerificationKind[] {
  if (!kinds || kinds.length === 0) return [];
  const selected = new Set(kinds);
  return VERIFICATION_KINDS.map((item) => item.value).filter((value) => selected.has(value));
}

export type CalendarDate = { year: number; month: number; day: number };

function daysInMonth(year: number, month: number): number {
  switch (month) {
    case 2:
      return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28;
    case 4:
    case 6:
    case 9:
    case 11:
      return 30;
    default:
      return 31;
  }
}

export function parseIsoDate(raw: string): CalendarDate | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > daysInMonth(year, month)) return null;
  return { year, month, day };
}

export function toIsoDateString(date: CalendarDate): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${String(date.year).padStart(4, "0")}-${two(date.month)}-${two(date.day)}`;
}

export function formatIsoDateVi(date: CalendarDate): string {
  const two = (n: number) => String(n).padStart(2, "0");
  return `${two(date.day)}/${two(date.month)}/${String(date.year).padStart(4, "0")}`;
}

export function addMonthsIsoDate(date: CalendarDate, months: number): CalendarDate {
  const totalMonths = date.year * 12 + (date.month - 1) + months;
  const year = Math.floor(totalMonths / 12);
  const month = (totalMonths % 12) + 1;
  const day = Math.min(date.day, daysInMonth(year, month));
  return { year, month, day };
}

export function todayVietnamIsoDate(nowMs = Date.now()): string {
  const local = new Date(nowMs + VIETNAM_OFFSET_MS);
  return toIsoDateString({
    year: local.getUTCFullYear(),
    month: local.getUTCMonth() + 1,
    day: local.getUTCDate(),
  });
}

export function criminalRecordExpiryText(issuedOn: string | null | undefined): string | null {
  if (!issuedOn) return null;
  const parsed = parseIsoDate(issuedOn);
  if (!parsed) return null;
  return formatIsoDateVi(addMonthsIsoDate(parsed, CRIMINAL_RECORD_VALIDITY_MONTHS));
}

export function validateCriminalRecordIssuedOn(
  issuedOn: string | null | undefined,
  todayIso = todayVietnamIsoDate(),
): { valid: true; normalized: string; expiryDisplay: string } | { valid: false; message: string } {
  const trimmed = issuedOn?.trim() ?? "";
  if (!trimmed) {
    return { valid: false, message: "Nhập ngày cấp phiếu lý lịch tư pháp." };
  }
  const parsed = parseIsoDate(trimmed);
  if (!parsed) {
    return { valid: false, message: "Ngày cấp phiếu lý lịch tư pháp chưa hợp lệ." };
  }
  const normalized = toIsoDateString(parsed);
  if (normalized > todayIso) {
    return { valid: false, message: "Ngày cấp phiếu lý lịch tư pháp không thể ở tương lai." };
  }
  const expiry = addMonthsIsoDate(parsed, CRIMINAL_RECORD_VALIDITY_MONTHS);
  const expiryDisplay = formatIsoDateVi(expiry);
  // Matches backend rule: valid strictly before the 12-month anniversary (issuedOn + 12 months > today).
  if (toIsoDateString(expiry) <= todayIso) {
    return {
      valid: false,
      message: `Phiếu lý lịch tư pháp đã quá 12 tháng kể từ ngày cấp (hết hạn ${expiryDisplay}).`,
    };
  }
  return { valid: true, normalized, expiryDisplay };
}

/** The stored status filter of AD03, in the frame's order; "Tất cả" sends none. */
export const FILTERS = [
  { value: "PENDING", label: "Đang chờ" },
  { value: "VERIFIED", label: "Đã xác minh" },
  { value: "REJECTED", label: "Đã từ chối" },
  { value: null, label: "Tất cả" },
] as const;

export type StatusFilter = (typeof FILTERS)[number]["value"];

/** The filter in the URL; anything else is the frame's default, "Đang chờ". */
export function filterOf(raw: string | string[] | undefined): StatusFilter {
  if (raw === "all") return null;
  return raw === "VERIFIED" || raw === "REJECTED" ? raw : "PENDING";
}

/**
 * The label of a record. NEEDS_INFO is PENDING with a reason (G3-D07-05) and a record whose profile version
 * was replaced can no longer be decided (OP-24): both are told apart from a plain wait (#68, agent's wording).
 */
export function statusOf(v: Pick<AssignedVerification, "status" | "reason" | "superseded">): { label: string; tone: StatusTone } {
  if (v.superseded) return { label: "Đã có phiên bản mới", tone: "warning" };
  switch (v.status) {
    case "VERIFIED":
      return { label: "Đã xác minh", tone: "success" };
    case "REJECTED":
      return { label: "Đã từ chối", tone: "danger" };
    case "PENDING":
      return v.reason ? { label: "Cần bổ sung", tone: "warning" } : { label: "Đang chờ", tone: "info" };
  }
}

/** Subjects as GS02 writes them; Lát 1 has one (r0a-scope). An unknown code is shown as it is. */
const SUBJECTS: Record<string, string> = { MATH8_ALGEBRA: "Toán 8, đại số" };
export const subjectName = (code: string) => SUBJECTS[code] ?? code;

/** The three results of AD04, with the frame's explanations. */
export const RESULTS: { value: DecisionResult; label: string; hint: string; done: string }[] = [
  { value: "VERIFIED", label: "Xác minh", hint: "Minh chứng đủ cho phạm vi ghi dưới đây.", done: "Xác minh" },
  { value: "NEEDS_INFO", label: "Yêu cầu bổ sung", hint: "Hồ sơ vẫn chờ; gia sư cần gửi thêm.", done: "Yêu cầu bổ sung" },
  { value: "REJECTED", label: "Từ chối", hint: "Minh chứng không đủ cho phạm vi xin xác minh.", done: "Từ chối" },
];

/** The "Đã ghi" line. A NEEDS_INFO record stays PENDING, so it does not leave the queue (agent's wording). */
export function recordedLine(result: DecisionResult, scope: string): string {
  const name = RESULTS.find((r) => r.value === result)?.done ?? result;
  return result === "NEEDS_INFO"
    ? `Đã ghi kết quả: ${name}, phạm vi ${scope}. Hồ sơ vẫn ở hàng chờ cho tới khi gia sư gửi thêm.`
    : `Đã ghi kết quả: ${name}, phạm vi ${scope}. Hồ sơ đã rời hàng chờ của bạn.`;
}

const MEDIA: Record<string, { name: string; extension: string }> = {
  "application/pdf": { name: "PDF", extension: "pdf" },
  "image/jpeg": { name: "Ảnh JPEG", extension: "jpg" },
  "image/png": { name: "Ảnh PNG", extension: "png" },
};
export const mediaOf = (type: string) => MEDIA[type] ?? { name: "Tệp", extension: "bin" };

/** "1,2 MB", "350 KB". */
export function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("vi-VN")} KB`;
}
