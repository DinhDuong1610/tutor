import { describe, expect, it } from "vitest";
import { aiEnabledStatusOf, budgetRemainingVnd, formatMoneyPreview, parsePositiveIntInput } from "./status";

describe("AD08 ai-policy status helpers", () => {
  it("parses positive integer VND caps with minimum 1 and formats preview", () => {
    expect(parsePositiveIntInput("")).toBeNull();
    expect(parsePositiveIntInput("   ")).toBeNull();
    expect(parsePositiveIntInput("1")).toBe(1);
    expect(parsePositiveIntInput("500000")).toBe(500000);
    expect(parsePositiveIntInput("0")).toBe("invalid");
    expect(parsePositiveIntInput("-100")).toBe("invalid");
    expect(parsePositiveIntInput("12.5")).toBe("invalid");
    expect(parsePositiveIntInput("abc")).toBe("invalid");

    expect(formatMoneyPreview("")).toBeNull();
    expect(formatMoneyPreview("0")).toBeNull();
    expect(formatMoneyPreview("1500000")).toBe("1.500.000 ₫");
  });

  it("computes remaining budget per policy version and enabled badge", () => {
    expect(budgetRemainingVnd({ moneyCapVnd: null, spentVnd: 0 })).toBeNull();
    expect(budgetRemainingVnd({ moneyCapVnd: 1000000, spentVnd: 350000 })).toBe(650000);
    expect(budgetRemainingVnd({ moneyCapVnd: 1000000, spentVnd: 1200000 })).toBe(0);

    expect(aiEnabledStatusOf(true)).toEqual({ label: "Đang bật", tone: "success" });
    expect(aiEnabledStatusOf(false)).toEqual({ label: "Đang tắt", tone: "warning" });
  });
});
