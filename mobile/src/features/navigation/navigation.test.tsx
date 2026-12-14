import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { preloadRoutes } from "@/shared/test/preloadRoutes";
import { clearStore, fakeSession, storeSession } from "@/shared/test/session";

// #205: the tab bar of each role area (05-dieu-huong-luong.md) and the "Tài khoản" screen. Fake data only (AGENTS.md).
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NGOC = { id: "1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21", displayName: "Bảo Ngọc", grade: 8, revision: 1, shortGoal: "" };
const empty = () => json(200, { items: [], nextCursor: null });
const none = () => problem(404, "NOT_FOUND", "Không tìm thấy");
const note = (n: number, read: boolean) => ({
  id: `2d9e6b50-4c73-4caf-9c65-8f3b2e4d10${String(n).padStart(2, "0")}`,
  eventType: "CLASS_CREATED",
  targetType: "CLASS",
  targetId: "9f0e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f",
  targetVersion: "1",
  createdAt: "2026-11-17T14:02:00Z",
  read,
});

/** Every read of the parent's home and tabs, with no data unless a test says otherwise. */
function parentApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
    "GET /students/{studentId}/needs": empty,
    "GET /students/{studentId}/calendar": none,
    "GET /me/classes": empty,
    "GET /me/offers": empty,
    "GET /me/notifications": empty,
    ...routes,
  });
}

function tutorApi(routes: Parameters<typeof mockApi>[0] = {}) {
  return mockApi({
    "GET /me/tutor-profile": none,
    "GET /me/tutor-profile/verification": none,
    "GET /me/tutor-calendar": none,
    "GET /me/classes": empty,
    "GET /me/offers": empty,
    "GET /me/notifications": empty,
    ...routes,
  });
}

const tabs = () => screen.getAllByRole("tab").map((tab) => tab.props.accessibilityLabel);
const pressTab = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("tab", { name })));

// #123: compile the route tree before the first test, with its own timeout.
beforeAll(preloadRoutes, 120_000);

let server: ReturnType<typeof mockApi>;
beforeEach(() => clearStore());
afterEach(() => server.restore());

describe("parent tab bar", () => {
  it("shows the five parent tabs on PH01, with the unread count on Thông báo", async () => {
    storeSession(fakeSession("PARENT"));
    server = parentApi({ "GET /me/notifications": () => json(200, { items: [note(1, false), note(2, false), note(3, true)], nextCursor: null }) });
    await renderRouter("./src/app", { initialUrl: "/parent" });

    await screen.findByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" });
    await waitFor(() => expect(tabs()).toContain("Thông báo, 2 thông báo chưa đọc"));
    expect(tabs()).toEqual(["Tổng quan", "Tìm gia sư", "Lớp học", "Thông báo, 2 thông báo chưa đọc", "Tài khoản"]);
    expect(screen.getByRole("tab", { name: "Tổng quan" })).toBeSelected();
    // The temporary buttons are gone.
    expect(screen.queryByRole("button", { name: "Bảo mật" })).toBeNull();
  });

  it("counts unread notifications past the first page, page after page (Codex, #298)", async () => {
    storeSession(fakeSession("PARENT"));
    const readPage = [note(10, true), note(11, true)];
    server = parentApi({
      "GET /me/notifications": (request) =>
        new URL(request.url).searchParams.get("cursor") === "n2"
          ? json(200, { items: [note(20, false)], nextCursor: null })
          : json(200, { items: readPage, nextCursor: "n2" }),
    });
    await renderRouter("./src/app", { initialUrl: "/parent" });

    await waitFor(() => expect(tabs()).toContain("Thông báo, 1 thông báo chưa đọc"));
  });

  it("Tài khoản lists PH02 and AUTH06, without the child switcher; the tab bar stays off the screens it opens", async () => {
    storeSession(fakeSession("PARENT"));
    server = parentApi();
    await renderRouter("./src/app", { initialUrl: "/parent" });
    await screen.findByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" });

    await pressTab("Tài khoản");

    expect(screen).toHavePathname("/parent/account");
    expect(await screen.findByRole("header", { name: "Tài khoản" })).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Tài khoản" })).toBeSelected();
    expect(screen.queryByRole("button", { name: /^Đổi con/ })).toBeNull();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Hồ sơ các con" })));
    expect(screen).toHavePathname("/parent/account/students");
    expect(await screen.findByRole("header", { name: "Hồ sơ các con" })).toBeOnTheScreen();
    expect(screen.queryAllByRole("tab")).toHaveLength(0);
  });

  it("Tài khoản opens COM02 support and COM04 privacy for parent", async () => {
    storeSession(fakeSession("PARENT"));
    server = parentApi({
      "GET /support/cases": empty,
      "GET /privacy/requests": empty,
    });
    await renderRouter("./src/app", { initialUrl: "/parent/account" });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Yêu cầu hỗ trợ" })));
    expect(screen).toHavePathname("/parent/support");
    expect(await screen.findByRole("header", { name: "Yêu cầu hỗ trợ" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/account");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quyền dữ liệu và yêu cầu xóa" })));
    expect(screen).toHavePathname("/parent/privacy");
    expect(await screen.findByRole("header", { name: "Quyền dữ liệu và yêu cầu xóa" })).toBeOnTheScreen();
    expect(server.unexpected).toEqual([]);
  });

  it("keeps the chosen child from one tab to another (provider in the layout)", async () => {
    storeSession(fakeSession("PARENT"));
    server = parentApi();
    await renderRouter("./src/app", { initialUrl: "/parent" });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })));
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: /Bảo Ngọc/ })));
    await pressTab("Tìm gia sư");

    expect(screen).toHavePathname("/parent/needs");
    expect(await screen.findByRole("button", { name: "Đổi con. Đang xem Bảo Ngọc, lớp 8" })).toBeOnTheScreen();

    await pressTab("Lớp học");
    expect(await screen.findByRole("button", { name: "Đổi con. Đang xem Bảo Ngọc, lớp 8" })).toBeOnTheScreen();
  });

  it("keeps the tab bar while PH01's list fails, so Tài khoản stays reachable (Codex, #192)", async () => {
    storeSession(fakeSession("PARENT"));
    server = parentApi({ "GET /students": () => problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền.") });
    await renderRouter("./src/app", { initialUrl: "/parent" });

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    await pressTab("Tài khoản");
    expect(screen).toHavePathname("/parent/account");
  });

  it("a tutor session never reaches the parent's Tài khoản", async () => {
    storeSession(fakeSession("TUTOR"));
    server = tutorApi();
    await renderRouter("./src/app", { initialUrl: "/parent/account" });

    await waitFor(() => expect(screen).toHavePathname("/tutor"));
    expect(screen.queryByRole("button", { name: "Hồ sơ các con" })).toBeNull();
  });
});

