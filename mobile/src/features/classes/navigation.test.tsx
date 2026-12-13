import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen } from "expo-router/testing-library";
import { json, mockApi } from "@/shared/test/mockApi";
import { clearStore, fakeSession, storeSession } from "@/shared/test/session";
import { preloadRoutes } from "@/shared/test/preloadRoutes";

// Fake data only (AGENTS.md). Uses the real route tree in src/app.
const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NGOC = { id: "7c2e9a14-3b6d-4f8e-a1c5-2d4b6e8f0a13", displayName: "Bảo Ngọc", grade: 8, revision: 1, shortGoal: "" };
const CLASS = {
  id: CLASS_ID,
  studentId: MINH.id,
  studentDisplayName: MINH.displayName,
  tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
  revision: 1,
  state: "WAITING",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};
const SESSION = {
  id: "00000000-0000-4000-8000-000000000001",
  classId: CLASS_ID,
  ordinal: 1,
  revision: 1,
  state: "SCHEDULED",
  resultState: "UPCOMING",
  makeupForId: null,
  during: { start: "2030-11-20T11:00:00Z", end: "2030-11-20T12:30:00Z" },
};

// #123: compile the route tree before the first test, with its own timeout.
beforeAll(preloadRoutes, 120_000);

let server: ReturnType<typeof mockApi>;
beforeEach(() => clearStore());
afterEach(() => server.restore());

describe("CL02 routes", () => {
  it("opens a class's sessions for the parent", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}/sessions` });

    expect(await screen.findByText("Toán 8, 1 buổi từ 20/11 đến 20/11/2030")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions`);

    // Opened straight from a link: back has no history, so it lands on the class list (Đính, #73, 01/12/2026).
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByRole("header", { name: "Lớp học" })).toBeOnTheScreen();
  });

  // Đính, #260 review, 28/11/2026: choosing another child keeps the choice and leaves, for that child's class
  // list since #73 PR 3; "Quản lý hồ sơ các con" opens PH02.
  it.each([
    ["choosing another child leaves for the class list", "Bảo Ngọc. Lớp 8.", "radio", "/parent/classes"],
    ["'Quản lý hồ sơ các con' opens PH02", "Quản lý hồ sơ các con", "button", "/parent/account/students"],
  ] as const)("in the switcher, %s", async (_, name, role, pathname) => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}/sessions` });
    await screen.findByText("Toán 8, 1 buổi từ 20/11 đến 20/11/2030");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })));
    await act(async () => fireEvent.press(screen.getByRole(role, { name })));

    expect(screen).toHavePathname(pathname);
  });

  it("opens a class's sessions for the tutor", async () => {
    storeSession(fakeSession("TUTOR"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}/sessions` });

    expect(await screen.findByText("Lớp Toán 8 đại số, 1 buổi từ 20/11 đến 20/11/2030")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions`);
    expect(server.unexpected).toEqual([]);
  });
});

describe("CL01 routes", () => {
  it("opens a class for the parent and goes on to its sessions", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });

    expect(await screen.findByText("Củng cố hằng đẳng thức.")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Chi tiết lớp" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lịch lớp" })));
    expect(await screen.findByText("Toán 8, 1 buổi từ 20/11 đến 20/11/2030")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions`);

    // Back from CL02 returns to the class it came from.
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}`);
  });

  it("opened from a link, back lands on the class list", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });
    await screen.findByText("Củng cố hằng đẳng thức.");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText("Minh An chưa có lớp nào. Lớp sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị.")).toBeOnTheScreen();
  });

  it("choosing another child on CL01 opens that child's class list", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });
    await screen.findByText("Củng cố hằng đẳng thức.");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })));
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })));

    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText("Bảo Ngọc chưa có lớp nào. Lớp sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị.")).toBeOnTheScreen();
    const read = server.requests.map((r) => new URL(r.url)).find((url) => url.pathname.endsWith("/me/classes"));
    expect(read?.searchParams.get("studentId")).toBe(NGOC.id);
  });

  it("opens a class for the tutor, named by the student, and goes on to its sessions", async () => {
    storeSession(fakeSession("TUTOR"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}` });

    expect(await screen.findByText("Minh An")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lịch lớp" })));
    expect(await screen.findByText("Lớp Toán 8 đại số, 1 buổi từ 20/11 đến 20/11/2030")).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions`);
    expect(server.unexpected).toEqual([]);
  });
});

describe("class list route", () => {
  it("the Lớp học tab opens the list, 'Xem lớp' opens CL01 and back returns to the list", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /students/{studentId}/needs": () => json(200, { items: [], nextCursor: null }),
      "GET /me/offers": () => json(200, { items: [], nextCursor: null }),
      "GET /students/{studentId}/calendar": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [{ class: { ...CLASS, state: "ACTIVE" }, nextSession: SESSION }], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: "/parent" });

    await act(async () => fireEvent.press(await screen.findByRole("tab", { name: "Lớp học" })));
    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText("Đang học")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lớp" })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}`);
    expect(await screen.findByText("Củng cố hằng đẳng thức.")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/classes");
  });
});

