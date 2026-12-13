import type { components } from "@tutorbridge/api-client";
import type { IconName } from "@/shared/ui/Icon";
import type { StatusTone } from "@/shared/ui/StatusLabel";

export type PrivacyRequest = components["schemas"]["PrivacyRequest"];
export type PrivacyRequestInput = components["schemas"]["PrivacyRequestInput"];
export type PrivacyRequestScope = PrivacyRequest["scope"];
export type PrivacyRequestState = PrivacyRequest["state"];
export type PrivacyStoreProgress = components["schemas"]["PrivacyStoreProgress"];
export type PrivacyStore = PrivacyStoreProgress["store"];
export type PrivacyStoreState = PrivacyStoreProgress["state"];
export type PrivacyHold = components["schemas"]["PrivacyHold"];
export type ReauthInput = components["schemas"]["ReauthInput"];
export type ReauthResult = components["schemas"]["ReauthResult"];

export const PRIVACY_STATE_LABELS: Record<
  PrivacyRequestState,
  { label: string; tone: StatusTone; icon: IconName }
> = {
  BLOCKED_PENDING_PURGE: { label: "Đã chặn quyền · chờ xóa", tone: "info", icon: "schedule" },
  PURGING: { label: "Đang xóa các kho", tone: "info", icon: "progress_activity" },
  PARTIAL_FAILURE: { label: "Lỗi ở một số kho", tone: "warning", icon: "warning" },
  ACTIVE_STORES_PURGED: { label: "Đã xóa kho hoạt động", tone: "success", icon: "check_circle" },
  CLOSED: { label: "Đã đóng hoàn tất", tone: "success", icon: "check_circle" },
};

export const PRIVACY_SCOPE_LABELS: Record<PrivacyRequestScope, string> = {
  ACCOUNT: "Tài khoản của bạn",
  STUDENT: "Hồ sơ con",
  MATERIAL_VERSION: "Phiên bản học liệu",
};

export const PRIVACY_STORE_LABELS: Record<PrivacyStore, string> = {
  DB_CONTENT: "Cơ sở dữ liệu nội dung",
  OBJECTS_AND_VERSIONS: "Kho tệp gốc và phiên bản",
  SEGMENTS: "Đoạn văn bản đã trích xuất",
  RETRIEVAL_INDEX: "Chỉ mục tìm kiếm và embedding",
  CACHE: "Bộ nhớ đệm",
  DERIVATIVES: "Nội dung dẫn xuất và bài soạn",
};

export const PRIVACY_STORE_STATE_LABELS: Record<
  PrivacyStoreState,
  { label: string; tone: StatusTone; icon: IconName }
> = {
  PENDING: { label: "Chờ xử lý", tone: "neutral", icon: "schedule" },
  RUNNING: { label: "Đang xóa", tone: "info", icon: "progress_activity" },
  SUCCEEDED: { label: "Đã xóa", tone: "success", icon: "check_circle" },
  FAILED: { label: "Chưa xóa được", tone: "danger", icon: "error" },
  HELD_MINIMAL: { label: "Giữ tối thiểu theo tranh chấp", tone: "warning", icon: "warning" },
};

export function shortPrivacyId(id: string): string {
  return id.slice(0, 8);
}

/**
 * INV-62: A privacy deletion request is only complete when every active store succeeded or is
 * legitimately held minimal and the request state reached ACTIVE_STORES_PURGED or CLOSED.
 */
export function countPurgedStores(stores: readonly PrivacyStoreProgress[]): number {
  return stores.filter((s) => s.state === "SUCCEEDED").length;
}