describe("tutor tab bar", () => {
  it("shows the 5 v2 tutor tabs including the center Lớp học tab (FK-16)", async () => {
    storeSession(fakeSession("TUTOR"));
    server = tutorApi();
    await renderRouter("./src/app", { initialUrl: "/tutor" });

    expect(await screen.findByText("Bước 1")).toBeOnTheScreen();
    expect(tabs()).toEqual(["Tổng quan", "Đề nghị", "Lớp học", "Thông báo", "Tài khoản"]);

    await pressTab("Đề nghị");
    expect(screen).toHavePathname("/tutor/offers");
    expect(screen.getByRole("tab", { name: "Đề nghị" })).toBeSelected();

    await pressTab("Lớp học");
    expect(screen).toHavePathname("/tutor/calendar");
    expect(screen.getByRole("tab", { name: "Lớp học" })).toBeSelected();
  });

  it("Tài khoản lists GS02, GS03, AUTH06, COM02, and COM04", async () => {
    storeSession(fakeSession("TUTOR"));
    server = tutorApi({
      "GET /me/sessions": empty,
      "GET /support/cases": empty,
      "GET /support/grant-requests": empty,
      "GET /privacy/requests": empty,
    });
    await renderRouter("./src/app", { initialUrl: "/tutor" });
    await screen.findByText("Bước 1");

    await pressTab("Tài khoản");

    expect(screen).toHavePathname("/tutor/account");
    expect(screen.getByRole("button", { name: "Hồ sơ chuyên môn và học phí" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Minh chứng và kết quả xác minh" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Yêu cầu hỗ trợ" })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Quyền dữ liệu và yêu cầu xóa" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Yêu cầu hỗ trợ" })));
    expect(screen).toHavePathname("/tutor/support");
    expect(await screen.findByRole("header", { name: "Yêu cầu hỗ trợ" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/tutor/account");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quyền dữ liệu và yêu cầu xóa" })));
    expect(screen).toHavePathname("/tutor/privacy");
    expect(await screen.findByRole("header", { name: "Quyền dữ liệu và yêu cầu xóa" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Bảo mật và phiên" })));
    expect(screen).toHavePathname("/tutor/security");
  });

  it("a parent session never reaches the tutor's Tài khoản", async () => {
    storeSession(fakeSession("PARENT"));
    server = parentApi();
    await renderRouter("./src/app", { initialUrl: "/tutor/account" });

    await waitFor(() => expect(screen).toHavePathname("/parent"));
    expect(screen.queryByRole("button", { name: "Hồ sơ chuyên môn và học phí" })).toBeNull();
  });
});
