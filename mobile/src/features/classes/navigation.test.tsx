import { router } from "expo-router";
import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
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

// FK-16: leave a class-bound screen before changing the globally selected child.
async function openStudentChooser() {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    await waitFor(() => expect(screen.queryByRole("button", { name: /Đổi con/ }) ?? screen.queryByRole("button", { name: "Quay lại" })).toBeTruthy());
    const chooser = screen.queryByRole("button", { name: /Đổi con/ });
    if (chooser) { await act(async () => fireEvent.press(chooser)); return; }
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
  }
  throw new Error("Student chooser was not reachable from the top-level screen");
}
async function chooseOtherChild() {
  await openStudentChooser();
  await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })));
  const classesTab = screen.queryByRole("tab", { name: "Lớp học" });
  if (classesTab) await act(async () => fireEvent.press(classesTab));
}

describe("CL02 routes", () => {
  it("opens a class's sessions for the parent", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}/sessions` });

    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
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
  ] as const)("after leaving the class for the top-level switcher, %s", async (_, name, role, pathname) => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}/sessions` });
    await screen.findByRole("tab", { name: "Lịch học", selected: true });

    await openStudentChooser();
    await act(async () => fireEvent.press(screen.getByRole(role, { name })));

    expect(screen).toHavePathname(pathname);
  });

  it("opens a class's sessions for the tutor", async () => {
    storeSession(fakeSession("TUTOR"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}/sessions` });

    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions`);
    expect(server.unexpected).toEqual([]);
  });
});

describe("CL01 routes", () => {
  it("opens a class for the parent and goes on to its sessions", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });

    expect(await screen.findByRole("button", { name: "Xem thỏa thuận ›" })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Lớp học" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lịch lớp" })));
    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions`);

    // Back from CL02 returns to the class it came from.
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}`);
  });

  it("opened from a link, back lands on the class list", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });
    await screen.findByRole("button", { name: "Xem thỏa thuận ›" });

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText("Minh An chưa có lớp nào. Lớp sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị.")).toBeOnTheScreen();
  });

  it("leaving CL01 and choosing another child opens that child's class list", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });
    await screen.findByRole("button", { name: "Xem thỏa thuận ›" });

    await chooseOtherChild();

    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText("Bảo Ngọc chưa có lớp nào. Lớp sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị.")).toBeOnTheScreen();
    const read = server.requests.map((r) => new URL(r.url)).filter((url) => url.pathname.endsWith("/me/classes")).at(-1);
    expect(read?.searchParams.get("studentId")).toBe(NGOC.id);
  });

  it("opens a class for the tutor, named by the student, and goes on to its sessions", async () => {
    storeSession(fakeSession("TUTOR"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}` });

    expect(await screen.findByText("Minh An · Lớp 8")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lịch lớp" })));
    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions`);
    expect(server.unexpected).toEqual([]);
  });
});

