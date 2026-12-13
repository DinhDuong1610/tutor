import { describe, expect, it } from "vitest";
import {
  defaultHoldReviewLocal,
  isPrivacyHoldOverdue,
  isPrivacyHoldReleased,
  privacyHoldStatusOf,
  privacyListHref,
  privacyRequestStatusOf,
  privacyScopeFilterOf,
  privacyScopeLabel,
  privacyStateFilterOf,
  privacyStoreLabel,
  privacyStoreStatusOf,
  summarizeHolds,
  summarizeStores,
  vietnamDatetimeLocalToIso,
} from "./status";

describe("AD09 privacy status helpers", () => {
  it("parses state and scope filters and builds queue URLs", () => {
    expect(privacyStateFilterOf("PARTIAL_FAILURE")).toBe("PARTIAL_FAILURE");
    expect(privacyStateFilterOf("UNKNOWN")).toBeNull();
    expect(privacyScopeFilterOf("MATERIAL_VERSION")).toBe("MATERIAL_VERSION");
    expect(privacyScopeFilterOf("OTHER")).toBeNull();

    expect(privacyListHref({})).toBe("/admin/privacy");
    expect(privacyListHref({ state: "PURGING", scope: "ACCOUNT", cursor: "cur-2" })).toBe(
      "/admin/privacy?state=PURGING&scope=ACCOUNT&cursor=cur-2",
    );
  });

  it("maps request states, scopes, 6 stores, and store counts accurately", () => {
    expect(privacyRequestStatusOf("BLOCKED_PENDING_PURGE")).toEqual({
      label: "Đã chặn quyền · chờ xóa",
      tone: "info",
    });
    expect(privacyRequestStatusOf("PARTIAL_FAILURE")).toEqual({
      label: "Lỗi một phần kho",
      tone: "danger",
    });
    expect(privacyRequestStatusOf("CLOSED")).toEqual({ label: "Đã đóng", tone: "neutral" });

    expect(privacyScopeLabel("ACCOUNT")).toBe("Tài khoản");
    expect(privacyScopeLabel("STUDENT")).toBe("Hồ sơ học sinh");
    expect(privacyScopeLabel("MATERIAL_VERSION")).toBe("Phiên bản học liệu");

    expect(privacyStoreLabel("DB_CONTENT")).toBe("Cơ sở dữ liệu nội dung");
    expect(privacyStoreLabel("DERIVATIVES")).toBe("Dẫn xuất và bài soạn");
    expect(privacyStoreStatusOf("FAILED")).toEqual({ label: "Lỗi khi xóa", tone: "danger" });
    expect(privacyStoreStatusOf("HELD_MINIMAL")).toEqual({ label: "Giữ tối thiểu", tone: "warning" });

    expect(
      summarizeStores([
        { store: "DB_CONTENT", state: "SUCCEEDED", lastErrorCode: null },
        { store: "OBJECTS_AND_VERSIONS", state: "SUCCEEDED", lastErrorCode: null },
        { store: "SEGMENTS", state: "SUCCEEDED", lastErrorCode: null },
        { store: "RETRIEVAL_INDEX", state: "FAILED", lastErrorCode: "INDEX_TIMEOUT" },
        { store: "CACHE", state: "HELD_MINIMAL", lastErrorCode: null },
        { store: "DERIVATIVES", state: "PENDING", lastErrorCode: null },
      ]),
    ).toEqual({ total: 6, succeeded: 3, failed: 1, held: 1 });
  });

  it("keeps +30 day default hold review inside strict 30-day window", () => {
    const now = Date.parse("2026-12-13T05:00:00Z");
    const local30 = defaultHoldReviewLocal(30, now);
    const iso30 = vietnamDatetimeLocalToIso(local30);
    expect(iso30).not.toBeNull();
    const diff = Date.parse(iso30!) - now;
    expect(diff).toBeGreaterThan(29 * 24 * 60 * 60 * 1000);
    expect(diff).toBeLessThan(30 * 24 * 60 * 60 * 1000);
  });

  it("tracks active, overdue, and released minimal holds without auto-lapse", () => {
    const now = Date.parse("2026-12-14T10:00:00Z");
    const active = { reviewAt: "2026-12-20T10:00:00Z", releasedAt: null };
    const overdue = { reviewAt: "2026-12-14T09:59:00Z", releasedAt: null };
    const released = { reviewAt: "2026-12-10T10:00:00Z", releasedAt: "2026-12-14T08:00:00Z" };

    expect(isPrivacyHoldReleased(active)).toBe(false);
    expect(isPrivacyHoldReleased(released)).toBe(true);

    expect(isPrivacyHoldOverdue(active, now)).toBe(false);
    expect(isPrivacyHoldOverdue(overdue, now)).toBe(true);
    expect(isPrivacyHoldOverdue(released, now)).toBe(false);

    expect(privacyHoldStatusOf(active, now)).toEqual({ label: "Đang giữ tối thiểu", tone: "info" });
    expect(privacyHoldStatusOf(overdue, now)).toEqual({ label: "Quá hạn rà lại", tone: "warning" });
    expect(privacyHoldStatusOf(released, now)).toEqual({ label: "Đã giải phóng", tone: "neutral" });

    expect(summarizeHolds([active, overdue, released], now)).toEqual({
      total: 3,
      active: 2,
      overdue: 1,
      released: 1,
    });
  });
});
