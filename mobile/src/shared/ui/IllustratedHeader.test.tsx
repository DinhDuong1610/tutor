import { render, screen } from "@testing-library/react-native";
import { Platform } from "react-native";
import { IllustratedHeader } from "./IllustratedHeader";
describe("IllustratedHeader v2", () => {
  it.each(["paperClock", "mathStack"] as const)(
    "renders %s as decoration beside a heading",
    async (illustration) => {
      await render(
        <IllustratedHeader
          title="Lớp học"
          subtitle="Cùng con học mỗi ngày"
          illustration={illustration}
        />,
      );
      expect(screen.getByRole("header", { name: "Lớp học" })).toBeTruthy();
      expect(screen.getByText("Cùng con học mỗi ngày")).toBeTruthy();
      expect(screen.queryByRole("image")).toBeNull();
      expect(
        screen.getByTestId(`illustration-${illustration}`, {
          includeHiddenElements: true,
        }),
      ).toBeTruthy();
    },
  );
  it("does not send native accessibility props to web SVG", async () => {
    const os = jest.replaceProperty(Platform, "OS", "web");
    try {
      await render(
        <IllustratedHeader title="Lớp học" illustration="mathStack" />,
      );
      const svg = screen.getByTestId("illustration-mathStack", {
        includeHiddenElements: true,
      });
      expect(svg.props.accessible).toBeUndefined();
      expect(svg.props.importantForAccessibility).toBeUndefined();
      expect(svg.props["aria-hidden"]).toBe(true);
    } finally {
      os.restore();
    }
  });
});
