import { render, screen } from "@testing-library/react-native";
import { SpecRow } from "./SpecRow";
import { colors } from "./theme";
describe("SpecRow v2", () => {
  it.each(["info", "accent", "neutral"] as const)(
    "renders three labeled specifications on %s",
    async (tone) => {
      await render(
        <SpecRow
          tone={tone}
          items={[
            { label: "Số buổi", value: "8 buổi" },
            { label: "Ngân sách", value: "400k", tone: "accent" },
            { label: "Khớp lịch", value: "3 ngày", tone: "success" },
          ]}
        />,
      );
      expect(screen.getByText("8 buổi")).toBeTruthy();
      expect(screen.getByText("400k")).toHaveStyle({ color: colors.primary });
      expect(screen.getByText("3 ngày")).toHaveStyle({
        color: colors.successStrong,
      });
    },
  );
});
