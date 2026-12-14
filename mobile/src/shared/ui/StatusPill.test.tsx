import { render, screen } from "@testing-library/react-native";
import { StatusPill } from "./StatusPill";
import { colors } from "./theme";
describe("StatusPill v2", () => {
  it.each(["card", "soft"] as const)(
    "announces status on %s surface",
    async (variant) => {
      await render(<StatusPill label="Đã chốt" variant={variant} />);
      expect(screen.getByLabelText("Đã chốt")).toHaveStyle({
        backgroundColor:
          variant === "card" ? colors.card : colors.successSurface,
      });
    },
  );
});
