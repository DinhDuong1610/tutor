import { fireEvent, render, screen } from "@testing-library/react-native";
import { TimeSlotChip } from "./TimeSlotChip";
describe("TimeSlotChip v2", () => {
  it("removes only through the labeled remove control", async () => {
    const onRemove = jest.fn();
    await render(
      <TimeSlotChip
        label="18:00 – 21:00"
        variant="removable"
        onRemove={onRemove}
      />,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Xóa khung 18:00 – 21:00" }),
    );
    expect(onRemove).toHaveBeenCalledTimes(1);
  });
  it("supports selected interactive and read-only tag variants", async () => {
    const onPress = jest.fn();
    const view = await render(
      <TimeSlotChip
        label="✓ 18:00"
        variant="selected"
        stretch
        onPress={onPress}
      />,
    );
    expect(screen.getByRole("button").props.accessibilityState).toMatchObject({
      selected: true,
    });
    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
    await view.rerender(<TimeSlotChip label="18:00" variant="tag" />);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByLabelText("18:00")).toBeTruthy();
  });
});
