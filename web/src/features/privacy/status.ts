import type { components } from "@tutorbridge/api-client";
import { toVietnamDatetimeLocal, vietnamDatetimeLocalToIso } from "@/shared/lib/admin";
import { shortCode } from "@/shared/lib/short-code";
import type { StatusTone } from "@/shared/ui/status-label";

export { shortCode, toVietnamDatetimeLocal, vietnamDatetimeLocalToIso };

export type PrivacyRequest = components["schemas"]["PrivacyRequest"];
export type PrivacyRequestPage = components["schemas"]["PrivacyRequestPage"];
export type PrivacyStoreProgress = components["schemas"]["PrivacyStoreProgress"];
export type PrivacyHold = components["schemas"]["PrivacyHold"];
export type PrivacyHoldInput = components["schemas"]["PrivacyHoldInput"];
export type PrivacyRequestState = PrivacyRequest["state"];
export type PrivacyScope = PrivacyRequest["scope"];
export type PrivacyStore = PrivacyStoreProgress["store"];
export type PrivacyStoreState = PrivacyStoreProgress["state"];

export const MAX_HOLD_DAYS = 30;
export const MAX_HOLD_DAYS_MS = MAX_HOLD_DAYS * 24 * 60 * 60 * 1000;

export const PRIVACY_STATE_FILTERS = [
  { value: null, label: "Tất cả trạng thái" },
  { value: "BLOCKED_PENDING_PURGE", label: "Chờ xóa" },
  { value: "PURGING", label: "Đang xóa" },
  { value: "PARTIAL_FAILURE", label: "Lỗi một phần" },
  { value: "ACTIVE_STORES_PURGED", label: "Đã xóa kho hoạt động" },
  { value: "CLOSED", label: "Đã đóng" },
] as const;

export type PrivacyStateFilter = (typeof PRIVACY_STATE_FILTERS)[number]["value"];

export const PRIVACY_SCOPE_FILTERS = [
  { value: null, label: "Tất cả phạm vi" },
  { value: "ACCOUNT", label: "Tài khoản" },
  { value: "STUDENT", label: "Hồ sơ học sinh" },
  { value: "MATERIAL_VERSION", label: "Phiên bản học liệu" },
] as const;

export type PrivacyScopeFilter = (typeof PRIVACY_SCOPE_FILTERS)[number]["value"];

export function privacyStateFilterOf(raw: string | string[] | undefined): PrivacyStateFilter {
  switch (raw) {
    case "BLOCKED_PENDING_PURGE":
    case "PURGING":
    case "PARTIAL_FAILURE":
    case "ACTIVE_STORES_PURGED":
    case "CLOSED":
      return raw;
    default:
      return null;
  }
}

export function privacyScopeFilterOf(raw: string | string[] | undefined): PrivacyScopeFilter {
  switch (raw) {
    case "ACCOUNT":
    case "STUDENT":
    case "MATERIAL_VERSION":
      return raw;
    default:
      return null;
  }
}

export function privacyListHref({
  state,
  scope,
  cursor,
}: {
  state?: PrivacyStateFilter;
  scope?: PrivacyScopeFilter;
  cursor?: string;
}): string {
  const query = new URLSearchParams();
  if (state) query.set("state", state);
  if (scope) query.set("scope", scope);
  if (cursor) query.set("cursor", cursor);
  const qs = query.toString();
  return qs ? `/admin/privacy?${qs}` : "/admin/privacy";
}

export function privacyRequestStatusOf(state: PrivacyRequestState): { label: string; tone: StatusTone } {
  switch (state) {
    case "BLOCKED_PENDING_PURGE":
      return { label: "Đã chặn quyền · chờ xóa", tone: "info" };
    case "PURGING":
      return { label: "Đang xóa các kho", tone: "info" };
    case "PARTIAL_FAILURE":
      return { label: "Lỗi một phần kho", tone: "danger" };
    case "ACTIVE_STORES_PURGED":
      return { label: "Đã xóa kho hoạt động", tone: "success" };
    case "CLOSED":
      return { label: "Đã đóng", tone: "neutral" };
  }
}

