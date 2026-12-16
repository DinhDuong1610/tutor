import {
  candidateReasons,
  commonScheduleText,
  detailScheduleText,
  distanceText,
  formatDistanceKm,
  reasonSourceTag,
  sessionTime,
  shownReasons,
  verifiedLabels,
  verifiedText,
} from "./text";

/** A session on a Vietnam day and time, as the server sends it in UTC. */
const at = (day: string, from: string, to: string) => ({
  start: new Date(`${day}T${from}:00+07:00`).toISOString(),
  end: new Date(`${day}T${to}:00+07:00`).toISOString(),
});

describe("PH06 card text", () => {
  it("U2e renders the API instants in Vietnam time without substituting seed hours", () => {
    expect(sessionTime({ start: "2026-12-15T11:00:00Z", end: "2026-12-15T12:30:00Z" })).toBe("18:00–19:30");
    expect(sessionTime({ start: "2026-12-15T18:00:00+07:00", end: "2026-12-15T19:30:00+07:00" })).toBe("18:00–19:30");
    expect(sessionTime({ start: "2026-12-15T17:00:00Z", end: "2026-12-15T18:30:00Z" })).toBe("00:00–01:30");
  });
  it("groups the common sessions by time, Monday first, as the approved frame writes them", () => {
    // Thứ 2 30/11 and Thứ 4 02/12/2026, twice a week for four weeks.
    const weeks = [0, 7, 14, 21].flatMap((offset) => {
      const monday = new Date(Date.UTC(2026, 10, 30 + offset)).toISOString().slice(0, 10);
      const wednesday = new Date(Date.UTC(2026, 11, 2 + offset)).toISOString().slice(0, 10);
      return [at(wednesday, "18:00", "19:30"), at(monday, "18:00", "19:30")];
    });
    expect(commonScheduleText(weeks)).toBe("Giờ chung: đủ 8 buổi, Thứ 2 và Thứ 4, 18:00–19:30");
  });

  it("names three days, Sunday last, and keeps sessions of different times apart", () => {
    expect(
      commonScheduleText([
        at("2026-12-06", "08:00", "09:00"),
        at("2026-11-30", "18:00", "19:00"),
        at("2026-12-02", "18:00", "19:00"),
        at("2026-12-04", "19:30", "20:30"),
      ]),
    ).toBe("Giờ chung: đủ 4 buổi, Thứ 2 và Thứ 4, 18:00–19:00; Thứ 6, 19:30–20:30; Chủ nhật, 08:00–09:00");
    expect(
      commonScheduleText([at("2026-11-30", "18:00", "19:00"), at("2026-12-02", "18:00", "19:00"), at("2026-12-04", "18:00", "19:00")]),
    ).toBe("Giờ chung: đủ 3 buổi, Thứ 2, Thứ 4 và Thứ 6, 18:00–19:00");
  });

  it("names the days in the order of the first sessions, as the approved frames do (Đính, 29/11/2026)", () => {
    // The cycle starts on Thứ 4 18/11: "Thứ 4 và Thứ 2", whatever order the server sends them in.
    expect(
      commonScheduleText([at("2026-11-23", "18:00", "19:30"), at("2026-11-18", "18:00", "19:30"), at("2026-11-25", "18:00", "19:30")]),
    ).toBe("Giờ chung: đủ 3 buổi, Thứ 4 và Thứ 2, 18:00–19:30");
    // Groups of different times follow the same order: the first session of each.
    expect(commonScheduleText([at("2026-11-20", "19:30", "21:00"), at("2026-11-19", "18:00", "19:00")])).toBe(
      "Giờ chung: đủ 2 buổi, Thứ 5, 18:00–19:00; Thứ 6, 19:30–21:00",
    );
  });

  it("a session late in the evening in Vietnam is on that Vietnam day, not the UTC one", () => {
    // 23:00 Thứ 2 in Vietnam is 16:00 Monday UTC; 06:00 Thứ 3 in Vietnam is still Monday in UTC.
    expect(commonScheduleText([at("2026-12-01", "06:00", "07:00")])).toBe("Giờ chung: đủ 1 buổi, Thứ 3, 06:00–07:00");
  });

  it("names the scopes the app knows and shows nothing for one it does not", () => {
    expect(verifiedText(["MATH8_ALGEBRA"])).toBe("Đã xác minh: Toán 8, đại số");
    expect(verifiedText(["SOMETHING_NEW"])).toBeNull();
    expect(verifiedText([])).toBeNull();
  });

  it("PH07 writes the common sessions with the first and last day of the cycle", () => {
    const sessions = [at("2026-11-18", "18:00", "19:30"), at("2026-12-14", "18:00", "19:30"), at("2026-11-23", "18:00", "19:30")];
    expect(detailScheduleText(sessions)).toBe(
      "Đủ 3 buổi: Thứ 4 và Thứ 2, 18:00–19:30, từ 18/11 đến 14/12/2026. Giờ này chưa giữ chỗ.",
    );
    // Across a new year the first day keeps its year.
    expect(detailScheduleText([at("2026-12-28", "18:00", "19:30"), at("2027-01-04", "18:00", "19:30")])).toBe(
      "Đủ 2 buổi: Thứ 2, 18:00–19:30, từ 28/12/2026 đến 04/01/2027. Giờ này chưa giữ chỗ.",
    );
  });

  it("PH07 shows two verified scopes, then how many more, and none it does not know", () => {
    expect(verifiedLabels(["MATH8_ALGEBRA"])).toEqual({ labels: ["Đã xác minh: Toán 8, đại số"], more: null });
    expect(verifiedLabels(["MATH8_ALGEBRA", "MATH8_ALGEBRA", "MATH8_ALGEBRA", "UNKNOWN"])).toEqual({
      labels: ["Đã xác minh: Toán 8, đại số", "Đã xác minh: Toán 8, đại số"],
      more: "và 1 phạm vi khác",
    });
    expect(verifiedLabels(["UNKNOWN"])).toEqual({ labels: [], more: null });
  });

  it("lists three reasons, then how many more", () => {
    expect(shownReasons(["a", "b"])).toEqual({ lines: ["a", "b"], more: null });
    expect(shownReasons(["a", "b", "c", "d", "e"])).toEqual({ lines: ["a", "b", "c"], more: "và 2 lý do khác" });
  });

  it("CR-017 formats ward distance and classifies verified vs self-declared reasons accurately", () => {
    expect(formatDistanceKm(2.4)).toBe("2,4");
    expect(formatDistanceKm(3)).toBe("3,0");
    expect(reasonSourceTag("Kinh nghiệm 24 tháng (tự khai).", ["EXPERIENCE"])).toBe("self");
    expect(reasonSourceTag("Bằng sư phạm Toán", ["DEGREE"])).toBe("verified");
    expect(reasonSourceTag("Đã xác minh: Toán 8 đại số.")).toBe("verified");
    expect(reasonSourceTag("Có dạy mục tiêu củng cố bài trên lớp")).toBe("self");
    expect(reasonSourceTag("Khớp 2/2 khung giờ ưu tiên.")).toBeNull();
  });

  it("prefers structured reasonItems over text heuristics when present, and falls back when omitted", () => {
    expect(
      candidateReasons({
        reasons: ["fallback"],
        reasonItems: [
          { text: "Đã kiểm hồ sơ chuyên môn.", source: "VERIFIED" },
          { text: "Kinh nghiệm 36 tháng.", source: "SELF_DECLARED" },
          { text: "Khớp 2/2 khung giờ ưu tiên.", source: "SYSTEM" },
        ],
        tutor: { verifiedKinds: ["EXPERIENCE"] },
      }),
    ).toEqual([
      { text: "Đã kiểm hồ sơ chuyên môn.", sourceTag: "verified" },
      { text: "Kinh nghiệm 36 tháng.", sourceTag: "self" },
      { text: "Khớp 2/2 khung giờ ưu tiên.", sourceTag: null },
    ]);

    expect(
      candidateReasons({
        reasons: ["Bằng sư phạm Toán", "Kinh nghiệm 24 tháng (tự khai).", "Khớp 2/2 khung giờ ưu tiên."],
        tutor: { verifiedKinds: ["DEGREE"] },
      }),
    ).toEqual([
      { text: "Bằng sư phạm Toán", sourceTag: "verified" },
      { text: "Kinh nghiệm 24 tháng (tự khai).", sourceTag: "self" },
      { text: "Khớp 2/2 khung giờ ưu tiên.", sourceTag: null },
    ]);
  });
});

describe("M11-fix K3 distanceText", () => {
  it.each([[0, "dưới 1 km (ước lượng)"], [0.99, "dưới 1 km (ước lượng)"], [1, "khoảng 1,0 km (ước lượng)"], [2.4, "khoảng 2,4 km (ước lượng)"]])("formats %s km", (km, label) => {
    expect(distanceText(km as number)).toBe(label);
  });
});