describe("class list route", () => {
  it("the Lớp học tab opens the list, 'Xem lớp' opens CL01 and back returns to the list", async () => {
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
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
    expect(await screen.findByRole("button", { name: "Xem thỏa thuận ›" })).toBeOnTheScreen();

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
    await screen.findByRole("tab", { name: "Lịch học", selected: true });
    await chooseOtherChild();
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
    await screen.findByRole("tab", { name: "Lịch học", selected: true });

    await chooseOtherChild();

    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText(/^Bảo Ngọc chưa có lớp nào/)).toBeOnTheScreen();
    expect(router.canGoBack()).toBe(false);
  });

  it("from PH01 to CL02: leaving before switching child never leaves the old class in history", async () => {
    storeSession(fakeSession("PARENT"));
    server = serve();
    await renderRouter("./src/app", { initialUrl: "/parent" });
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lịch của Minh An" })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions`);
    await screen.findByRole("tab", { name: "Lịch học", selected: true });

    await chooseOtherChild();
    expect(screen).toHavePathname("/parent/classes");
    expect(await screen.findByText(/^Bảo Ngọc chưa có lớp nào/)).toBeOnTheScreen();

    expect(router.canGoBack()).toBe(false);
    expect(screen).toHavePathname("/parent/classes");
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
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => withEtag(200, ACTIVE_CLASS, '"1"'),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST, SESSION], nextCursor: null }),
      "GET /classes/{classId}/goal-versions": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/schedule-change-requests": () => json(200, { items: [], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}` });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem thỏa thuận ›" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Đổi mục tiêu & lịch sử ›" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/goals`);
    expect(await screen.findByRole("header", { name: "Mục tiêu lớp học" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Kết thúc lớp" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/end`);
    expect(await screen.findByRole("header", { name: "Kết thúc lớp học" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lịch lớp" })));
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Tiến độ" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Đổi, hủy và học bù" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/schedule-changes`);
    expect(await screen.findByText("Hiện không có đề nghị nào đang chờ phản hồi.")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem tất cả" })));
    expect(await screen.findByText("Lớp chưa có đề nghị đổi lịch hoặc học bù nào.")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại" })));
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Xem lịch lớp" })));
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
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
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

  it("opens PH10 from parent CL01, opens tutor PH10 from tutor CL01 into CL04, and opens COM03 from disputed CL05", async () => {
    const startMs = Date.now() - 2 * 60 * 60 * 1000;
    const PAST = {
      ...SESSION,
      id: "00000000-0000-4000-8000-000000000002",
      ordinal: 2,
      resultState: "DISPUTED",
      during: {
        start: new Date(startMs).toISOString(),
        end: new Date(startMs + 90 * 60 * 1000).toISOString(),
      },
    };
    const ACTIVE_CLASS = { ...CLASS, state: "ACTIVE" };
    const progress = {
      studentId: MINH.id,
      classId: CLASS_ID,
      from: "2026-10-21T17:00:00Z",
      to: "2026-11-18T17:00:00Z",
      asOf: "2026-11-18T10:00:00Z",
      definitionVersion: "R0-v1",
      dataRevision: "rev-1",
      arrivedSessionCounts: {
        completed: 0,
        absent: 0,
        cancelled: 0,
        awaitingTutor: 0,
        awaitingParent: 0,
        disputed: 1,
      },
      notYetDueSessions: 0,
      updateRatio: { numerator: 0, denominator: 1, value: 0, status: "AVAILABLE" },
      assignmentCount: 0,
      submissionAttemptCount: 0,
      reviewedAttemptCount: 0,
      sourceSessionIds: [PAST.id],
      dataCompleteness: "COMPLETE",
      notice: "Dữ kiện xác nhận; không suy ra học lực hoặc mức tiến bộ.",
    };

    // 1. Parent CL01 -> PH10 progress
    storeSession(fakeSession("PARENT"));
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, ACTIVE_CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /students/{studentId}/classes/{classId}/progress": () => json(200, progress),
      "GET /me/classes": () => json(200, { items: [{ class: ACTIVE_CLASS, nextSession: null }], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () =>
        new Response(
          JSON.stringify({
            id: "11111111-1111-4111-8111-111111111111",
            classId: CLASS_ID,
            sessionId: PAST.id,
            version: 1,
            headRevision: 3,
            status: "PUBLISHED",
            reportedAttendance: "PRESENT",
            actualDuring: PAST.during,
            taughtContent: "Ôn tập hằng đẳng thức.",
            professionalFeedback: "",
            nextPlan: "",
            publishedAt: "2026-11-18T13:00:00Z",
            attendanceState: "DISPUTED",
            eligibleForNewAiContext: false,
          }),
          { status: 200, headers: { "Content-Type": "application/json", ETag: '"3"' } },
        ),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Tiến trình học ›" })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/progress`);
    expect(await screen.findByRole("header", { name: "Tiến trình học" })).toBeOnTheScreen();
    expect(await screen.findByText("0/1 buổi đã đến hạn")).toBeOnTheScreen();

    // 2. Disputed CL05 -> COM03 /parent/support/new prefilled with Tranh chấp buổi học and classId
    await act(async () => fireEvent.press(screen.getByRole("button", { name: /Buổi 2 trên 1/ })));
    expect(screen).toHavePathname(`/parent/classes/${CLASS_ID}/sessions/${PAST.id}/confirm`);
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Gửi yêu cầu hỗ trợ ›" })));
    expect(screen).toHavePathname("/parent/support/new");
    expect(await screen.findByRole("header", { name: "Tạo yêu cầu hỗ trợ" })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Tranh chấp buổi học" })).toBeChecked();
    expect(await screen.findByRole("radio", { name: /^Lớp Toán 8 · / })).toBeChecked();

    // 3. Tutor CL01 -> Tutor PH10 (no /students or /public-profile) -> Tutor CL04 session log
    clearStore();
    storeSession(fakeSession("TUTOR"));
    server.restore();
    server = mockApi({
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}": () => json(200, ACTIVE_CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST], nextCursor: null }),
      "GET /students/{studentId}/classes/{classId}/progress": () => json(200, progress),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () => new Response(JSON.stringify({ sessionId: PAST.id, status: "PUBLISHED", professionalFeedback: "", publishedAt: null }), { status: 200, headers: { "Content-Type": "application/json", ETag: '"3"' } }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}` });

    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Tiến trình học ›" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/progress`);
    expect(await screen.findByRole("header", { name: "Tiến trình học" })).toBeOnTheScreen();
    expect(await screen.findByText("Toán 8 · Minh An")).toBeOnTheScreen();
    expect(await screen.findByText("0/1 buổi đã đến hạn")).toBeOnTheScreen();
    expect(server.requests.some((r) => r.url.includes("/students?") || r.url.endsWith("/students"))).toBe(false);
    expect(server.requests.some((r) => r.url.includes("public-profile"))).toBe(false);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: /Buổi 2 trên 1/ })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/sessions/${PAST.id}/log`);
    expect(await screen.findByRole("header", { name: "Nhật ký buổi 2" })).toBeOnTheScreen();
    expect(server.unexpected).toEqual([]);
  });
});
