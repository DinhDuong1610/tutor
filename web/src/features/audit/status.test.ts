import { describe, expect, it } from "vitest";
import {
  auditHref,
  auditLocalFromInstant,
  eventTypeLabel,
  objectTypeLabel,
  outcomeStatusOf,
  parseAuditSearchParams,
} from "./status";

const ACTOR_ID = "11111111-1111-1111-1111-111111111111";
const OBJECT_ID = "22222222-2222-2222-2222-222222222222";

describe("AD10 audit helpers", () => {
  it("maps AuditRecord outcomes to Vietnamese StatusLabels", () => {
    expect(outcomeStatusOf("SUCCEEDED")).toEqual({ label: "Thành công", tone: "success" });
    expect(outcomeStatusOf("SUCCESS")).toEqual({ label: "Thành công", tone: "success" });
    expect(outcomeStatusOf("READ")).toEqual({ label: "Đã đọc", tone: "info" });
    expect(outcomeStatusOf("SUPERSEDED")).toEqual({ label: "Đã thay thế bởi bản mới", tone: "warning" });
    expect(outcomeStatusOf("BLOCKED_PENDING_PURGE")).toEqual({
      label: "Đã chặn truy cập chờ xóa",
      tone: "warning",
    });
    expect(outcomeStatusOf("DB_CONTENT:PURGED")).toEqual({ label: "Cơ sở dữ liệu nội dung: Đã xóa", tone: "success" });
    expect(outcomeStatusOf("RETRIEVAL_INDEX:FAILED")).toEqual({
      label: "Chỉ mục truy xuất và embedding: Thất bại",
      tone: "warning",
    });
    expect(outcomeStatusOf("DENIED")).toEqual({ label: "Bị từ chối", tone: "danger" });
    expect(outcomeStatusOf("FORBIDDEN")).toEqual({ label: "Bị từ chối", tone: "danger" });
    expect(outcomeStatusOf("FAILED")).toEqual({ label: "Thất bại", tone: "warning" });
    expect(outcomeStatusOf("CUSTOM_STATE")).toEqual({ label: "CUSTOM_STATE", tone: "neutral" });
  });

  it("translates backend audit eventType and objectType enums with unknown fallback", () => {
    expect(eventTypeLabel("ACCOUNT_LOCKED")).toBe("Khóa tài khoản");
    expect(eventTypeLabel("PRIVACY_MINIMAL_HOLD_RELEASED")).toBe("Giải phóng quyết định giữ tối thiểu");
    expect(eventTypeLabel("UNKNOWN_EVENT")).toBe("UNKNOWN_EVENT");

    expect(objectTypeLabel("SUPPORT_CASE")).toBe("Vụ việc hỗ trợ");
    expect(objectTypeLabel("PRIVACY_REQUEST")).toBe("Yêu cầu xóa dữ liệu");
    expect(objectTypeLabel("CUSTOM_OBJECT")).toBe("CUSTOM_OBJECT");
  });

  it("parses valid query filters and converts Vietnam local timestamps to ISO", () => {
    const parsed = parseAuditSearchParams({
      actorId: ACTOR_ID,
      objectId: OBJECT_ID,
      objectType: "SUPPORT_CASE",
      eventType: "CASE_RESOLVED",
      traceId: "trace-123",
      from: "2026-12-13T07:00",
      to: "2026-12-13T05:00:00Z",
      cursor: "cur-2",
    });

    expect(parsed).toEqual({
      ok: true,
      cursor: "cur-2",
      filters: {
        actorId: ACTOR_ID,
        objectId: OBJECT_ID,
        objectType: "SUPPORT_CASE",
        eventType: "CASE_RESOLVED",
        traceId: "trace-123",
        from: "2026-12-13T00:00:00.000Z",
        to: "2026-12-13T05:00:00.000Z",
      },
    });
    expect(auditLocalFromInstant("2026-12-13T00:00:00.000Z")).toBe("2026-12-13T07:00");
  });

  it("rejects malformed UUIDs or inverted time ranges", () => {
    expect(parseAuditSearchParams({ objectId: "not-a-uuid" })).toMatchObject({ ok: false });
    expect(parseAuditSearchParams({ actorId: "bad" })).toMatchObject({ ok: false });
    expect(
      parseAuditSearchParams({
        from: "2026-12-13T10:00:00Z",
        to: "2026-12-13T09:00:00Z",
      }),
    ).toMatchObject({ ok: false });
  });

  it("builds filter-preserving pagination hrefs", () => {
    const href = auditHref({ objectId: OBJECT_ID, eventType: "ACCOUNT_LOCKED" }, "next-1");
    expect(href).toBe(`/admin/audit?objectId=${OBJECT_ID}&eventType=ACCOUNT_LOCKED&cursor=next-1`);
    expect(auditHref({})).toBe("/admin/audit");
  });
});