describe("choosing another child on a class screen (Codex review of #295)", () => {
  const serve = () =>
    mockApi({
      "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
      "GET /students/{studentId}/needs": () => json(200, { items: [], nextCursor: null }),
      "GET /students/{studentId}/calendar": () => json(404, {}),
      "GET /me/offers": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /me/classes": (request) =>
        new URL(request.url).searchParams.get("studentId") === MINH.id
          ? json(200, { items: [{ class: { ...CLASS, state: "ACTIVE" }, nextSession: SESSION }], nextCursor: null })
          : json(200, { items: [], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
    });

  async function toSessionsThenOtherChild() {
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lớp" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lịch lớp" })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions`);
    await screen.findByText("Toán 8, 1 buổi từ 20/11 đến 20/11/2030");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })));
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })));
    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText("Bảo Ngọc chưa có lớp nào. Lớp sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị.")).toBeOnTheScreen();
  }

  it("from the list: goes back down to the list, with no class screen of the other child left", async () => {
    storeSession(fakeSession("PARENT"));
    server = serve();
    await renderRouter("./src/app", { initialUrl: "/parent/classes" });

    await toSessionsThenOtherChild();

    expect(router.canGoBack()).toBe(false);
  });

  it("from a link to CL02: the list replaces the class screens", async () => {
    storeSession(fakeSession("PARENT"));
    server = serve();
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lịch lớp" })));
    await screen.findByText("Toán 8, 1 buổi từ 20/11 đến 20/11/2030");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })));
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })));

    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText(/^Bảo Ngọc chưa có lớp nào/)).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });

  it("from PH01's 'Buổi sắp tới' to CL02: back from the other child's list returns to PH01, not to the old class", async () => {
    storeSession(fakeSession("PARENT"));
    server = serve();
    await renderRouter("./src/app", { initialUrl: "/parent" });
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lịch của Minh An" })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions`);
    await screen.findByText("Toán 8, 1 buổi từ 20/11 đến 20/11/2030");

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })));
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })));
    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText(/^Bảo Ngọc chưa có lớp nào/)).toBeOnTheScreen();

    await act(async () => router.back());
    expect(screen).toHavePathname("/parent");
  });
});

describe("CL03, CL01 goals/end and CL04 routes", () => {
  it("navigates from CL01 to goals, end class, and schedule changes, and from CL02 to session change and tutor log", async () => {
    const withEtag = (status: number, body: unknown, etag = '"1"') =>
      new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ETag: etag } });
    const startMs = Date.now() - 2 * 60 * 60 * 1000;
    const PAST = {
      ...SESSION,
      id: "00000000-0000-4000-8000-000000000002",
      ordinal: 2,
      during: {
        start: new Date(startMs).toISOString(),
        end: new Date(startMs + 90 * 60 * 1000).toISOString(),
      },
    };
    const ACTIVE_CLASS = { ...CLASS, state: "ACTIVE" };
    storeSession(fakeSession("TUTOR"));
    server = mockApi({
      "GET /classes/{classId}": () => withEtag(200, ACTIVE_CLASS, '"1"'),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST, SESSION], nextCursor: null }),
      "GET /classes/{classId}/goal-versions": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/schedule-change-requests": () => json(200, { items: [], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}` });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Đổi mục tiêu & lịch sử ›" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/goals`);
    expect(await screen.findByRole("header", { name: "Mục tiêu lớp học" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Kết thúc lớp" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/end`);
    expect(await screen.findByRole("header", { name: "Kết thúc lớp học" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lịch lớp" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Đổi, hủy và học bù ›" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/schedule-changes`);
    expect(await screen.findByText("Lớp chưa có đề nghị đổi lịch hoặc học bù nào.")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: /Buổi 2 trên 2/ })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Nhật ký chuyên môn" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions/${PAST.id}/log`);
    expect(await screen.findByRole("header", { name: "Nhật ký buổi 2" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Tuần sau" })));
    // Jump directly to change route for future session
    await act(async () => router.push(`/tutor/classes/${CLASS_ID}/sessions/${SESSION.id}/change`));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions/${SESSION.id}/change`);
    expect(await screen.findByRole("header", { name: "Thay đổi buổi học" })).toBeOnTheScreen();
  });

  it("navigates from parent CL02 started session to CL05 attendance confirmation", async () => {
    const startMs = Date.now() - 2 * 60 * 60 * 1000;
    const PAST = {
      ...SESSION,
      id: "00000000-0000-4000-8000-000000000002",
      ordinal: 2,
      during: {
        start: new Date(startMs).toISOString(),
        end: new Date(startMs + 90 * 60 * 1000).toISOString(),
      },
    };
    const ACTIVE_CLASS = { ...CLASS, state: "ACTIVE" };
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, ACTIVE_CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /sessions/{sessionId}/lesson-log": () =>
        new Response(
          JSON.stringify({
            id: "11111111-1111-4111-8111-111111111111",
            classId: CLASS_ID,
            sessionId: PAST.id,
            version: 1,
            headRevision: 2,
            status: "PUBLISHED",
            reportedAttendance: "PRESENT",
            actualDuring: PAST.during,
            taughtContent: "Ôn tập hằng đẳng thức.",
            professionalFeedback: "",
            nextPlan: "",
            publishedAt: "2026-11-18T13:00:00Z",
            attendanceState: "PENDING",
            eligibleForNewAiContext: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json", ETag: '"2"' } },
        ),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}/sessions` });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: /Buổi 2 trên 1/ })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xác nhận tham gia buổi" })));

    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions/${PAST.id}/confirm`);
    expect(await screen.findByText("Ôn tập hằng đẳng thức.")).toBeOnTheScreen();
  });
});
