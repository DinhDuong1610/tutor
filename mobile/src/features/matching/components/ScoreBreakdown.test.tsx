import { render, screen } from "@testing-library/react-native";
import { SCORE_COMPONENT_LABELS } from "@/shared/cr017Labels";
import { assertMobileA11y } from "@/shared/test/a11y";
import { ScoreBreakdown } from "./ScoreBreakdown";

describe("ScoreBreakdown", () => {
  it("renders all 6 component bars (s, e, a, d, m, v) for an IN_PERSON AI run without percentages", async () => {
    await render(
      <ScoreBreakdown
        scores={{
          s: 0.85,
          e: 0.6,
          a: 1,
          d: 0.72,
          m: 0.9,
          v: 0.5,
          total: 0.79,
        }}
      />,
    );

    expect(screen.getByText("Chi tiết điểm xếp hạng")).toBeOnTheScreen();
    expect(screen.getByText("0,79 / 1")).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: `${SCORE_COMPONENT_LABELS.s}: 0,85 trên 1` })).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: `${SCORE_COMPONENT_LABELS.e}: 0,60 trên 1` })).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: `${SCORE_COMPONENT_LABELS.a}: 1,00 trên 1` })).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: `${SCORE_COMPONENT_LABELS.d}: 0,72 trên 1` })).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: `${SCORE_COMPONENT_LABELS.m}: 0,90 trên 1` })).toBeOnTheScreen();
    expect(screen.getByRole("progressbar", { name: `${SCORE_COMPONENT_LABELS.v}: 0,50 trên 1` })).toBeOnTheScreen();

    // INV-37 / INV-72: never present ranking scores as percentages or suitability rate.
    expect(screen.queryByText(/%/)).toBeNull();
    expect(screen.queryByText(/phần trăm phù hợp/i)).toBeNull();
    for (const bar of screen.getAllByRole("progressbar")) {
      expect(bar.props.accessibilityLabel).not.toContain("%");
      expect(bar.props.accessibilityValue?.text).not.toContain("%");
    }
    expect(screen.getByText(/không phải xác suất hay mức độ phù hợp/)).toBeOnTheScreen();
    assertMobileA11y({ requireHeader: false });
  });

  it("hides d when null (ONLINE/BOTH) and hides s bar in mode B without AI", async () => {
    await render(
      <ScoreBreakdown
        scores={{
          s: null,
          e: 0.75,
          a: 1,
          d: null,
          m: 0.5,
          v: 1,
          total: 0.77,
        }}
      />,
    );

    expect(screen.queryByText(SCORE_COMPONENT_LABELS.d)).toBeNull();
    expect(screen.queryByText(SCORE_COMPONENT_LABELS.s)).toBeNull();
    expect(screen.getByText("Lượt xếp hạng không dùng AI")).toBeOnTheScreen();
    expect(screen.getAllByRole("progressbar")).toHaveLength(4);
    assertMobileA11y({ requireHeader: false });
  });
});