export function privacyScopeLabel(scope: PrivacyScope): string {
  switch (scope) {
    case "ACCOUNT":
      return "Tài khoản";
    case "STUDENT":
      return "Hồ sơ học sinh";
    case "MATERIAL_VERSION":
      return "Phiên bản học liệu";
  }
}

export function privacyStoreLabel(store: PrivacyStore): string {
  switch (store) {
    case "DB_CONTENT":
      return "Cơ sở dữ liệu nội dung";
    case "OBJECTS_AND_VERSIONS":
      return "Kho tệp và phiên bản";
    case "SEGMENTS":
      return "Đoạn nguồn trích xuất";
    case "RETRIEVAL_INDEX":
      return "Chỉ mục truy xuất và embedding";
    case "CACHE":
      return "Bộ nhớ đệm";
    case "DERIVATIVES":
      return "Dẫn xuất và bài soạn";
  }
}

export function privacyStoreStatusOf(state: PrivacyStoreState): { label: string; tone: StatusTone } {
  switch (state) {
    case "PENDING":
      return { label: "Chờ xử lý", tone: "neutral" };
    case "RUNNING":
      return { label: "Đang xóa", tone: "info" };
    case "SUCCEEDED":
      return { label: "Đã xóa", tone: "success" };
    case "FAILED":
      return { label: "Lỗi khi xóa", tone: "danger" };
    case "HELD_MINIMAL":
      return { label: "Giữ tối thiểu", tone: "warning" };
  }
}

export function summarizeStores(stores: readonly PrivacyStoreProgress[]) {
  let succeeded = 0;
  let failed = 0;
  let held = 0;
  for (const s of stores) {
    if (s.state === "SUCCEEDED") succeeded += 1;
    else if (s.state === "FAILED") failed += 1;
    else if (s.state === "HELD_MINIMAL") held += 1;
  }
  return { total: stores.length, succeeded, failed, held };
}

export function isPrivacyHoldReleased(hold: Pick<PrivacyHold, "releasedAt">): boolean {
  return typeof hold.releasedAt === "string" && hold.releasedAt.trim().length > 0;
}

export function isPrivacyHoldOverdue(
  hold: Pick<PrivacyHold, "reviewAt" | "releasedAt">,
  nowMs = Date.now(),
): boolean {
  if (isPrivacyHoldReleased(hold)) return false;
  const reviewMs = Date.parse(hold.reviewAt);
  return !Number.isNaN(reviewMs) && reviewMs <= nowMs;
}

export function privacyHoldStatusOf(
  hold: Pick<PrivacyHold, "reviewAt" | "releasedAt">,
  nowMs = Date.now(),
): { label: string; tone: StatusTone } {
  if (isPrivacyHoldReleased(hold)) {
    return { label: "Đã giải phóng", tone: "neutral" };
  }
  if (isPrivacyHoldOverdue(hold, nowMs)) {
    return { label: "Quá hạn rà lại", tone: "warning" };
  }
  return { label: "Đang giữ tối thiểu", tone: "info" };
}

export function summarizeHolds(
  holds: readonly Pick<PrivacyHold, "reviewAt" | "releasedAt">[],
  nowMs = Date.now(),
) {
  let active = 0;
  let overdue = 0;
  let released = 0;
  for (const hold of holds) {
    if (isPrivacyHoldReleased(hold)) {
      released += 1;
    } else {
      active += 1;
      if (isPrivacyHoldOverdue(hold, nowMs)) overdue += 1;
    }
  }
  return { total: holds.length, active, overdue, released };
}

/**
 * Default local datetime string for a minimal-hold review date in days (1..30).
 * Subtracts 1 minute for 30 days to avoid clock skew exceeding the strict <= 30 day check (BR08).
 */
export function defaultHoldReviewLocal(days: number, nowMs = Date.now()): string {
  const clamped = Math.min(MAX_HOLD_DAYS, Math.max(1, days));
  const deltaMs = clamped === MAX_HOLD_DAYS ? MAX_HOLD_DAYS_MS - 60_000 : clamped * 24 * 60 * 60 * 1000;
  return toVietnamDatetimeLocal(nowMs + deltaMs);
}
