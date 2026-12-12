import { describe, expect, it } from "vitest";
import { accountRoleLabel, accountStatusOf } from "./status";

describe("AD05 account restriction status helpers", () => {
  it.each([
    ["PARENT", "Phụ huynh"],
    ["TUTOR", "Gia sư"],
    ["STUDENT", "Học sinh"],
    ["ADMIN", "Quản trị"],
  ] as const)("maps role %s to %s", (role, label) => {
    expect(accountRoleLabel(role)).toBe(label);
  });

  it.each([
    ["ACTIVE", "Đang hoạt động", "success"],
    ["UNVERIFIED", "Chưa xác minh email", "warning"],
    ["LOCKED", "Đang bị khóa", "danger"],
    ["DELETED", "Đã xóa", "neutral"],
  ] as const)("maps status %s to %s (%s)", (status, label, tone) => {
    expect(accountStatusOf(status)).toEqual({ label, tone });
  });
});
