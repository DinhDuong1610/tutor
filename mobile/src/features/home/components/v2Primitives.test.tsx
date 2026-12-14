import { render, screen } from "@testing-library/react-native";
import { AvatarBadge } from "./v2Primitives";

it.each([
  ["[DEMO] GS-2", "GS"],
  ["[DEMO] [TEST] Nguyễn Thị Lan", "NL"],
  ["Nguyễn Thị Lan", "NL"],
  ["[DEMO]", "TB"],
])("U2e derives avatar initials after removing bracket prefixes: %s", async (name, initials) => {
  await render(<AvatarBadge name={name} />);
  expect(screen.getByText(initials, { includeHiddenElements: true })).toBeTruthy();
});
