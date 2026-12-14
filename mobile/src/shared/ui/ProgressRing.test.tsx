import { render, screen } from "@testing-library/react-native";
import { processColor } from "react-native";
import { ProgressRing } from "./ProgressRing";
import { colors } from "./theme";
describe("ProgressRing v2", () => {
  it.each([40, 42, 44, 76] as const)(
    "renders size %s with a meaningful accessible label",
    async (size) => {
      await render(
        <ProgressRing
          size={size}
          progress={0.375}
          label="3/8"
          tone="success"
          accessibilityLabel="Đã học 3 trên 8 buổi"
        />,
      );
      expect(
        screen.getByRole("image", { name: "Đã học 3 trên 8 buổi" }),
      ).toBeTruthy();
    },
  );
  it("clamps progress and uses accent only on the decorative arc", async () => {
    const view = await render(
      <ProgressRing
        size={42}
        progress={2}
        label="42h"
        tone="accent"
        accessibilityLabel="Còn 42 giờ"
      />,
    );
    const arc = screen.getByTestId("progress-arc", {
      includeHiddenElements: true,
    });
    // react-native-svg normalizes a zero dash offset to null for the native view.
    expect(arc.props.strokeDashoffset).toBeNull();
    expect(arc.props.stroke).toEqual({
      type: 0,
      payload: processColor(colors.accent),
    });
    await view.rerender(
      <ProgressRing
        size={42}
        progress={0.5}
        label="1/2"
        tone="accent"
        accessibilityLabel="Một nửa"
      />,
    );
    expect(
      screen.getByTestId("progress-arc", { includeHiddenElements: true }).props
        .strokeDashoffset,
    ).toBeCloseTo((Math.PI * 38) / 2);
    await view.rerender(
      <ProgressRing
        size={42}
        progress={-1}
        label="0"
        tone="accent"
        accessibilityLabel="Chưa học buổi nào"
      />,
    );
    expect(
      screen.queryByTestId("progress-arc", { includeHiddenElements: true }),
    ).toBeNull();
  });
});
