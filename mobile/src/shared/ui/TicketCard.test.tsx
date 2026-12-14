import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { TicketCard } from "./TicketCard";
describe("TicketCard v2", () => {
  it.each(["info", "accent"] as const)(
    "renders stub and body for %s",
    async (tone) => {
      await render(
        <TicketCard
          tone={tone}
          emphasized
          stub={<Text>18:00 – 19:30</Text>}
          body={<Text>Toán lớp 8</Text>}
        />,
      );
      expect(screen.getByText("18:00 – 19:30")).toBeTruthy();
      expect(screen.getByText("Toán lớp 8")).toBeTruthy();
      expect(screen.queryByRole("button")).toBeNull();
    },
  );
  it("opens through a named control", async () => {
    const onPress = jest.fn();
    await render(
      <TicketCard
        tone="info"
        stub={<Text>Buổi 1/8</Text>}
        body={<Text>Chi tiết</Text>}
        onPress={onPress}
        accessibilityLabel="Mở buổi học Toán"
      />,
    );
    await fireEvent.press(
      screen.getByRole("button", { name: "Mở buổi học Toán" }),
    );
    expect(onPress).toHaveBeenCalledTimes(1);
  });
});
