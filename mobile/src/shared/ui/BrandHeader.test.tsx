import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { BrandHeader } from "./BrandHeader";
describe("BrandHeader v2", () => {
  it("U2g keeps deep-link back on a paper tile before the brand and the identity at the right", async () => {
    const onBack = jest.fn();
    await render(<BrandHeader variant="bar" onBack={onBack} right={<Text>Con · Lớp 8</Text>} />);
    const back = screen.getByRole("button", { name: "Quay lại" });
    expect(back).toHaveStyle({ minWidth: 48, minHeight: 48 });
    expect(back.children[0]).toHaveStyle({ width: 34, height: 34, borderWidth: 1 });
    await fireEvent.press(back);
    expect(onBack).toHaveBeenCalledTimes(1);
    expect(screen.getByText("Con · Lớp 8")).toBeOnTheScreen();
  });
  it("renders editorial greeting, slot, action and tags", async () => {
    await render(
      <BrandHeader
        variant="editorial"
        right={<Text>Con · Lớp 8</Text>}
        title="Chào phụ huynh"
        eyebrow="Thứ 5"
        subtitle="Cùng con tiến bộ"
        tags={[
          { label: "Đã xác minh", tone: "success" },
          { label: "Đang học", tone: "accent" },
        ]}
        action={<Text>Tạo nhu cầu</Text>}
      />,
    );
    expect(screen.getByRole("header", { name: "Chào phụ huynh" })).toBeTruthy();
    expect(screen.getByText("Con · Lớp 8")).toBeTruthy();
    expect(screen.getByText("Đang học")).toBeTruthy();
    expect(screen.getByText("Tạo nhu cầu")).toBeTruthy();
  });
  it("renders only the brand row in bar mode", async () => {
    await render(
      <BrandHeader variant="bar" title="Ẩn" right={<Text>Gia sư</Text>} />,
    );
    expect(screen.getByText("TutorBridge")).toBeTruthy();
    expect(screen.queryByText("Ẩn")).toBeNull();
  });
  it("supports auth title and description without a chip", async () => {
    await render(
      <BrandHeader
        variant="auth"
        title="Tạo tài khoản"
        subtitle="Bắt đầu cùng TutorBridge"
      />,
    );
    expect(screen.getByRole("header", { name: "Tạo tài khoản" })).toBeTruthy();
    expect(screen.getByText("Bắt đầu cùng TutorBridge")).toBeTruthy();
    expect(screen.getByText("TutorBridge")).toHaveStyle({ fontSize: 17 });
    expect(screen.getByRole("header")).toHaveStyle({ fontSize: 22 });
  });
  it.each([22, 23, 24] as const)(
    "supports the %s editorial title from its screen frame",
    async (titleSize) => {
      await render(
        <BrandHeader
          variant="editorial"
          title="Lớp học"
          titleSize={titleSize}
        />,
      );
      expect(screen.getByRole("header")).toHaveStyle({ fontSize: titleSize });
    },
  );
});
