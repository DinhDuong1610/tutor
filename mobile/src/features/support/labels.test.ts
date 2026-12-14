import { supportCategoryLabel } from "./labels";

describe("supportCategoryLabel", () => {
  it("translates legacy category codes and preserves user-entered Vietnamese", () => {
    expect(supportCategoryLabel("MATERIAL")).toBe("Học liệu");
    expect(supportCategoryLabel("OTHER")).toBe("Khác");
    expect(supportCategoryLabel("NEW_UNKNOWN_CODE")).toBe("Yêu cầu hỗ trợ");
    expect(supportCategoryLabel("Tranh chấp buổi học")).toBe("Tranh chấp buổi học");
  });
});
