import { fireEvent, render, screen } from "@testing-library/react-native";
import { BentoStat } from "./BentoStat";
import type { BentoStatProps } from "./BentoStat";
const items: BentoStatProps["items"] = [
  {
    ring: {
      size: 42,
      progress: 0.375,
      label: "3/8",
      tone: "success",
      accessibilityLabel: "Đã học 3 trên 8 buổi",
    },
    label: "Tiến độ",
    value: "3 buổi",
    caption: "Đã xác nhận",
  },
  {
    ring: {
      size: 42,
      progress: 0.5,
      label: "42h",
      tone: "accent",
      accessibilityLabel: "Còn 42 giờ",
    },
    label: "Đề nghị",
    value: "Đang chờ",
    caption: "Chưa giữ chỗ →",
    valueTone: "accent",
    captionTone: "accent",
  },
];
describe("BentoStat v2", () => {
  it("renders two read-only stats", async () => {
    await render(<BentoStat items={items} />);
    expect(screen.getByText("3 buổi")).toBeTruthy();
    expect(screen.getByText("Chưa giữ chỗ →")).toBeTruthy();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("opens the selected item", async () => {
    const onPressItem = jest.fn();
    await render(<BentoStat items={items} onPressItem={onPressItem} />);
    await fireEvent.press(screen.getAllByRole("button")[1]);
    expect(onPressItem).toHaveBeenCalledWith(1);
  });
});
