import { fireEvent, render, screen } from "@testing-library/react-native";
import { StepProgressHeader } from "./StepProgressHeader";
describe("StepProgressHeader v2", () => {
  it.each([1, 2, 3])("announces step %s and handles back", async (current) => {
    const onBack = jest.fn();
    await render(
      <StepProgressHeader
        title="Tạo nhu cầu"
        stepLabel={`Bước ${current}/3 · Điền thông tin`}
        current={current}
        total={3}
        onBack={onBack}
      />,
    );
    expect(screen.getByRole("progressbar")).toHaveAccessibilityValue({
      min: 1,
      max: 3,
      now: current,
    });
    await fireEvent.press(screen.getByLabelText("Quay lại"));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
