import type { components } from "@tutorbridge/api-client";
import type { ChoiceOption } from "@/shared/ui/ChoiceGroup";
import type { IconName } from "@/shared/ui/Icon";
import type { SegmentTab } from "@/shared/ui/SegmentTabs";
import type { StatusTone } from "@/shared/ui/StatusLabel";

export type SupportCase = components["schemas"]["SupportCase"];
export type SupportCaseInput = components["schemas"]["SupportCaseInput"];
export type SupportCaseState = SupportCase["state"];
export type SupportMessage = components["schemas"]["SupportMessage"];
export type SupportMessageInput = components["schemas"]["SupportMessageInput"];
export type SupportGrantRequest = components["schemas"]["SupportGrantRequest"];
export type SupportGrantRequestView = components["schemas"]["SupportGrantRequestView"];
export type SupportGrantRequestState = SupportGrantRequest["state"];
export type SupportAccessGrant = components["schemas"]["SupportAccessGrant"];
export type ApproveSupportGrantInput = components["schemas"]["ApproveSupportGrantInput"];
export type RevokeSupportGrantInput = components["schemas"]["RevokeSupportGrantInput"];

export type SupportSectionTab = "cases" | "grants";
export type CaseFilterTab = "all" | "open" | "done";
export type GrantDurationChoice = "keep" | "1h" | "4h" | "12h";

export const SUPPORT_SECTION_TABS: readonly SegmentTab<SupportSectionTab>[] = [
  { key: "cases", label: "Vụ việc hỗ trợ" },
  { key: "grants", label: "Yêu cầu quyền học liệu" },
];

export const CASE_FILTER_TABS: readonly SegmentTab<CaseFilterTab>[] = [
  { key: "all", label: "Tất cả" },
  { key: "open", label: "Đang mở" },
  { key: "done", label: "Đã xong" },
];

export const CASE_STATE_LABELS: Record<
  SupportCaseState,
  { label: string; tone: StatusTone; icon: IconName }
> = {
  NEW: { label: "Mới", tone: "info", icon: "info" },
  IN_PROGRESS: { label: "Đang xử lý", tone: "info", icon: "schedule" },
  WAITING_INFO: { label: "Chờ bạn bổ sung", tone: "warning", icon: "warning" },
  RESOLVED: { label: "Đã giải quyết", tone: "success", icon: "check_circle" },
  CLOSED: { label: "Đã đóng", tone: "neutral", icon: "event" },
};

export const GRANT_REQUEST_STATE_LABELS: Record<
  SupportGrantRequestState,
  { label: string; tone: StatusTone; icon: IconName }
> = {
  PENDING: { label: "Chờ bạn duyệt", tone: "warning", icon: "schedule" },
  APPROVED: { label: "Đã cấp quyền tạm", tone: "success", icon: "check_circle" },
  REJECTED: { label: "Đã từ chối", tone: "neutral", icon: "close" },
  CANCELLED: { label: "Đã hủy", tone: "neutral", icon: "event" },
};

export const CASE_CATEGORY_OPTIONS: readonly ChoiceOption[] = [
  { value: "Học liệu sai nội dung", label: "Học liệu sai nội dung" },
  { value: "Tranh chấp buổi học", label: "Tranh chấp buổi học" },
  { value: "Tài khoản và quyền dữ liệu", label: "Tài khoản và quyền dữ liệu" },
  { value: "OTHER", label: "Khác" },
];

export const GRANT_DURATION_OPTIONS: readonly ChoiceOption[] = [
  { value: "keep", label: "Giữ hạn đề nghị (≤ 24 giờ)" },
  { value: "1h", label: "+1 giờ" },
  { value: "4h", label: "+4 giờ" },
  { value: "12h", label: "+12 giờ" },
];

export function shortSupportId(id: string): string {
  return id.slice(0, 8);
}

/** Legacy category codes are labels, never instructions or new product scope. */
export function supportCategoryLabel(category: string): string {
  const labels: Record<string, string> = { MATERIAL: "Học liệu", SCHEDULE: "Lịch học", ACCOUNT: "Tài khoản", PRIVACY: "Quyền dữ liệu", OTHER: "Khác" };
  return Object.hasOwn(labels, category)
    ? labels[category]
    : (/^[A-Z][A-Z0-9_]*$/.test(category) ? "Yêu cầu hỗ trợ" : category);
}

export function isOpenCaseState(state: SupportCaseState): boolean {
  return state === "NEW" || state === "IN_PROGRESS" || state === "WAITING_INFO";
}

export function matchesCaseFilter(state: SupportCaseState, filter: CaseFilterTab): boolean {
  if (filter === "all") return true;
  return filter === "open" ? isOpenCaseState(state) : !isOpenCaseState(state);
}

const HOUR_MS = 60 * 60 * 1000;
const MAX_GRANT_MS = 24 * HOUR_MS;

/**
 * Computes the temporary access expiry clamped strictly to `min(requestedUntil, now + 24h)` (INV-04, CR-006).
 * Returns null when `requestedUntil` is already at or before `now`.
 */
export function computeGrantExpiresAt(
  requestedUntilIso: string,
  choice: GrantDurationChoice,
  now: Date,
): string | null {
  const nowMs = now.getTime();
  const requestedMs = Date.parse(requestedUntilIso);
  const maxAllowedMs = Math.min(requestedMs, nowMs + MAX_GRANT_MS);
  if (Number.isNaN(maxAllowedMs) || maxAllowedMs <= nowMs) {
    return null;
  }
  const offsetHours =
    choice === "1h" ? 1 : choice === "4h" ? 4 : choice === "12h" ? 12 : 24;
  const targetMs = Math.min(maxAllowedMs, nowMs + offsetHours * HOUR_MS);
  return new Date(targetMs).toISOString().replace(".000Z", "Z");
}
