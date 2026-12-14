import { fireEvent, render, screen } from "@testing-library/react-native";
import { DayChipRow } from "./DayChipRow";
describe("DayChipRow v2", () => {
  it("announces every state and blocks disabled days", async () => {
    const onToggle = jest.fn();
    await render(
      <DayChipRow
        size="md"
        onToggle={onToggle}
        days={[
          { key: "T2", state: "selected" },
          { key: "T3", state: "available" },
          { key: "T4", state: "idle" },
          { key: "CN", state: "disabled" },
        ]}
      />,
    );
    expect(
      screen.getByRole("checkbox", { name: "Thứ 2, đã chọn" }).props
        .accessibilityState,
    ).toMatchObject({ checked: true });
    await fireEvent.press(screen.getByLabelText("Thứ 3, có thể chọn"));
    await fireEvent.press(screen.getByLabelText("Chủ nhật, không khả dụng"));
    expect(onToggle.mock.calls).toEqual([["T3"]]);
    await fireEvent(screen.getByLabelText("Thứ 4, chưa chọn"), "focus");
  });
  it("renders read-only xs without controls", async () => {
    await render(
      <DayChipRow
        size="xs"
        readOnlyTone="muted"
        days={[{ key: "T2", state: "selected" }]}
      />,
    );
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.getByLabelText("Thứ 2, đã chọn")).toBeTruthy();
  });
});
