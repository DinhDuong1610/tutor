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

export function outcomeStatusOf(outcome: string): { label: string; tone: StatusTone } {
  const normalized = outcome.trim().toUpperCase();
  if (normalized === "SUCCEEDED" || normalized === "SUCCESS") {
    return { label: "Thành công", tone: "success" };
  }
  if (normalized === "DENIED" || normalized === "FORBIDDEN") {
    return { label: "Bị từ chối", tone: "danger" };
  }
  if (normalized === "FAILED" || normalized === "ERROR") {
    return { label: "Thất bại", tone: "warning" };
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
    return { ok: false, message: "Mã người thực hiện (actorId) chưa đúng định dạng UUID.", filters: partial };
  }
  if (objectId && !UUID_RE.test(objectId)) {
    return { ok: false, message: "Mã đối tượng (objectId) chưa đúng định dạng UUID.", filters: partial };
  }
  if (objectType.length > 100 || eventType.length > 100 || traceId.length > 100) {
    return { ok: false, message: "Giá trị lọc loại đối tượng, thao tác và mã truy vết tối đa 100 ký tự.", filters: partial };
  }

  let fromIso: string | undefined;
  if (fromRaw) {
    const parsed = parseAuditInstant(fromRaw);
    if (!parsed) {
      return { ok: false, message: "Thời điểm bắt đầu (from) chưa đúng định dạng.", filters: partial };
    }
    fromIso = parsed;
    partial.from = parsed;
  }

  let toIso: string | undefined;
  if (toRaw) {
    const parsed = parseAuditInstant(toRaw);
    if (!parsed) {
      return { ok: false, message: "Thời điểm kết thúc (to) chưa đúng định dạng.", filters: partial };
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
