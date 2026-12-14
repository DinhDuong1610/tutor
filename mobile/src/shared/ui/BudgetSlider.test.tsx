import { fireEvent, render, screen } from "@testing-library/react-native";
import { BudgetSlider } from "./BudgetSlider";
import { Platform } from "react-native";
describe("BudgetSlider v2", () => {
  it("maps taps and dragging to stepped values and clamps both ends", async () => {
    const onChange = jest.fn();
    await render(
      <BudgetSlider
        value={300000}
        min={100000}
        max={500000}
        step={50000}
        onChange={onChange}
        unitLabel="/ buổi"
        ticks={[]}
      />,
    );
    const slider = screen.getByRole("adjustable");
    await fireEvent(slider, "layout", {
      nativeEvent: { layout: { width: 218, height: 48, x: 0, y: 0 } },
    });
    await fireEvent(slider, "responderGrant", {
      nativeEvent: { locationX: 159 },
    });
    expect(onChange).toHaveBeenLastCalledWith(400000);
    await fireEvent(slider, "responderMove", {
      nativeEvent: { locationX: -20 },
    });
    expect(onChange).toHaveBeenLastCalledWith(100000);
    await fireEvent(slider, "responderMove", {
      nativeEvent: { locationX: 500 },
    });
    expect(onChange).toHaveBeenLastCalledWith(500000);
  });
  it("supports web arrow keys, Home and End", async () => {
    const os = jest.replaceProperty(Platform, "OS", "web");
    try {
      const onChange = jest.fn(),
        preventDefault = jest.fn();
      await render(
        <BudgetSlider
          value={300000}
          min={100000}
          max={500000}
          step={50000}
          onChange={onChange}
          unitLabel="/ buổi"
          ticks={[]}
        />,
      );
      const slider = screen.getByRole("adjustable");
      for (const [key, expected] of [
        ["ArrowRight", 350000],
        ["ArrowLeft", 250000],
        ["Home", 100000],
        ["End", 500000],
      ] as const) {
        await fireEvent(slider, "keyDown", { key, preventDefault });
        expect(onChange).toHaveBeenLastCalledWith(expected);
      }
      expect(preventDefault).toHaveBeenCalledTimes(4);
    } finally {
      os.restore();
    }
  });
  it("formats money and adjusts by step with bounded accessibility actions", async () => {
    const onChange = jest.fn();
    const view = await render(
      <BudgetSlider
        value={400000}
        min={100000}
        max={500000}
        step={50000}
        onChange={onChange}
        unitLabel="/ buổi 90p"
        aside="≈ 267k / 60p"
        ticks={[
          { label: "100k" },
          { label: "400k (Phổ biến)", emphasized: true },
        ]}
      />,
    );
    const slider = screen.getByRole("adjustable");
    expect(slider.props.accessibilityValue.text).toBe(
      "400 nghìn đồng mỗi buổi",
    );
    await fireEvent(slider, "accessibilityAction", {
      nativeEvent: { actionName: "decrement" },
    });
    expect(onChange).toHaveBeenLastCalledWith(350000);
    await view.rerender(
      <BudgetSlider
        value={500000}
        min={100000}
        max={500000}
        step={50000}
        onChange={onChange}
        unitLabel="/ buổi"
        ticks={[]}
      />,
    );
    onChange.mockClear();
    await fireEvent(screen.getByRole("adjustable"), "accessibilityAction", {
      nativeEvent: { actionName: "increment" },
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
