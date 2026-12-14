import type { components } from "@tutorbridge/api-client";
import { toVietnamDatetimeLocal, UUID_RE, vietnamDatetimeLocalToIso } from "@/shared/lib/admin";
import type { StatusTone } from "@/shared/ui/status-label";

export type AuditRecord = components["schemas"]["AuditRecord"];
export type AuditPage = components["schemas"]["AuditPage"];

export type AuditFilterQuery = {
  actorId?: string;
  objectType?: string;
  objectId?: string;
  eventType?: string;
  traceId?: string;
  from?: string;
  to?: string;
};

export type AuditSearchInput = Partial<Record<keyof AuditFilterQuery | "cursor", string | string[] | undefined>>;

const AUDIT_EVENT_LABELS: Record<string, string> = {
  MATCHING_AI_UNAVAILABLE: "Gợi ý ghép lớp không dùng được AI",
  MATCHING_FALLBACK_USED: "Dùng đối sánh dự phòng",
  VERIFICATION_SUPERSEDED: "Hồ sơ xác minh có phiên bản mới thay thế",
  VERIFICATION_DECIDED: "Ghi kết quả thẩm định hồ sơ gia sư",
  MATERIAL_GRANTED: "Cấp quyền truy cập học liệu",
  MATERIAL_REVOKED: "Thu hồi học liệu",
  MATERIAL_GRANT_REVOKED: "Thu hồi quyền truy cập học liệu",
  AI_POLICY_UPDATED: "Cập nhật chính sách AI",
  AUDIT_LOG_READ: "Xem nhật ký kiểm toán",
  PRIVACY_REQUEST_CREATED: "Tiếp nhận yêu cầu thu hồi và xóa dữ liệu",
  PRIVACY_MINIMAL_HOLD_CREATED: "Đặt quyết định giữ tối thiểu",
  PRIVACY_MINIMAL_HOLD_RELEASED: "Giải phóng quyết định giữ tối thiểu",
  PRIVACY_LEASE_EXPIRED: "Hết hạn xử lý tạm dữ liệu riêng tư",
  PRIVACY_HOLD_REVIEW_UNDELIVERABLE: "Không gửi được thông báo rà lại giữ tối thiểu",
  PRIVACY_STORE_PROCESSED: "Xử lý xóa dữ liệu trên kho lưu trữ",
  PRIVACY_REQUEST_CLOSED: "Đóng yêu cầu thu hồi và xóa dữ liệu",
  PRIVACY_REQUEST_READ: "Xem chi tiết yêu cầu xóa dữ liệu",
  PRIVACY_REQUESTS_READ: "Xem danh sách yêu cầu xóa dữ liệu",
  PRIVACY_STORES_RETRIED: "Thử lại xóa kho dữ liệu bị lỗi",
  SUPPORT_ACCOUNT_READ: "Tra cứu tài khoản liên quan hỗ trợ",
  ACCOUNT_LOCKED: "Khóa tài khoản",
  ACCOUNT_UNLOCKED: "Mở khóa tài khoản",
  SUPPORT_ACCESS_REQUESTED: "Xin cấp quyền tạm đọc học liệu",
  SUPPORT_PENDING_REQUESTS_READ: "Xem danh sách yêu cầu quyền tạm chờ duyệt",
  SUPPORT_REQUEST_READ: "Xem chi tiết yêu cầu quyền tạm",
  SUPPORT_REQUESTS_READ: "Xem danh sách yêu cầu quyền tạm",
  SUPPORT_GRANT_READ: "Xem thông tin quyền truy cập tạm",
  SUPPORT_ACCESS_APPROVED: "Chấp thuận quyền tạm đọc học liệu",
  SUPPORT_ACCESS_REJECTED: "Từ chối quyền tạm đọc học liệu",
  SUPPORT_ACCESS_CANCELLED: "Hủy yêu cầu quyền tạm đọc học liệu",
  SUPPORT_ACCESS_REVOKED: "Thu hồi quyền tạm đọc học liệu",
  SUPPORT_GRANT_EXPIRED: "Hết hạn quyền tạm đọc học liệu",
  SUPPORT_ORIGINAL_READ: "Mở xem tài liệu gốc theo quyền tạm",
  SUPPORT_CASE_ASSIGNED: "Phân công xử lý vụ việc hỗ trợ",
  SUPPORT_CASE_TRANSITIONED: "Chuyển trạng thái vụ việc hỗ trợ",
};

export const AUDIT_EVENT_OPTIONS = Object.entries(AUDIT_EVENT_LABELS).map(([value, label]) => ({ value, label }));

