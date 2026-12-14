import { render, screen } from "@testing-library/react-native";
import { MiniPaperCal } from "./MiniPaperCal";
import { colors } from "./theme";
describe("MiniPaperCal v2", () => {
  it.each(["md", "sm"] as const)(
    "renders %s calendar with accessible date",
    async (size) => {
      await render(<MiniPaperCal weekday="THỨ 5" day="19" size={size} />);
      expect(screen.getByLabelText("THỨ 5, ngày 19")).toBeTruthy();
      expect(screen.getByText("THỨ 5")).toHaveStyle({
        backgroundColor: colors.primary,
        color: colors.onPrimary,
      });
    },
  );
  it("uses the blue strip for future sessions", async () => {
    await render(
      <MiniPaperCal weekday="THỨ 6" day="20" size="sm" tone="info" />,
    );
    expect(screen.getByText("THỨ 6")).toHaveStyle({
      backgroundColor: colors.secondaryText,
    });
  });
});
