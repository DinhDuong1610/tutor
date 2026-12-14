import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { Text, View } from "react-native";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { RoleTabBar } from "./RoleTabBar";

// The badge of the Thông báo tab (#205). The route is PH01's; the router itself is not under test here.
let mockPathname = "/parent";
const mockReplace = jest.fn();
jest.mock("expo-router", () => ({
  ...jest.requireActual("expo-router"),
  usePathname: () => mockPathname,
  useRouter: () => ({ replace: mockReplace }),
}));

const note = (n: number, read: boolean) => ({
  id: `2d9e6b50-4c73-4caf-9c65-8f3b2e4d10${String(n).padStart(2, "0")}`,
  eventType: "CLASS_CREATED",
  targetType: "CLASS",
  targetId: "9f0e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f",
  targetVersion: "1",
  createdAt: "2026-11-17T14:02:00Z",
  read,
});

/** renderScreen waits for a screen heading, so the bar sits under one, as in the layout. */
const Home = () => (
  <View>
    <Text accessibilityRole="header">Tổng quan</Text>
    <RoleTabBar role="PARENT" />
  </View>
);

describe("RoleTabBar badge", () => {
  let server: ReturnType<typeof mockApi>;
  beforeEach(() => { mockPathname = "/parent"; mockReplace.mockClear(); });
  afterEach(() => server.restore());

  it("U2c returns to the class list when pressing the active class tab from a detail", async () => {
    mockPathname = "/parent/classes/class-1/sessions";
    server = mockApi({ "GET /me/notifications": () => json(200, { items: [], nextCursor: null }) });
    await renderScreen(<Home />, { session: fakeSession("PARENT") });
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Lớp học" })));
    expect(mockReplace).toHaveBeenCalledWith("/parent/classes");
  });

  it.each([
    ["/parent/account/students", "Tài khoản"],
    ["/parent/needs/need-1/matches", "Tìm gia sư"],
    ["/parent/needs/need-1/offers", "Tìm gia sư"],
    ["/parent/classes/class-1", "Lớp học"],
    ["/parent/classes/class-1/sessions", "Lớp học"],
  ])("U2c keeps the dock on %s", async (path, selected) => {
    mockPathname = path;
    server = mockApi({ "GET /me/notifications": () => json(200, { items: [], nextCursor: null }) });
    await renderScreen(<Home />, { session: fakeSession("PARENT") });
    expect(screen.getByRole("tab", { name: selected })).toBeSelected();
    expect(screen.getAllByRole("tab")).toHaveLength(5);
  });

  it("INV-06 a refresh answering 403 drops the badge loaded before (Codex, #298)", async () => {
    let reads = 0;
    server = mockApi({
      "GET /me/notifications": () => {
        reads += 1;
        return reads === 1 ? json(200, { items: [note(1, false)], nextCursor: null }) : problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền.");
      },
    });
    const { queryClient } = await renderScreen(<Home />, { session: fakeSession("PARENT") });
    expect(await screen.findByRole("tab", { name: "Thông báo, 1 thông báo chưa đọc" })).toBeOnTheScreen();

    await act(async () => queryClient.invalidateQueries({ queryKey: ["notifications"] }));

    await waitFor(() => expect(screen.getByRole("tab", { name: "Thông báo" })).toBeOnTheScreen());
    expect(reads).toBe(2);
  });

  it("says 99+ once 100 unread are found, without reading further", async () => {
    const many = Array.from({ length: 50 }, (_, i) => note(i, false));
    server = mockApi({ "GET /me/notifications": () => json(200, { items: many, nextCursor: "n2" }) });
    await renderScreen(<Home />, { session: fakeSession("PARENT") });

    expect(await screen.findByRole("tab", { name: "Thông báo, 99+ thông báo chưa đọc" })).toBeOnTheScreen();
    // Two pages hold 100 unread; a third is not read.
    expect(server.requests).toHaveLength(2);
  });
});
