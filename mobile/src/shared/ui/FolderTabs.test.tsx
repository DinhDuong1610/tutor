import { fireEvent, render, screen } from "@testing-library/react-native";
import { Text } from "react-native";
import { FolderTabs } from "./FolderTabs";
describe("FolderTabs v2", () => {
  it.each(["schedule", "progress"])(
    "announces %s tab and renders the content slot",
    async (value) => {
      const onChange = jest.fn();
      await render(
        <FolderTabs
          tabs={[
            { key: "schedule", label: "Lịch học", icon: "event" },
            { key: "progress", label: "Tiến độ" },
          ]}
          value={value}
          onChange={onChange}
        >
          <Text>Nội dung lớp học</Text>
        </FolderTabs>,
      );
      const tabs = screen.getAllByRole("tab");
      expect(
        tabs[value === "schedule" ? 0 : 1].props.accessibilityState.selected,
      ).toBe(true);
      await fireEvent.press(tabs[value === "schedule" ? 1 : 0]);
      expect(onChange).toHaveBeenCalledWith(
        value === "schedule" ? "progress" : "schedule",
      );
      expect(screen.getByText("Nội dung lớp học")).toBeTruthy();
    },
  );
});
