import { fireEvent, render, screen } from "@testing-library/react-native";
import { DashedAddCard } from "./DashedAddCard";
import { colors } from "./theme";
describe("DashedAddCard v2", () => {
  it.each(["lg", "sm"] as const)(
    "supports focus and pressing %s",
    async (size) => {
      const onPress = jest.fn();
      await render(
        <DashedAddCard
          size={size}
          label="+ Thêm hồ sơ con khác"
          onPress={onPress}
        />,
      );
      const button = screen.getByRole("button");
      await fireEvent(button, "focus");
      expect(button).toHaveStyle({
        borderStyle: "solid",
        borderColor: colors.primary,
      });
      await fireEvent.press(button);
      expect(onPress).toHaveBeenCalledTimes(1);
    },
  );
  it("blocks disabled actions", async () => {
    const onPress = jest.fn();
    await render(
      <DashedAddCard size="sm" label="Thêm" onPress={onPress} disabled />,
    );
    await fireEvent.press(screen.getByRole("button"));
    expect(onPress).not.toHaveBeenCalled();
  });
});
