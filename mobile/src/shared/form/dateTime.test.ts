import {
  addMinutesIso,
  formatWindowVietnam,
  parseVietnamDate,
  parseVietnamTime,
  remainingDuration,
  splitVietnamDateTime,
  vietnamMinutesToIso,
} from "./dateTime";

describe("dateTime helpers (Asia/Ho_Chi_Minh, 24h)", () => {
  it("parses valid dd/mm/yyyy dates and rejects impossible calendar dates", () => {
    expect(parseVietnamDate("25/11/2026")).toBe("2026-11-25");
    expect(parseVietnamDate("5/2/2026")).toBe("2026-02-05");
    expect(parseVietnamDate("30/02/2026")).toBeNull();
    expect(parseVietnamDate("31/04/2026")).toBeNull();
    expect(parseVietnamDate("2026-11-25")).toBeNull();
  });

  it("parses 24-hour times and converts Vietnam date/minutes to UTC ISO", () => {
    expect(parseVietnamTime("18:00")).toBe(1080);
    expect(parseVietnamTime("00:30")).toBe(30);
    expect(parseVietnamTime("24:00")).toBeNull();
    expect(parseVietnamTime("18:60")).toBeNull();

    const start = vietnamMinutesToIso("2026-11-27", 23 * 60);
    expect(start).toBe("2026-11-27T16:00:00Z");
    const end = addMinutesIso(start, 90);
    expect(end).toBe("2026-11-27T17:30:00Z");
    expect(splitVietnamDateTime(end)).toEqual({ date: "28/11/2026", time: "00:30" });
    expect(formatWindowVietnam(start, end)).toBe("Thứ 6, 27/11/2026, 23:00 – 00:30 28/11/2026");
  });

  it("formats same-day window and remaining duration cleanly", () => {
    expect(formatWindowVietnam("2026-11-25T11:00:00Z", "2026-11-25T12:30:00Z")).toBe(
      "Thứ 4, 25/11/2026, 18:00–19:30",
    );
    const now = new Date("2026-11-22T11:00:00Z");
    expect(remainingDuration("2026-11-24T11:00:00Z", now)).toBe("còn 2 ngày");
    expect(remainingDuration("2026-11-22T16:00:00Z", now)).toBe("còn 5 giờ");
    expect(remainingDuration("2026-11-22T11:30:00Z", now)).toBe("còn dưới 1 giờ");
    expect(remainingDuration("2026-11-22T10:00:00Z", now)).toBe("đã quá hạn");
  });
});
