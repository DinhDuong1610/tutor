import type { components } from "@tutorbridge/api-client";
import { toVietnamDatetimeLocal, vietnamDatetimeLocalToIso } from "@/shared/lib/admin";
import { shortCode } from "@/shared/lib/short-code";
import type { StatusTone } from "@/shared/ui/status-label";

export { shortCode, toVietnamDatetimeLocal, vietnamDatetimeLocalToIso };

export type SupportCase = components["schemas"]["SupportCase"];
export type SupportMessage = components["schemas"]["SupportMessage"];
export type SupportGrantRequest = components["schemas"]["SupportGrantRequest"];
export type SupportAccessGrant = components["schemas"]["SupportAccessGrant"];
export type SupportGrantRequestView = components["schemas"]["SupportGrantRequestView"];
export type SupportStaff = components["schemas"]["SupportStaff"];
export type MinimalReceipt = components["schemas"]["MinimalReceipt"];
export type CaseState = SupportCase["state"];
export type CaseTransitionState = components["schemas"]["CaseTransitionInput"]["state"];
export type GrantRequestState = SupportGrantRequest["state"];
export type MessageAudience = SupportMessage["audience"];
export type CaseQueue = "MINE" | "ASSIGNED_TO_ME" | "UNASSIGNED" | "ALL";

export const MAX_GRANT_HOURS_MS = 24 * 60 * 60 * 1000;

export const CASE_QUEUES = [
  { value: "ALL", label: "Tất cả vụ việc", managerOnly: true },
  { value: "UNASSIGNED", label: "Chưa phân công", managerOnly: true },
  { value: "ASSIGNED_TO_ME", label: "Được giao cho tôi", managerOnly: false },
  { value: "MINE", label: "Tôi đã tạo", managerOnly: false },
] as const;

/** Status filters shown on AD06, forwarded to listOwnOrAssignedCases query `state`. */
export const CASE_FILTERS = [
  { value: null, label: "Tất cả" },
  { value: "NEW", label: "Mới" },
  { value: "IN_PROGRESS", label: "Đang xử lý" },
  { value: "WAITING_INFO", label: "Chờ bổ sung" },
  { value: "RESOLVED", label: "Đã giải quyết" },
  { value: "CLOSED", label: "Đã đóng" },
] as const;

export type CaseStateFilter = (typeof CASE_FILTERS)[number]["value"];

/** Reads `?queue=` from URL; returns null when absent or unrecognized. */
export function caseQueueOf(raw: string | string[] | undefined): CaseQueue | null {
  switch (raw) {
    case "MINE":
    case "ASSIGNED_TO_ME":
    case "UNASSIGNED":
    case "ALL":
      return raw;
    default:
      return null;
  }
}

export function defaultCaseQueue(canManageSupport: boolean): CaseQueue {
  return canManageSupport ? "ALL" : "ASSIGNED_TO_ME";
}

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

export function caseListHref({
  queue,
  state,
  assigneeId,
  cursor,
}: {
  queue?: CaseQueue | null;
  state?: CaseStateFilter;
  assigneeId?: string;
  cursor?: string;
}): string {
  const query = new URLSearchParams();
  if (queue) query.set("queue", queue);
  if (state) query.set("state", state);
  if (assigneeId) query.set("assigneeId", assigneeId);
  if (cursor) query.set("cursor", cursor);
  const qs = query.toString();
  return qs ? `/admin/cases?${qs}` : "/admin/cases";
}

export function caseDetailHref(
  caseId: string,
  { msgCursor, grantCursor }: { msgCursor?: string; grantCursor?: string } = {},
): string {
  const query = new URLSearchParams();
  if (msgCursor) query.set("msgCursor", msgCursor);
  if (grantCursor) query.set("grantCursor", grantCursor);
  const qs = query.toString();
  return qs ? `/admin/cases/${caseId}?${qs}` : `/admin/cases/${caseId}`;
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

const CASE_CATEGORY_LABELS: Record<string, string> = {
  CLASS: "Lớp học",
  SESSION: "Buổi học",
  SCHEDULE: "Lịch học",
  MATERIAL: "Học liệu",
  CONTENT: "Nội dung",
  ACCOUNT: "Tài khoản",
  VERIFICATION: "Xác minh hồ sơ",
  PRIVACY: "Quyền riêng tư",
  TECHNICAL: "Kỹ thuật",
  GENERAL: "Hỗ trợ chung",
  OTHER: "Khác",
};

export function caseCategoryLabel(category: string): string {
  const normalized = category.trim().toUpperCase();
  return CASE_CATEGORY_LABELS[normalized] ?? category;
}

export function messageAudienceOf(audience: MessageAudience): { label: string; tone: StatusTone } {
  return audience === "INTERNAL_SUPPORT"
    ? { label: "Ghi chú nội bộ", tone: "warning" }
    : { label: "Hiển thị với người báo", tone: "info" };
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

export function isGrantActive(
  grant: Pick<SupportAccessGrant, "expiresAt" | "revokedAt">,
  nowMs = Date.now(),
): boolean {
  if (grant.revokedAt !== null) return false;
  const expiresMs = Date.parse(grant.expiresAt);
  return !Number.isNaN(expiresMs) && expiresMs > nowMs;
}

export function grantStatusOf(
  grant: Pick<SupportAccessGrant, "expiresAt" | "revokedAt">,
  nowMs = Date.now(),
): { label: string; tone: StatusTone } {
  if (grant.revokedAt !== null) {
    return { label: "Đã thu hồi", tone: "danger" };
  }
  if (!isGrantActive(grant, nowMs)) {
    return { label: "Đã hết hạn", tone: "warning" };
  }
  return { label: "Đang hiệu lực", tone: "success" };
}

export function grantCapabilityLabel(capability: string): string {
  switch (capability) {
    case "VIEW_ORIGINAL":
      return "Xem tài liệu gốc (tối đa 24 giờ, chỉ xem tại chỗ)";
    default:
      return capability;
  }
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

/**
 * Default local datetime string for a temporary grant duration in hours (1..24).
 * For 24 hours, subtracts one minute to avoid violating the strict 24h DB check due to client/server clock skew.
 */
export function defaultGrantUntilLocal(hours: number, nowMs = Date.now()): string {
  const clamped = Math.min(24, Math.max(1, hours));
  const deltaMs = clamped === 24 ? MAX_GRANT_HOURS_MS - 60_000 : clamped * 60 * 60 * 1000;
  return toVietnamDatetimeLocal(nowMs + deltaMs);
}
