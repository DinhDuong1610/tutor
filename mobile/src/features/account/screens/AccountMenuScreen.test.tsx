import { fireEvent, render, screen } from "@testing-library/react-native";
import { AccountMenuScreen } from "./AccountMenuScreen";

it("U2g shows the account brand header and centers equal menu rows without losing actions", async () => {
  const onStudents = jest.fn();
  const onPrivacy = jest.fn();
  await render(<AccountMenuScreen items={[
    { key: "students", title: "Hồ sơ các con", icon: "person", onPress: onStudents },
    { key: "privacy", title: "Quyền dữ liệu và yêu cầu xóa", icon: "description_fill", onPress: onPrivacy },
  ]} />);
  expect(screen.getByText("TutorBridge")).toBeOnTheScreen();
  expect(screen.getByRole("header", { name: "Tài khoản" })).toBeOnTheScreen();
  for (const title of ["Hồ sơ các con", "Quyền dữ liệu và yêu cầu xóa"]) {
    expect(screen.getByRole("button", { name: title })).toHaveStyle({ alignItems: "center", minHeight: 48 });
    await fireEvent.press(screen.getByRole("button", { name: title }));
  }
  expect(onStudents).toHaveBeenCalledTimes(1);
  expect(onPrivacy).toHaveBeenCalledTimes(1);
});
