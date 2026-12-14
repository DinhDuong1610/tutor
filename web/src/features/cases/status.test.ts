import { describe, expect, it } from "vitest";
import {
  allowedTransitionsOf,
  caseCategoryLabel,
  caseDetailHref,
  caseFilterOf,
  caseListHref,
  caseQueueOf,
  caseStatusOf,
  defaultCaseQueue,
  defaultGrantUntilLocal,
  grantCapabilityLabel,
  grantRequestStatusOf,
  grantStatusOf,
  messageAudienceOf,
  shortCode,
  summaryOf,
  toVietnamDatetimeLocal,
  vietnamDatetimeLocalToIso,
} from "./status";

describe("AD06/AD07 support case status helpers", () => {
  it.each([
    ["NEW", "Mới", "info"],
    ["IN_PROGRESS", "Đang xử lý", "info"],
    ["WAITING_INFO", "Chờ bổ sung", "warning"],
    ["RESOLVED", "Đã giải quyết", "success"],
    ["CLOSED", "Đã đóng", "neutral"],
  ] as const)("maps case state %s to %s (%s)", (state, label, tone) => {
    expect(caseStatusOf(state)).toEqual({ label, tone });
  });

  it("reads queue and state filters from URL and defaults cleanly", () => {
    expect(caseQueueOf(undefined)).toBeNull();
    expect(caseQueueOf("ALL")).toBe("ALL");
    expect(caseQueueOf("UNASSIGNED")).toBe("UNASSIGNED");
    expect(caseQueueOf("ASSIGNED_TO_ME")).toBe("ASSIGNED_TO_ME");
    expect(caseQueueOf("MINE")).toBe("MINE");
    expect(caseQueueOf("OTHER")).toBeNull();

    expect(defaultCaseQueue(true)).toBe("ALL");
    expect(defaultCaseQueue(false)).toBe("ASSIGNED_TO_ME");

    expect(caseFilterOf(undefined)).toBeNull();
    expect(caseFilterOf("NEW")).toBe("NEW");
    expect(caseFilterOf("IN_PROGRESS")).toBe("IN_PROGRESS");
    expect(caseFilterOf("WAITING_INFO")).toBe("WAITING_INFO");
    expect(caseFilterOf("RESOLVED")).toBe("RESOLVED");
    expect(caseFilterOf("CLOSED")).toBe("CLOSED");
    expect(caseFilterOf("INVALID")).toBeNull();

    expect(
      caseListHref({
        queue: "ALL",
        state: "NEW",
        assigneeId: "11111111-1111-1111-1111-111111111111",
        cursor: "cur-2",
      }),
    ).toBe("/admin/cases?queue=ALL&state=NEW&assigneeId=11111111-1111-1111-1111-111111111111&cursor=cur-2");
    expect(caseDetailHref("abc", { msgCursor: "m1", grantCursor: "g1" })).toBe(
      "/admin/cases/abc?msgCursor=m1&grantCursor=g1",
    );
  });

  it("maps message audiences, grant request, and grant statuses including expiry and revocation", () => {
    expect(messageAudienceOf("REPORTER_AND_SUPPORT")).toEqual({ label: "Hiển thị với người báo", tone: "info" });
    expect(messageAudienceOf("INTERNAL_SUPPORT")).toEqual({ label: "Ghi chú nội bộ", tone: "warning" });

    expect(grantRequestStatusOf("PENDING")).toEqual({ label: "Chờ chấp thuận", tone: "info" });
    expect(grantRequestStatusOf("APPROVED")).toEqual({ label: "Đã chấp thuận", tone: "success" });
    expect(grantRequestStatusOf("REJECTED")).toEqual({ label: "Đã từ chối", tone: "danger" });
    expect(grantRequestStatusOf("CANCELLED")).toEqual({ label: "Đã hủy", tone: "neutral" });

    const now = Date.parse("2026-12-13T05:00:00Z");
    expect(grantStatusOf({ expiresAt: "2026-12-13T09:00:00Z", revokedAt: null }, now)).toEqual({
      label: "Đang hiệu lực",
      tone: "success",
    });
    expect(grantStatusOf({ expiresAt: "2026-12-13T04:59:00Z", revokedAt: null }, now)).toEqual({
      label: "Đã hết hạn",
      tone: "warning",
    });
    expect(grantStatusOf({ expiresAt: "2026-12-13T09:00:00Z", revokedAt: "2026-12-13T04:00:00Z" }, now)).toEqual({
      label: "Đã thu hồi",
      tone: "danger",
    });
  });

  it("returns allowed transitions matching V5 guard_support_transition", () => {
    expect(allowedTransitionsOf("NEW").map((o) => o.value)).toEqual(["IN_PROGRESS"]);
    expect(allowedTransitionsOf("IN_PROGRESS").map((o) => o.value)).toEqual(["WAITING_INFO", "RESOLVED"]);
    expect(allowedTransitionsOf("WAITING_INFO").map((o) => o.value)).toEqual(["IN_PROGRESS"]);
    expect(allowedTransitionsOf("RESOLVED").map((o) => o.value)).toEqual(["CLOSED", "IN_PROGRESS"]);
    expect(allowedTransitionsOf("CLOSED").map((o) => o.value)).toEqual(["IN_PROGRESS"]);
  });

  it("formats shortCode, summaries, and Asia/Ho_Chi_Minh datetime-local conversions", () => {
    expect(shortCode("11111111-2222-3333-4444-555555555555")).toBe("11111111");
    expect(summaryOf("  Một   hai\n  ba   bốn  ", 8)).toBe("Một hai…");
    expect(summaryOf("Ngắn gọn", 50)).toBe("Ngắn gọn");

    expect(toVietnamDatetimeLocal("2026-12-13T05:30:00.000Z")).toBe("2026-12-13T12:30");
    expect(vietnamDatetimeLocalToIso("2026-12-13T12:30")).toBe("2026-12-13T05:30:00.000Z");
    expect(vietnamDatetimeLocalToIso("2026-02-31T10:00")).toBeNull();
    expect(vietnamDatetimeLocalToIso("not-a-date")).toBeNull();

    const base = Date.parse("2026-12-13T05:00:00.000Z");
    expect(defaultGrantUntilLocal(24, base)).toBe("2026-12-14T11:59");
    expect(defaultGrantUntilLocal(4, base)).toBe("2026-12-13T16:00");
  });

  it("translates uppercase support case categories while keeping custom strings intact", () => {
    expect(caseCategoryLabel("CLASS")).toBe("Lớp học");
    expect(caseCategoryLabel("material")).toBe("Học liệu");
    expect(caseCategoryLabel("Kỹ thuật")).toBe("Kỹ thuật");
    expect(grantCapabilityLabel("VIEW_ORIGINAL")).toBe("Xem tài liệu gốc (tối đa 24 giờ, chỉ xem tại chỗ)");
  });
});
