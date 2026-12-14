import { describe, expect, it } from "vitest";
import {
  completenessStatusOf,
  definitionVersionLabel,
  evaluationHref,
  formatRatioDisplay,
  funnelModeLabelOf,
  metricLabelOf,
  parseEvaluationSearchParams,
  stepLabelOf,
} from "./status";

describe("AD02 evaluation status helpers", () => {
  it("AD02 labels current metric definitions and never exposes an unknown configuration code", () => {
    expect(definitionVersionLabel("matching-seven-day-retention-v2")).toBe("Ghép lớp trong 7 ngày và duy trì lớp – phiên bản 2");
    expect(definitionVersionLabel("session-confirmation-v1")).toBe("Xác nhận buổi học – phiên bản 1");
    expect(definitionVersionLabel("planning-return-fourteen-day-v1")).toBe("Quay lại soạn bài trong 14 ngày – phiên bản 1");
    expect(definitionVersionLabel("unavailable-s-v1")).toBe("Chưa áp dụng đánh giá xếp hạng S – phiên bản 1");
    expect(definitionVersionLabel("future-config-v3")).toBe("Định nghĩa đánh giá khác");
  });

  it("never shows 0% when denominator is 0 or status is NOT_APPLICABLE (INV-70)", () => {
    expect(formatRatioDisplay({ numerator: 0, denominator: 0, value: null, status: "NOT_APPLICABLE" })).toEqual({
      applicable: false,
      valueText: "Không áp dụng (N = 0)",
      fractionText: "0 / 0",
    });

    expect(formatRatioDisplay({ numerator: 0, denominator: 0, value: 0, status: "AVAILABLE" })).toEqual({
      applicable: false,
      valueText: "Không áp dụng (N = 0)",
      fractionText: "0 / 0",
    });

    expect(formatRatioDisplay({ numerator: 5, denominator: 8, value: 0.625, status: "AVAILABLE" })).toEqual({
      applicable: true,
      valueText: "62,5%",
      fractionText: "5 / 8",
    });
  });

  it("parses metric, funnelMode, and Vietnam/ISO date filters and builds URLs", () => {
    const ok = parseEvaluationSearchParams({
      metric: "SESSION_CONFIRMATION",
      funnelMode: "S",
      from: "2026-12-01T07:00",
      to: "2026-12-13T17:00",
    });
    expect(ok).toEqual({
      ok: true,
      filters: {
        metric: "SESSION_CONFIRMATION",
        funnelMode: "S",
        from: "2026-12-01T00:00:00.000Z",
        to: "2026-12-13T10:00:00.000Z",
      },
    });

    expect(parseEvaluationSearchParams({ metric: "BAD_METRIC" })).toMatchObject({ ok: false });
    expect(parseEvaluationSearchParams({ funnelMode: "X" })).toMatchObject({ ok: false });
    expect(
      parseEvaluationSearchParams({
        from: "2026-12-14T00:00:00Z",
        to: "2026-12-13T00:00:00Z",
      }),
    ).toMatchObject({ ok: false });

    expect(evaluationHref({})).toBe("/admin/overview");
    expect(evaluationHref({ metric: "PLAN_APPROVAL", funnelMode: "B" })).toBe(
      "/admin/overview?metric=PLAN_APPROVAL&funnelMode=B",
    );
  });

  it("maps labels for metrics, funnelMode, and dataCompleteness", () => {
    expect(metricLabelOf("MATCH_FUNNEL")).toBe("Phễu ghép lớp");
    expect(metricLabelOf("SESSION_CONFIRMATION")).toBe("Xác nhận buổi học");
    expect(metricLabelOf("PLAN_APPROVAL")).toBe("Duyệt bài soạn");

    expect(funnelModeLabelOf("ALL")).toBe("Tất cả (S và B)");
    expect(completenessStatusOf("COMPLETE")).toEqual({ label: "Dữ liệu đầy đủ", tone: "success" });
    expect(completenessStatusOf("PARTIAL")).toEqual({ label: "Thiếu một phần dữ liệu", tone: "warning" });
    expect(completenessStatusOf("NO_DATA")).toEqual({ label: "Chưa có dữ liệu", tone: "neutral" });
  });

  it("translates backend step enum codes into Vietnamese while keeping custom labels intact", () => {
    expect(stepLabelOf("NEED_CONFIRMED")).toBe("Nhu cầu đã xác nhận");
    expect(stepLabelOf("CLASS_STARTED_ELIGIBLE_28_DAYS")).toBe("Lớp đủ hạn theo dõi 28 ngày");
    expect(stepLabelOf("AWAITING_PARENT")).toBe("Đang chờ phụ huynh xác nhận");
    expect(stepLabelOf("FIRST_APPROVAL_ELIGIBLE_14_DAYS")).toBe("Bài soạn duyệt lần đầu đủ hạn 14 ngày");
    expect(stepLabelOf("Nhu cầu đã xác nhận")).toBe("Nhu cầu đã xác nhận");
  });
});
