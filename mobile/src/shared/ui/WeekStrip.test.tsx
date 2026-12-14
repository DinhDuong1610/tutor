import { fireEvent, render, screen } from "@testing-library/react-native";
import { WeekStrip } from "./WeekStrip";
describe("WeekStrip v2", () => {
  it("selects a date and navigates weeks with labeled states", async () => {
    const onChange = jest.fn(),
      onNext = jest.fn();
    await render(
      <WeekStrip
        label="16 – 22 Thg 11"
        sessionLabel="3 buổi"
        value="16"
        onChange={onChange}
        onNext={onNext}
        days={[
          { key: "16", weekday: "T2", day: "16", hasSession: true },
          { key: "17", weekday: "T3", day: "17" },
        ]}
      />,
    );
    expect(
      screen.getByLabelText("T2, ngày 16, có buổi học").props
        .accessibilityState,
    ).toMatchObject({ selected: true });
    await fireEvent.press(screen.getByLabelText("T3, ngày 17"));
    expect(onChange).toHaveBeenCalledWith("17");
    await fireEvent.press(screen.getByLabelText("Tuần sau"));
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Tuần trước")).toBeDisabled();
  });
});
