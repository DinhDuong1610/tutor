import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { clearStore, fakeSession, storeSession, storedSession } from "@/shared/test/session";
import { preloadRoutes } from "@/shared/test/preloadRoutes";

// Uses the real route tree, so the session handling of the foundation (watchSessionEnd) is real too.
// #123: compile the route tree before the first test, with its own timeout.
beforeAll(preloadRoutes, 120_000);

describe("GS01 with the session", () => {
  let server: ReturnType<typeof mockApi>;
  beforeEach(() => clearStore());
  afterEach(() => server.restore());

  it("ends the session on a 401 even when another read of GS01 fails first (Codex, #206 P1)", async () => {
    let answerVerification: (response: Response) => void = () => undefined;
    server = mockApi({
      // The 403 arrives first; the 401 comes after it.
      "GET /me/tutor-profile": () => problem(403, "ACCESS_UNAVAILABLE", "Không có quyền"),
      "GET /me/tutor-profile/verification": () => new Promise<Response>((resolve) => (answerVerification = resolve)),
      "GET /me/tutor-calendar": () => problem(404, "NOT_FOUND", "Không tìm thấy"),
      // "Buổi sắp tới" (#14) reads the tutor's classes on its own.
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
      // GS01's offers in "Việc cần làm" and "Thông báo mới" (#14 Q2).
      "GET /me/offers": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor" });
    // The profile, verification and calendar reads, GS01's own lists of classes and offers, and the inbox for the
    // tab bar's badge (#205).
    await waitFor(() => expect(server.requests).toHaveLength(6));

    answerVerification(problem(401, "AUTHENTICATION_REQUIRED", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."));

    expect(await screen.findByRole("header", { name: "Chào mừng trở lại" })).toBeOnTheScreen();
    await waitFor(() => expect(storedSession()).toBeUndefined());
  });

  it("ends the session on a 401 while another read of GS01 is still waiting (Codex, #206 P1 lần 2)", async () => {
    server = mockApi({
      "GET /me/tutor-profile": () => problem(404, "NOT_FOUND", "Không tìm thấy"),
      "GET /me/tutor-profile/verification": () => problem(401, "AUTHENTICATION_REQUIRED", "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại."),
      // The calendar never answers: the 401 must not wait for it.
      "GET /me/tutor-calendar": () => new Promise<Response>(() => undefined),
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor" });

    expect(await screen.findByRole("header", { name: "Chào mừng trở lại" })).toBeOnTheScreen();
    await waitFor(() => expect(storedSession()).toBeUndefined());
  });

  it("U2c opens CL01 through the class dock even with no upcoming session", async () => {
    const CLASS = {
      id: "3e0f7c61-5d84-4dba-8d76-900000000001",
      studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
      studentDisplayName: "Minh An",
      tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
      revision: 1,
      state: "ACTIVE",
      priceVndSession: 375000,
      durationMinutes: 90,
      effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
      goal: "Củng cố hằng đẳng thức.",
    };
    server = mockApi({
      "GET /me/tutor-profile": () => problem(404, "NOT_FOUND", "Không tìm thấy"),
      "GET /me/tutor-profile/verification": () => problem(404, "NOT_FOUND", "Không tìm thấy"),
      "GET /me/tutor-calendar": () => problem(404, "NOT_FOUND", "Không tìm thấy"),
      "GET /me/classes": () => json(200, { items: [{ class: CLASS, nextSession: null }], nextCursor: null }),
      "GET /me/offers": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor" });

    await act(async () => fireEvent.press(await screen.findByRole("tab", { name: "Lớp học" })));
    expect(screen).toHavePathname("/tutor/classes");
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lớp" })));

    await screen.findByRole("button", { name: "Xem thỏa thuận ›" });
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem thỏa thuận ›" })));
    expect(await screen.findByText(CLASS.goal)).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS.id}`);
    expect(server.unexpected).toEqual([]);
  });

  it("opens GS04 from 'Cập nhật lịch rảnh' on GS01 when open availability exists (#205)", async () => {
    const PROFILE = {
      id: "4d2a9c1e-7b3f-4e8a-9c21-5f6e7d8c9b10",
      version: 1,
      revision: 1,
      status: "APPROVED",
      description: "Dạy Toán 8 theo từng bước.",
      experienceMonths: 24,
      rateVnd60: 250000,
    };
    const CALENDAR = {
      id: "7a5d2f4b-0e6c-4b1d-8f54-8c9b0a1f2e43",
      version: 1,
      timezone: "Asia/Ho_Chi_Minh",
      windows: [{ start: "2030-11-24T11:00:00Z", end: "2030-11-24T13:00:00Z", kind: "AVAILABLE" }],
    };
    server = mockApi({
      "GET /me/tutor-profile": () => json(200, PROFILE),
      "GET /me/tutor-profile/verification": () =>
        json(200, {
          id: "5e3b0d2f-8c4a-4f9b-8d32-6a7f8e9d0c21",
          profileVersionId: PROFILE.id,
          profileVersion: 1,
          state: "VERIFIED",
          scope: "Toán 8, đại số",
          reason: null,
          decidedAt: "2026-11-21T08:00:00Z",
          approvedVersion: 1,
        }),
      "GET /me/tutor-calendar": () => json(200, CALENDAR),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
      "GET /me/offers": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
    });
    storeSession(fakeSession("TUTOR"));
    await renderRouter("./src/app", { initialUrl: "/tutor" });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Cập nhật lịch rảnh" })));

    expect(await screen.findByRole("header", { name: "Lịch rảnh 28 ngày" })).toBeOnTheScreen();
    expect(screen).toHavePathname("/tutor/calendar");
    expect(server.unexpected).toEqual([]);
  });
});