const AUDIT_OBJECT_LABELS: Record<string, string> = {
  MATCHING_RUN: "Lượt đối sánh gia sư",
  TUTOR_VERIFICATION: "Hồ sơ xác minh gia sư",
  MATERIAL_VERSION: "Phiên bản học liệu",
  AI_POLICY: "Chính sách AI",
  AUDIT_LOG: "Nhật ký kiểm toán",
  PRIVACY_REQUEST: "Yêu cầu xóa dữ liệu",
  ACCOUNT: "Tài khoản",
  SUPPORT_ACCOUNT: "Tài khoản liên quan hỗ trợ",
  SUPPORT_GRANT_REQUEST: "Yêu cầu quyền tạm",
  SUPPORT_GRANT: "Quyền truy cập tạm",
  SUPPORT_CASE: "Vụ việc hỗ trợ",
};

export const AUDIT_OBJECT_OPTIONS = Object.entries(AUDIT_OBJECT_LABELS).map(([value, label]) => ({ value, label }));

const PRIVACY_STORE_LABELS: Record<string, string> = {
  DB_CONTENT: "Cơ sở dữ liệu nội dung",
  OBJECT_STORAGE: "Kho tệp và phiên bản",
  SOURCE_CHUNKS: "Đoạn nguồn trích xuất",
  RETRIEVAL_INDEX: "Chỉ mục truy xuất và embedding",
  CACHE: "Bộ nhớ đệm",
  DERIVATIONS: "Dẫn xuất và bài soạn",
};

const OUTCOME_STATUS_MAP: Record<string, { label: string; tone: StatusTone }> = {
  SUCCEEDED: { label: "Thành công", tone: "success" },
  SUCCESS: { label: "Thành công", tone: "success" },
  COMPLETED: { label: "Hoàn tất", tone: "success" },
  VERIFIED: { label: "Đã xác minh", tone: "success" },
  APPROVED: { label: "Đã chấp thuận", tone: "success" },
  ACTIVE: { label: "Đang hoạt động", tone: "success" },
  RESOLVED: { label: "Đã giải quyết", tone: "success" },
  RELEASED: { label: "Đã giải phóng", tone: "success" },
  CLOSED: { label: "Đã đóng", tone: "success" },
  VIEW_ORIGINAL: { label: "Đã xem tài liệu gốc", tone: "success" },
  PURGED: { label: "Đã xóa", tone: "success" },
  DELETED: { label: "Đã xóa", tone: "success" },
  READ: { label: "Đã đọc", tone: "info" },
  QUEUED: { label: "Đang xếp hàng", tone: "info" },
  ASSIGNED: { label: "Đã phân công", tone: "info" },
  IN_PROGRESS: { label: "Đang xử lý", tone: "info" },
  HELD_MINIMAL: { label: "Giữ tối thiểu", tone: "info" },
  MINIMAL_HOLD: { label: "Giữ tối thiểu", tone: "info" },
  WAITING_INFO: { label: "Chờ bổ sung", tone: "warning" },
  NEEDS_INFO: { label: "Cần bổ sung thông tin", tone: "warning" },
  SUPERSEDED: { label: "Đã thay thế bởi bản mới", tone: "warning" },
  BLOCKED_PENDING_PURGE: { label: "Đã chặn truy cập chờ xóa", tone: "warning" },
  RETRY_REQUIRED: { label: "Cần thử lại", tone: "warning" },
  NO_RECIPIENT: { label: "Không có người nhận", tone: "warning" },
  CANCELLED: { label: "Đã hủy", tone: "warning" },
  LOCKED: { label: "Đã khóa", tone: "warning" },
  FAILED: { label: "Thất bại", tone: "warning" },
  ERROR: { label: "Thất bại", tone: "warning" },
  DENIED: { label: "Bị từ chối", tone: "danger" },
  FORBIDDEN: { label: "Bị từ chối", tone: "danger" },
  REJECTED: { label: "Bị từ chối", tone: "danger" },
  REVOKED: { label: "Đã thu hồi", tone: "danger" },
};

export function eventTypeLabel(eventType: string): string {
  const normalized = eventType.trim().toUpperCase();
  return AUDIT_EVENT_LABELS[normalized] ?? eventType;
}

export function objectTypeLabel(objectType: string): string {
  const normalized = objectType.trim().toUpperCase();
  return AUDIT_OBJECT_LABELS[normalized] ?? objectType;
}

