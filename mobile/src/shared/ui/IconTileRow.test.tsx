import { fireEvent, render, screen } from "@testing-library/react-native";
import { IconTileRow } from "./IconTileRow";
describe("IconTileRow v2", () => {
  it.each(["accent", "success", "info", "neutral"] as const)(
    "announces unread messages with %s tile",
    async (tileTone) => {
      const onPress = jest.fn();
      await render(
        <IconTileRow
          icon="info"
          tileTone={tileTone}
          title="Có đề nghị mới"
          subtitle="Xem đề nghị"
          meta="10 phút"
          unread
          onPress={onPress}
        />,
      );
      await fireEvent.press(
        screen.getByRole("button", {
          name: "Có đề nghị mới, Xem đề nghị, 10 phút, Chưa đọc",
        }),
      );
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
  it("supports a read-only row without an icon", async () => {
    await render(
      <IconTileRow tileTone="neutral" title="Đã xem" unread={false} />,
    );
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.getByLabelText("Đã xem")).toBeTruthy();
  });
});
