import {
  countActiveMaterials,
  describeMaterialFile,
  failureReason,
  formatPageList,
  groupMaterialGrants,
  materialSubtitle,
  readyRowSubtitle,
  UNKNOWN_FAILURE_MESSAGE,
  type Grant,
  type MaterialVersion,
} from "./labels";

const version = (overrides: Partial<MaterialVersion> = {}): MaterialVersion => ({
  id: "10000000-0000-4000-8000-000000000001",
  classId: "20000000-0000-4000-8000-000000000002",
  materialId: "30000000-0000-4000-8000-000000000003",
  version: 1,
  revision: 1,
  accessEpoch: 1,
  title: "Đề cương chương 1",
  state: "REVIEW",
  capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
  failureCode: null,
  mediaType: "application/pdf",
  pageCount: 12,
  segmentCount: 9,
  lowTextPages: [],
  ...overrides,
});

describe("materials labels", () => {
  it("counts only UPLOADING, PROCESSING, REVIEW and READY toward the 20-version class limit", () => {
    const items = [
      version({ state: "UPLOADING" }),
      version({ state: "PROCESSING" }),
      version({ state: "REVIEW" }),
      version({ state: "READY" }),
      version({ state: "FAILED" }),
      version({ state: "REVOKED" }),
      version({ state: "DELETED" }),
    ];
    expect(countActiveMaterials(items)).toBe(4);
  });

  it("formats PDF and DOCX file descriptions and subtitles", () => {
    expect(describeMaterialFile("de-cuong.pdf", "application/pdf", 2_202_010)).toBe("PDF · 2,1 MB");
    expect(
      describeMaterialFile(
        "bai-tap.docx",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        655_360,
      ),
    ).toBe("DOCX · 640 KB");

    expect(materialSubtitle(version())).toBe("PDF · Bản 1 · 9 đoạn");
    expect(readyRowSubtitle(version())).toBe("PDF · 12 trang · Bản 1 · Đã xác nhận");
    expect(
      readyRowSubtitle(
        version({
          mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          pageCount: null,
        }),
      ),
    ).toBe("DOCX · Bản 1 · Đã xác nhận");
  });

  it("maps known failure codes and falls back cleanly for unknown or null codes", () => {
    expect(failureReason("NO_TEXT")).toBe("Tệp không có văn bản (ảnh hoặc bản quét)");
    expect(failureReason("ENCRYPTED")).toBe("Tệp có mật khẩu, không mở được");
    expect(failureReason("SOME_FUTURE_CODE")).toBe(UNKNOWN_FAILURE_MESSAGE);
    expect(failureReason(null)).toBe(UNKNOWN_FAILURE_MESSAGE);
  });

  it("formats low-text page lists with commas, 'và', and truncation past 10 pages", () => {
    expect(formatPageList([])).toBe("");
    expect(formatPageList([3])).toBe("3");
    expect(formatPageList([3, 7])).toBe("3 và 7");
    expect(formatPageList([3, 7, 9])).toBe("3, 7 và 9");
    expect(formatPageList([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])).toBe("1, 2, 3, 4, 5, 6, 7, 8, 9 và 10");
    expect(formatPageList([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])).toBe(
      "1, 2, 3, 4, 5, 6, 7, 8, 9, 10 và 3 trang khác",
    );
  });

  it("groups grants by audience and combines capabilities without duplicating OWNER", () => {
    const base: Omit<Grant, "id" | "audience" | "capability"> = {
      materialVersionId: version().id,
      accessEpoch: 1,
      accountId: null,
      expiresAt: null,
    };
    const grants: Grant[] = [
      { ...base, id: "g1", audience: "OWNER", capability: "VIEW_ORIGINAL" },
      { ...base, id: "g2", audience: "CLASS_MEMBERS", capability: "READ_DERIVATIVE" },
      { ...base, id: "g3", audience: "CLASS_MEMBERS", capability: "VIEW_ORIGINAL" },
    ];
    const grouped = groupMaterialGrants(grants, { includeOwnerFallback: true });
    expect(grouped).toHaveLength(2);
    expect(grouped[0]).toMatchObject({ audience: "OWNER", title: "Bạn (gia sư)", detail: "Người tải · xem, tải về, dùng để soạn bài" });
    expect(grouped[1]).toMatchObject({
      audience: "CLASS_MEMBERS",
      title: "Phụ huynh của lớp",
      detail: "Đọc bài soạn công bố · Xem tệp gốc · Không tải về",
    });

    const fallbackOnly = groupMaterialGrants([], { includeOwnerFallback: true });
    expect(fallbackOnly).toHaveLength(1);
    expect(fallbackOnly[0].title).toBe("Bạn (gia sư)");
    expect(fallbackOnly[0].capabilities.has("USE_AI")).toBe(false);

    const ownerAndTutorAi = groupMaterialGrants(
      [
        { ...base, id: "g4", audience: "OWNER", capability: "USE_AI" },
        { ...base, id: "g5", audience: "CLASS_TUTOR", capability: "USE_AI" },
      ],
      { includeOwnerFallback: true },
    );
    expect(ownerAndTutorAi).toHaveLength(2);
    expect(ownerAndTutorAi[0]).toMatchObject({
      audience: "OWNER",
      title: "Bạn (gia sư)",
      detail: "Người tải · xem, tải về, dùng để soạn bài · Dùng cho AI",
    });
    expect(ownerAndTutorAi[1]).toMatchObject({
      audience: "CLASS_TUTOR",
      title: "Gia sư của lớp",
      detail: "Dùng cho AI",
    });
  });
});
