import { fireEvent, render, screen } from "@testing-library/react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { TeachingModeSelector } from "./TeachingModeSelector";

describe("TeachingModeSelector", () => {
  it("M11-fix keeps compact mode options on one row with short visible labels", async () => {
    const onChange = jest.fn();
    await render(<TeachingModeSelector compact value="ONLINE" onChange={onChange} />);
    expect(screen.getByText("Trực tuyến")).toBeOnTheScreen();
    expect(screen.getByText("Trực tiếp")).toBeOnTheScreen();
    expect(screen.getByLabelText("Hình thức học")).toHaveStyle({ flexWrap: "nowrap" });
    await fireEvent.press(screen.getByRole("radio", { name: "Học trực tiếp" }));
    expect(onChange).toHaveBeenCalledWith("IN_PERSON");
    assertMobileA11y({ requireHeader: false });
  });

  it("renders all three TeachingMode labels, announces checked state, and triggers onChange", async () => {
    const onChange = jest.fn();
    await render(<TeachingModeSelector value="ONLINE" onChange={onChange} />);

    expect(screen.getByLabelText("Hình thức học").props.accessibilityRole).toBe("radiogroup");
    expect(screen.getByRole("radio", { name: "Học trực tuyến" }).props.accessibilityState).toMatchObject({
      checked: true,
    });
    expect(screen.getByRole("radio", { name: "Học trực tiếp" }).props.accessibilityState).toMatchObject({
      checked: false,
    });
    expect(screen.getByRole("radio", { name: "Cả hai" }).props.accessibilityState).toMatchObject({
      checked: false,
    });

    assertMobileA11y({ requireHeader: false });

    await fireEvent.press(screen.getByRole("radio", { name: "Học trực tiếp" }));
    expect(onChange).toHaveBeenCalledWith("IN_PERSON");
  });

  it("supports subset modes, error alert, and disabled state", async () => {
    const onChange = jest.fn();
    await render(
      <TeachingModeSelector
        label="Hình thức lớp học"
        modes={["ONLINE", "IN_PERSON"]}
        value={null}
        disabled
        error="Chọn hình thức học."
        onChange={onChange}
      />,
    );

    expect(screen.queryByRole("radio", { name: "Cả hai" })).toBeNull();
    expect(screen.getByRole("alert")).toHaveTextContent("Lỗi: Chọn hình thức học.");
    const inPerson = screen.getByRole("radio", { name: "Học trực tiếp" });
    expect(inPerson.props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    await fireEvent.press(inPerson);
    expect(onChange).not.toHaveBeenCalled();
    assertMobileA11y({ requireHeader: false });
  });
});
