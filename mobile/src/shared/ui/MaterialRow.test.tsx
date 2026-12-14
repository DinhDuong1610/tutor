import { fireEvent, render, screen } from "@testing-library/react-native";
import { MaterialRow } from "./MaterialRow";
describe("MaterialRow v2", () => {
  it.each(["success", "attention", "number", "neutral", "danger"] as const)(
    "renders %s with textual status",
    async (tone) => {
      await render(
        <MaterialRow
          tone={tone}
          title="Tài liệu Toán"
          description="Phiên bản hiện tại"
          trailing="Xem lại ›"
          symbol={tone === "number" ? "2" : undefined}
        />,
      );
      expect(screen.getByText("Tài liệu Toán")).toBeTruthy();
      expect(
        screen.getByLabelText(/^Tài liệu Toán,/).props.accessibilityLabel,
      ).toContain(
        {
          success: "Sẵn sàng",
          attention: "Cần chú ý",
          number: "Mục",
          neutral: "Chưa sẵn sàng",
          danger: "Lỗi",
        }[tone],
      );
    },
  );
  it("opens enabled rows and blocks disabled rows", async () => {
    const onPress = jest.fn();
    const view = await render(
      <MaterialRow tone="attention" title="Tài liệu" onPress={onPress} />,
    );
    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
    await view.rerender(
      <MaterialRow
        tone="neutral"
        title="Tài liệu"
        onPress={onPress}
        disabled
      />,
    );
    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