export function outcomeStatusOf(outcome: string): { label: string; tone: StatusTone } {
  const normalized = outcome.trim().toUpperCase();
  const mapped = OUTCOME_STATUS_MAP[normalized];
  if (mapped) return mapped;

  const storeColonIdx = normalized.indexOf(":");
  if (storeColonIdx > 0) {
    const storeCode = normalized.slice(0, storeColonIdx);
    const storeState = normalized.slice(storeColonIdx + 1);
    const storeName = PRIVACY_STORE_LABELS[storeCode];
    const stateMapped = OUTCOME_STATUS_MAP[storeState];
    if (storeName && stateMapped) {
      return { label: `${storeName}: ${stateMapped.label}`, tone: stateMapped.tone };
    }
  }

  return { label: outcome, tone: "neutral" };
}

function singleParam(raw: string | string[] | undefined): string {
  return typeof raw === "string" ? raw.trim() : "";
}

/** Parses an ISO-8601 instant or an Asia/Ho_Chi_Minh `YYYY-MM-DDTHH:mm` value into a UTC ISO instant. */
export function parseAuditInstant(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return vietnamDatetimeLocalToIso(trimmed);
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

export function auditLocalFromInstant(instant?: string): string {
  if (!instant) return "";
  try {
    return toVietnamDatetimeLocal(instant);
  } catch {
    return "";
  }
}

export function parseAuditSearchParams(
  input: AuditSearchInput,
): { ok: true; filters: AuditFilterQuery; cursor?: string } | { ok: false; message: string; filters: AuditFilterQuery } {
  const actorId = singleParam(input.actorId);
  const objectId = singleParam(input.objectId);
  const objectType = singleParam(input.objectType);
  const eventType = singleParam(input.eventType);
  const traceId = singleParam(input.traceId);
  const fromRaw = singleParam(input.from);
  const toRaw = singleParam(input.to);
  const cursor = singleParam(input.cursor) || undefined;

  const partial: AuditFilterQuery = {
    ...(UUID_RE.test(actorId) ? { actorId } : {}),
    ...(UUID_RE.test(objectId) ? { objectId } : {}),
    ...(objectType ? { objectType: objectType.slice(0, 100) } : {}),
    ...(eventType ? { eventType: eventType.slice(0, 100) } : {}),
    ...(traceId ? { traceId: traceId.slice(0, 100) } : {}),
  };

  if (actorId && !UUID_RE.test(actorId)) {
    return { ok: false, message: "Mã người thực hiện chưa đúng định dạng UUID.", filters: partial };
  }
  if (objectId && !UUID_RE.test(objectId)) {
    return { ok: false, message: "Mã đối tượng chưa đúng định dạng UUID.", filters: partial };
  }
  if (objectType.length > 100 || eventType.length > 100 || traceId.length > 100) {
    return { ok: false, message: "Giá trị lọc loại đối tượng, thao tác và mã truy vết tối đa 100 ký tự.", filters: partial };
  }

  let fromIso: string | undefined;
  if (fromRaw) {
    const parsed = parseAuditInstant(fromRaw);
    if (!parsed) {
      return { ok: false, message: "Thời điểm bắt đầu chưa đúng định dạng.", filters: partial };
    }
    fromIso = parsed;
    partial.from = parsed;
  }

  let toIso: string | undefined;
  if (toRaw) {
    const parsed = parseAuditInstant(toRaw);
    if (!parsed) {
      return { ok: false, message: "Thời điểm kết thúc chưa đúng định dạng.", filters: partial };
    }
    toIso = parsed;
    partial.to = parsed;
  }

  if (fromIso && toIso && Date.parse(fromIso) > Date.parse(toIso)) {
    return { ok: false, message: "Thời điểm bắt đầu không được sau thời điểm kết thúc.", filters: partial };
  }

  return { ok: true, filters: partial, cursor };
}

export function hasActiveAuditFilters(filters: AuditFilterQuery): boolean {
  return Boolean(
    filters.actorId ||
      filters.objectType ||
      filters.objectId ||
      filters.eventType ||
      filters.traceId ||
      filters.from ||
      filters.to,
  );
}

export function auditHref(filters: AuditFilterQuery, cursor?: string): string {
  const query = new URLSearchParams();
  if (filters.actorId) query.set("actorId", filters.actorId);
  if (filters.objectType) query.set("objectType", filters.objectType);
  if (filters.objectId) query.set("objectId", filters.objectId);
  if (filters.eventType) query.set("eventType", filters.eventType);
  if (filters.traceId) query.set("traceId", filters.traceId);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  if (cursor) query.set("cursor", cursor);
  const qs = query.toString();
  return qs ? `/admin/audit?${qs}` : "/admin/audit";
}
