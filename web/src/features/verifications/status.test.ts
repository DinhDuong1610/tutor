import { describe, expect, it } from "vitest";
import {
  VERIFICATION_KINDS,
  addMonthsIsoDate,
  criminalRecordExpiryText,
  filterOf,
  normalizeVerifiedKinds,
  parseIsoDate,
  recordedLine,
  shortCode,
  sizeText,
  statusOf,
  subjectName,
  validateCriminalRecordIssuedOn,
  verificationKindLabel,
} from "./status";

describe("AD03 status of a record", () => {
  it.each([
    [{ status: "PENDING", reason: null, superseded: false }, "Đang chờ", "info"],
    [{ status: "PENDING", reason: "Cần ảnh bằng rõ hơn.", superseded: false }, "Cần bổ sung", "warning"],
    [{ status: "VERIFIED", reason: "Đủ minh chứng.", superseded: false }, "Đã xác minh", "success"],
    [{ status: "REJECTED", reason: "Không khớp tên.", superseded: false }, "Đã từ chối", "danger"],
    [{ status: "PENDING", reason: null, superseded: true }, "Đã có phiên bản mới", "warning"],
  ] as const)("%o reads %s", (record, label, tone) => {
    expect(statusOf(record)).toEqual({ label, tone });
  });

  it("takes the filter from the URL, Đang chờ by default", () => {
    expect(filterOf(undefined)).toBe("PENDING");
    expect(filterOf("VERIFIED")).toBe("VERIFIED");
    expect(filterOf("REJECTED")).toBe("REJECTED");
    expect(filterOf("all")).toBeNull();
    expect(filterOf("DROP TABLE")).toBe("PENDING");
  });

  it("writes the short code, the subject, sizes and the recorded line as the frames do", () => {
    expect(shortCode("7f3a9c21-1b2c-4d3e-8f4a-5b6c7d8e9f00")).toBe("7f3a9c21");
    expect(subjectName("MATH8_ALGEBRA")).toBe("Toán 8, đại số");
    expect(sizeText(1_258_291)).toBe("1,2 MB");
    expect(sizeText(358_400)).toBe("350 KB");
    expect(recordedLine("VERIFIED", "Toán 8, đại số")).toBe(
      "Đã ghi kết quả: Xác minh, phạm vi Toán 8, đại số. Hồ sơ đã rời hàng chờ của bạn.",
    );
    expect(recordedLine("NEEDS_INFO", "Toán 8, đại số")).toBe(
      "Đã ghi kết quả: Yêu cầu bổ sung, phạm vi Toán 8, đại số. Hồ sơ vẫn ở hàng chờ cho tới khi gia sư gửi thêm.",
    );
  });

  it("maps and normalizes structured verification kinds (CR-017)", () => {
    expect(VERIFICATION_KINDS.map((k) => k.label)).toEqual(["Bằng cấp", "Kinh nghiệm", "Lý lịch tư pháp"]);
    expect(verificationKindLabel("DEGREE")).toBe("Bằng cấp");
    expect(verificationKindLabel("EXPERIENCE")).toBe("Kinh nghiệm");
    expect(verificationKindLabel("CRIMINAL_RECORD")).toBe("Lý lịch tư pháp");
    expect(normalizeVerifiedKinds(["CRIMINAL_RECORD", "DEGREE", "CRIMINAL_RECORD"])).toEqual([
      "DEGREE",
      "CRIMINAL_RECORD",
    ]);
  });

  it("computes 12-month expiry and validates criminal record issue dates", () => {
    expect(criminalRecordExpiryText("2026-09-05")).toBe("05/09/2027");
    expect(criminalRecordExpiryText("2024-02-29")).toBe("28/02/2025");
    expect(criminalRecordExpiryText("2026-02-31")).toBeNull();
    expect(parseIsoDate("2026-02-31")).toBeNull();
    expect(addMonthsIsoDate({ year: 2024, month: 2, day: 29 }, 12)).toEqual({ year: 2025, month: 2, day: 28 });

    const today = "2026-12-16";
    expect(validateCriminalRecordIssuedOn("", today)).toEqual({
      valid: false,
      message: "Nhập ngày cấp phiếu lý lịch tư pháp.",
    });
    expect(validateCriminalRecordIssuedOn("2026-12-17", today)).toEqual({
      valid: false,
      message: "Ngày cấp phiếu lý lịch tư pháp không thể ở tương lai.",
    });
    // Exact 12-month anniversary is expired (matches backend issuedOn + 12 months > today).
    expect(validateCriminalRecordIssuedOn("2025-12-16", today)).toEqual({
      valid: false,
      message: "Phiếu lý lịch tư pháp đã quá 12 tháng kể từ ngày cấp (hết hạn 16/12/2026).",
    });
    expect(validateCriminalRecordIssuedOn("2025-12-17", today)).toEqual({
      valid: true,
      normalized: "2025-12-17",
      expiryDisplay: "17/12/2026",
    });
    expect(validateCriminalRecordIssuedOn("2026-12-16", today)).toEqual({
      valid: true,
      normalized: "2026-12-16",
      expiryDisplay: "16/12/2027",
    });
  });
});
