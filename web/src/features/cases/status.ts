import type { components } from "@tutorbridge/api-client";
import { shortCode } from "@/shared/lib/short-code";
import type { StatusTone } from "@/shared/ui/status-label";

export { shortCode };

export type SupportCase = components["schemas"]["SupportCase"];
export type SupportMessage = components["schemas"]["SupportMessage"];
export type SupportGrantRequest = components["schemas"]["SupportGrantRequest"];
export type SupportAccessGrant = components["schemas"]["SupportAccessGrant"];
export type MinimalReceipt = components["schemas"]["MinimalReceipt"];
export type CaseState = SupportCase["state"];
export type CaseTransitionState = components["schemas"]["CaseTransitionInput"]["state"];
export type GrantRequestState = SupportGrantRequest["state"];

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
export const MAX_GRANT_HOURS_MS = 24 * 60 * 60 * 1000;

/** Status filters shown on AD06; "Tất cả" is the default because listOwnOrAssignedCases has no server filter yet. */
export const CASE_FILTERS = [
  { value: null, label: "Tất cả" },
  { value: "NEW", label: "Mới" },
  { value: "IN_PROGRESS", label: "Đang xử lý" },
  { value: "WAITING_INFO", label: "Chờ bổ sung" },
  { value: "RESOLVED", label: "Đã giải quyết" },
  { value: "CLOSED", label: "Đã đóng" },
] as const;

export type CaseStateFilter = (typeof CASE_FILTERS)[number]["value"];

/** Reads `?state=` from URL; anything unknown defaults to null ("Tất cả"). */
export function caseFilterOf(raw: string | string[] | undefined): CaseStateFilter {
  switch (raw) {
    case "NEW":
    case "IN_PROGRESS":
    case "WAITING_INFO":
    case "RESOLVED":
    case "CLOSED":
      return raw;
    default:
      return null;
  }
}

export function caseStatusOf(state: CaseState): { label: string; tone: StatusTone } {
  switch (state) {
    case "NEW":
      return { label: "Mới", tone: "info" };
    case "IN_PROGRESS":
      return { label: "Đang xử lý", tone: "info" };
    case "WAITING_INFO":
      return { label: "Chờ bổ sung", tone: "warning" };
    case "RESOLVED":
      return { label: "Đã giải quyết", tone: "success" };
    case "CLOSED":
      return { label: "Đã đóng", tone: "neutral" };
  }
}

export function grantRequestStatusOf(state: GrantRequestState): { label: string; tone: StatusTone } {
  switch (state) {
    case "PENDING":
      return { label: "Chờ chấp thuận", tone: "info" };
    case "APPROVED":
      return { label: "Đã chấp thuận", tone: "success" };
    case "REJECTED":
      return { label: "Đã từ chối", tone: "danger" };
    case "CANCELLED":
      return { label: "Đã hủy", tone: "neutral" };
  }
}

export function grantStatusOf(
  grant: Pick<SupportAccessGrant, "expiresAt" | "revokedAt">,
  nowMs = Date.now(),
): { label: string; tone: StatusTone } {
  if (grant.revokedAt !== null) {
    return { label: "Đã thu hồi", tone: "danger" };
  }
  const expiresMs = new Date(grant.expiresAt).getTime();
  if (Number.isNaN(expiresMs) || expiresMs <= nowMs) {
    return { label: "Đã hết hạn", tone: "warning" };
  }
  return { label: "Đang hiệu lực", tone: "success" };
}

export type TransitionOption = {
  value: CaseTransitionState;
  label: string;
  hint: string;
};

/** Valid transitions per V5 guard_support_transition and docs/design/f06-ho-tro-thu-hoi-xoa.md. */
export function allowedTransitionsOf(state: CaseState): readonly TransitionOption[] {
  switch (state) {
    case "NEW":
      return [
        {
          value: "IN_PROGRESS",
          label: "Tiếp nhận xử lý",
          hint: "Bắt đầu xử lý vụ việc (yêu cầu đã phân công người xử lý).",
        },
      ];
    case "IN_PROGRESS":
      return [
        {
          value: "WAITING_INFO",
          label: "Chờ bổ sung thông tin",
          hint: "Yêu cầu người báo cung cấp thêm dữ liệu cần thiết.",
        },
        {
          value: "RESOLVED",
          label: "Đã giải quyết",
          hint: "Ghi kết quả xử lý và lý do để thông báo cho người báo.",
        },
      ];
    case "WAITING_INFO":
      return [
        {
          value: "IN_PROGRESS",
          label: "Tiếp tục xử lý",
          hint: "Chuyển lại sang đang xử lý sau khi có phản hồi mới.",
        },
      ];
    case "RESOLVED":
      return [
        {
          value: "CLOSED",
          label: "Đóng vụ việc",
          hint: "Khép lại vụ việc đã giải quyết.",
        },
        {
          value: "IN_PROGRESS",
          label: "Mở lại vụ việc",
          hint: "Giữ nguyên lịch sử và kết quả cũ để tiếp tục xử lý.",
        },
      ];
    case "CLOSED":
      return [
        {
          value: "IN_PROGRESS",
          label: "Mở lại vụ việc",
          hint: "Giữ nguyên lịch sử xử lý và mở lại khi cần tiếp tục.",
        },
      ];
  }
}

/** Summarizes long descriptions for AD06 table cells; full text appears in AD07. */
export function summaryOf(text: string, maxLength = 120): string {
  const compact = text.trim().replace(/\s+/g, " ");
  if (compact.length <= maxLength) return compact;
  return `${compact.slice(0, maxLength - 1).trimEnd()}…`;
}

/** Formats an instant into `YYYY-MM-DDTHH:mm` in fixed Asia/Ho_Chi_Minh (+07:00) for `<input type="datetime-local">`. */
export function toVietnamDatetimeLocal(instant: string | number | Date): string {
  const date = typeof instant === "string" || typeof instant === "number" ? new Date(instant) : instant;
  const time = date.getTime();
  if (Number.isNaN(time)) throw new RangeError(`Invalid instant: ${String(instant)}`);
  const local = new Date(time + VIETNAM_OFFSET_MS);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${local.getUTCFullYear()}-${two(local.getUTCMonth() + 1)}-${two(local.getUTCDate())}T${two(local.getUTCHours())}:${two(local.getUTCMinutes())}`;
}

/** Converts a `YYYY-MM-DDTHH:mm` Asia/Ho_Chi_Minh value to a UTC ISO string, or null if malformed. */
export function vietnamDatetimeLocalToIso(localValue: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localValue.trim());
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  const date = new Date(`${y}-${m}-${d}T${hh}:${mm}:00+07:00`);
  if (Number.isNaN(date.getTime())) return null;
  // Guard against rolled-over calendar dates such as 2026-02-31.
  if (toVietnamDatetimeLocal(date) !== `${y}-${m}-${d}T${hh}:${mm}`) return null;
  return date.toISOString();
}

/**
 * Default local datetime string for a temporary grant duration in hours (1..24).
 * For 24 hours, subtracts one minute to avoid violating the strict 24h DB check due to client/server clock skew.
 */
export function defaultGrantUntilLocal(hours: number, nowMs = Date.now()): string {
  const clamped = Math.min(24, Math.max(1, hours));
  const deltaMs = clamped === 24 ? MAX_GRANT_HOURS_MS - 60_000 : clamped * 60 * 60 * 1000;
  return toVietnamDatetimeLocal(nowMs + deltaMs);
}
