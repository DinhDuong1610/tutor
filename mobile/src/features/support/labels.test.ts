import { supportCategoryLabel } from "./labels";

describe("supportCategoryLabel", () => {
  it("translates legacy category codes and preserves user-entered Vietnamese", () => {
    expect(supportCategoryLabel("MATERIAL")).toBe("Học liệu");
    expect(supportCategoryLabel("OTHER")).toBe("Khác");
    expect(supportCategoryLabel("NEW_UNKNOWN_CODE")).toBe("Yêu cầu hỗ trợ");
    expect(supportCategoryLabel("NEW_CODE_2")).toBe("Yêu cầu hỗ trợ");
    expect(supportCategoryLabel("toString")).toBe("toString");
    expect(supportCategoryLabel("__proto__")).toBe("__proto__");
    expect(supportCategoryLabel("Tranh chấp buổi học")).toBe("Tranh chấp buổi học");
  });
});
