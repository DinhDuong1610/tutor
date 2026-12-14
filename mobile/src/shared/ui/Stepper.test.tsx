import { fireEvent, render, screen } from "@testing-library/react-native";
import { Stepper } from "./Stepper";
describe("Stepper v2", () => {
  it("changes within limits through buttons and accessibility", async () => {
    const onChange = jest.fn();
    await render(
      <Stepper
        value={2}
        min={1}
        max={3}
        label="2 buổi/tuần"
        hint="8 buổi / chu kỳ"
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByLabelText("Tăng"));
    await fireEvent.press(screen.getByLabelText("Giảm"));
    await fireEvent(screen.getByRole("adjustable"), "accessibilityAction", {
      nativeEvent: { actionName: "increment" },
    });
    expect(onChange.mock.calls).toEqual([[3], [1], [3]]);
    expect(screen.getByText("8 buổi / chu kỳ")).toBeTruthy();
  });
  it.each([1, 3])("disables the boundary at %s", async (value) => {
    const onChange = jest.fn();
    await render(
      <Stepper
        value={value}
        min={1}
        max={3}
        label="Số buổi"
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByLabelText(value === 1 ? "Giảm" : "Tăng"));
    await fireEvent(screen.getByRole("adjustable"), "accessibilityAction", {
      nativeEvent: { actionName: value === 1 ? "decrement" : "increment" },
    });
    expect(onChange).not.toHaveBeenCalled();
  });
});
