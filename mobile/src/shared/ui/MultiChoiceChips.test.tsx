import { fireEvent, render, screen } from "@testing-library/react-native";
import { LEARNING_GOAL_OPTIONS, ONLINE_TOOL_OPTIONS } from "@/shared/cr017Labels";
import { assertMobileA11y } from "@/shared/test/a11y";
import { MultiChoiceChips } from "./MultiChoiceChips";

describe("MultiChoiceChips", () => {
  it("M11-fix compact wraps labels as chips while preserving descriptions for accessibility", async () => {
    const onChange = jest.fn();
    await render(<MultiChoiceChips compact label="Mục tiêu học" options={LEARNING_GOAL_OPTIONS} value={["FOUNDATION"]} maxSelected={3} onChange={onChange} />);
    for (const option of LEARNING_GOAL_OPTIONS) {
      if (option.description) expect(screen.queryByText(option.description)).toBeNull();
    }
    const foundation = screen.getByRole("checkbox", { name: /Lấy lại gốc/ });
    expect(foundation).toBeChecked();
    await fireEvent.press(foundation);
    expect(onChange).toHaveBeenCalledWith([]);
    assertMobileA11y({ requireHeader: false });
  });

  it("toggles selections and enforces maxSelected while still allowing deselection", async () => {
    const onChange = jest.fn();
    const { rerender } = await render(
      <MultiChoiceChips
        label="Mục tiêu học"
        options={LEARNING_GOAL_OPTIONS}
        value={["FOUNDATION", "CONSOLIDATE"]}
        maxSelected={3}
        onChange={onChange}
      />,
    );

    expect(screen.getByText("Đã chọn 2/3")).toBeOnTheScreen();
    assertMobileA11y({ requireHeader: false });

    await fireEvent.press(screen.getByRole("checkbox", { name: /Nâng cao/ }));
    expect(onChange).toHaveBeenLastCalledWith(["FOUNDATION", "CONSOLIDATE", "ADVANCED"]);

    await rerender(
      <MultiChoiceChips
        label="Mục tiêu học"
        options={LEARNING_GOAL_OPTIONS}
        value={["FOUNDATION", "CONSOLIDATE", "ADVANCED"]}
        maxSelected={3}
        onChange={onChange}
      />,
    );

    expect(screen.getByText("Đã chọn 3/3")).toBeOnTheScreen();
    const gifted = screen.getByRole("checkbox", { name: /Ôn thi học sinh giỏi/ });
    expect(gifted.props.accessibilityState).toMatchObject({ checked: false, disabled: true });

    onChange.mockClear();
    await fireEvent.press(gifted);
    expect(onChange).not.toHaveBeenCalled();

    // Already selected option stays enabled so the user can deselect it.
    const foundation = screen.getByRole("checkbox", { name: /Lấy lại gốc/ });
    expect(foundation.props.accessibilityState).toMatchObject({ checked: true, disabled: false });
    await fireEvent.press(foundation);
    expect(onChange).toHaveBeenLastCalledWith(["CONSOLIDATE", "ADVANCED"]);
  });

  it("renders simple pill chips, error alert, and disabled state", async () => {
    const onChange = jest.fn();
    await render(
      <MultiChoiceChips
        label="Công cụ dạy trực tuyến"
        options={ONLINE_TOOL_OPTIONS}
        value={["CAMERA"]}
        disabled
        error="Chọn ít nhất một công cụ."
        onChange={onChange}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent("Lỗi: Chọn ít nhất một công cụ.");
    const tablet = screen.getByRole("checkbox", { name: "Bảng vẽ điện tử" });
    expect(tablet.props.accessibilityState).toMatchObject({ checked: false, disabled: true });
    await fireEvent.press(tablet);
    expect(onChange).not.toHaveBeenCalled();
    assertMobileA11y({ requireHeader: false });
  });
});
