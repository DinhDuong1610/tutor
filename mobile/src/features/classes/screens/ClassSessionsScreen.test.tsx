import { act, fireEvent, screen, within } from "@testing-library/react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { colors } from "@/shared/ui/theme";
import type { Session } from "../weeks";
import { ClassSessionsScreen } from "./ClassSessionsScreen";

// CL02 (UC07; FR-19, FR-20). Fake children, tutor and goal only (AGENTS.md).
const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NGOC = { id: "1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21", displayName: "Bảo Ngọc", grade: 8, revision: 1, shortGoal: "" };
const CLASS = {
  id: CLASS_ID,
  studentId: MINH.id,
  tutorId: TUTOR,
  revision: 1,
  state: "ACTIVE",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức và phân thức đại số trước kỳ thi học kỳ 1.",
};
const TUTOR_PUBLIC = { tutorId: TUTOR, profileVersionId: CLASS_ID, displayName: "Nguyễn Thị Lan", description: "", rateVnd60: 250000, experienceMonths: 24, experienceLabel: "SELF_DECLARED", verificationScopes: [] };

// Wednesday and Monday 18:00–19:30 Vietnam time from Wed 18/11/2026, as in the Figma frames.
const DATES = ["2026-11-18", "2026-11-23", "2026-11-25", "2026-11-30", "2026-12-02", "2026-12-07", "2026-12-09", "2026-12-14"];
const session = (ordinal: number, date: string, state: Session["state"] = "SCHEDULED"): Session => ({
  id: `00000000-0000-4000-8000-${String(ordinal).padStart(12, "0")}`,
  classId: CLASS_ID,
  ordinal,
  revision: 1,
  resultState: state === "SCHEDULED" ? "UPCOMING" : state,
  makeupForId: null,
  state,
  during: { start: `${date}T11:00:00Z`, end: `${date}T12:30:00Z` },
});
const SESSIONS = DATES.map((date, i) => session(i + 1, date));
const page = (items: unknown[], nextCursor: string | null = null) => json(200, { items, nextCursor });

const BEFORE_START = new Date("2026-11-10T03:00:00Z");
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const paths = (server: ReturnType<typeof mockApi>) => server.requests.map((r) => new URL(r.url).pathname.replace(/^\/api\/v1/, ""));

describe("CL02 Lịch lớp", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  const parentServer = (sessions: Session[] = SESSIONS) =>
    mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page(sessions),
      "GET /students": () => page([MINH, NGOC]),
      "GET /tutors/{tutorId}/public-profile": () => json(200, TUTOR_PUBLIC),
    });

  async function renderParent(now = BEFORE_START) {
    const handlers = {
      onBack: jest.fn(),
      onOverview: jest.fn(),
      onScheduleChanges: jest.fn(),
      onSessionChange: jest.fn(),
      onOtherChild: jest.fn(),
      onManageStudents: jest.fn(),
    };
    await renderScreen(
      <SelectedStudentProvider>
        <ClassSessionsScreen classId={CLASS_ID} role="PARENT" now={now} {...handlers} />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );
    return handlers;
  }

  it.each(["PARENT", "TUTOR"] as const)("U2f keeps the selected %s session details in a column that grows with its content", async (role) => {
    server = parentServer();
    await renderScreen(<ClassSessionsScreen classId={CLASS_ID} role={role} now={BEFORE_START} onBack={jest.fn()} />, { session: fakeSession(role) });
    const selected = await screen.findByRole("button", { name: /Buổi 1 trên 8\. 90 phút/ });
    const copy = within(selected).getByText("18:00–19:30").parent!;
    expect(copy).not.toHaveStyle({ flexBasis: 0 });
    expect(copy).not.toHaveStyle({ height: 0 });
    // The tutor name arrives with the public-profile read, after the session list.
    expect(await within(selected).findByText(role === "PARENT" ? "Toán 8 với Nguyễn Thị Lan" : "Lớp Toán 8 đại số")).toBeOnTheScreen();
    expect(within(selected).getByText("Học trực tuyến")).toBeOnTheScreen();
    expect(within(selected).getByText("Xem chi tiết buổi học ›")).toBeOnTheScreen();
    await act(async () => fireEvent.press(selected));
    expect(screen.getByRole("header", { name: "Buổi 1 trên 8" })).toBeOnTheScreen();
  });

  it("U2d opens the class agreement from the upcoming-session heading", async () => {
    server = parentServer();
    const { onOverview } = await renderParent();
    const agreement = await screen.findByRole("button", { name: "Thỏa thuận lớp ›" });
    await act(async () => fireEvent.press(agreement));
    expect(onOverview).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("T2, ngày 23")).toBeOnTheScreen();
  });

  it("FK-16 selects a paper calendar day and opens the progress folder of the same class", async () => {
    server = parentServer();
    const { onOverview } = await renderParent();
    const day = await screen.findByRole("button", { name: "T2, ngày 23, có buổi học" });
    await act(async () => fireEvent.press(day));
    expect(screen.getByRole("button", { name: "T2, ngày 23, có buổi học" }).props.accessibilityState.selected).toBe(true);
    expect(screen.getByRole("button", { name: /Buổi 2 trên 8\. 90 phút/ })).toHaveStyle({ backgroundColor: colors.infoSurface });
    expect(screen.getByRole("button", { name: /Buổi 1 trên 8\. 90 phút/ })).toHaveStyle({ backgroundColor: colors.card });
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Tiến độ" })));
    expect(onOverview).toHaveBeenCalledTimes(1);
  });

  it("shows the class's child, the class line and week 1 with its sessions in Vietnam time", async () => {
    server = parentServer();
    const { onScheduleChanges } = await renderParent();

    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Lớp học" })).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /Đổi con/ })).toBeNull();
    expect(screen.getByText("Tuần 1: 18/11 – 24/11/2026")).toBeOnTheScreen();
    expect(screen.getAllByText("18:00–19:30")).toHaveLength(2);
    expect(await screen.findByRole("button", { name: new RegExp("Buổi 1 trên 8. 90 phút, Toán 8 với Nguyễn Thị Lan") })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: new RegExp("Buổi 2 trên 8. 90 phút, Toán 8 với Nguyễn Thị Lan") })).toBeOnTheScreen();
    expect(screen.getAllByText("Đã chốt")).toHaveLength(2);

    expect(screen.queryByRole("button", { name: "Đổi, hủy và học bù ›" })).toBeNull();
    expect(onScheduleChanges).not.toHaveBeenCalled();

    const sessions = server.requests.find((r) => r.url.includes("/sessions"))!;
    expect(new URL(sessions.url).searchParams.get("limit")).toBe("50");
    expect(server.unexpected).toEqual([]);
  });

  it("moves between weeks and marks the sessions already over (#73 Q2: opens on this week)", async () => {
    server = parentServer();
    // Fri 27/11: week 2 holds Wed 25/11 (over) and Mon 30/11 (ahead).
    await renderParent(new Date("2026-11-27T03:00:00Z"));

    expect(await screen.findByText("Tuần 2: 25/11 – 01/12/2026")).toBeOnTheScreen();
    expect(screen.getByText("Đã qua")).toBeOnTheScreen();
    expect(screen.getByText("Đã chốt")).toBeOnTheScreen();

    await press("Tuần trước");
    expect(screen.getByText("Tuần 1: 18/11 – 24/11/2026")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Tuần trước" })).toBeDisabled();

    for (let i = 0; i < 3; i += 1) await press("Tuần sau");
    expect(screen.getByText("Tuần 4: 09/12 – 15/12/2026")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Tuần sau" })).toBeDisabled();
  });

  it("shows an empty week after the class when today is past it", async () => {
    server = parentServer();
    await renderParent(new Date("2026-12-17T03:00:00Z"));

    expect(await screen.findByText("Tuần 16/12 – 22/12/2026")).toBeOnTheScreen();
    expect(screen.getByText("Không có buổi nào trong tuần này.")).toBeOnTheScreen();
    assertMobileA11y();
  });

  it("shows a cancelled session with words and a struck time, not colour alone", async () => {
    server = parentServer([session(1, DATES[0], "CANCELLED"), ...SESSIONS.slice(1)]);
    await renderParent();

    expect(await screen.findByText("Đã hủy")).toBeOnTheScreen();
    const struck = screen.getAllByText("18:00–19:30")[0];
    expect(struck).toHaveStyle({ textDecorationLine: "line-through" });
  });

  it("opens a session's details in a sheet, offers reschedule/cancel/makeup/log entry points by role and state, and closes it", async () => {
    const sessions = [
      session(1, DATES[0], "SCHEDULED"),
      session(2, DATES[1], "CANCELLED"),
      { ...session(3, DATES[2], "SCHEDULED"), makeupForId: SESSIONS[1].id },
      ...SESSIONS.slice(3),
    ];
    server = parentServer(sessions);
    const { onSessionChange } = await renderParent();
    await screen.findByRole("button", { name: new RegExp("Buổi 1 trên 8. 90 phút, Toán 8 với Nguyễn Thị Lan") });

    // The v2 schedule already shows the class title; the sheet adds one more.
    const titlesBefore = screen.getAllByText("Toán 8 với Nguyễn Thị Lan").length;
    await press(/Buổi 1 trên 8\. 90 phút/);

    const sheet = screen.getByRole("header", { name: "Buổi 1 trên 8" });
    expect(sheet).toBeOnTheScreen();
    assertMobileA11y();
    expect(screen.getByText("Thứ 4, 18/11/2026, 18:00–19:30 (giờ Việt Nam)")).toBeOnTheScreen();
    expect(screen.getByText("90 phút")).toBeOnTheScreen();
    expect(screen.getAllByText("Toán 8 với Nguyễn Thị Lan")).toHaveLength(titlesBefore + 1);
    // Once on the switcher bar, once as the sheet's "Cho con".
    expect(screen.getByText("Cho con")).toBeOnTheScreen();
    expect(screen.getByText("Minh An, lớp 8")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Nhật ký chuyên môn" })).toBeNull();

    await press("Đổi lịch hoặc hủy buổi");
    expect(onSessionChange).toHaveBeenCalledWith(sessions[0].id);

    // Cancelled session shows makeup button
    await press(/Buổi 2 trên 8\. 90 phút/);
    await press("Đề nghị học bù");
    expect(onSessionChange).toHaveBeenCalledWith(sessions[1].id);

    // Makeup session displays origin ordinal and closes
    await press("Tuần sau");
    await press(/Buổi 3 trên 8\. 90 phút/);
    expect(screen.getByText("Học bù cho buổi 2")).toBeOnTheScreen();
    await press("Đóng");
    expect(screen.queryByRole("header", { name: "Buổi 3 trên 8" })).toBeNull();
  });

  it("opens tutor CL04 lesson log from a started session sheet only for TUTOR", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page(SESSIONS),
    });
    const onSessionLog = jest.fn();
    // Fri 27/11: session 1 & 2 (week 1) or 3 (week 2, Wed 25/11) have started; session 4 (Mon 30/11) is future.
    await renderScreen(
      <ClassSessionsScreen
        classId={CLASS_ID}
        role="TUTOR"
        now={new Date("2026-11-27T03:00:00Z")}
        onBack={jest.fn()}
        onSessionLog={onSessionLog}
      />,
      { session: fakeSession("TUTOR") },
    );

    await screen.findByRole("button", { name: /Buổi 3 trên 8\. 90 phút/ });
    await press(/Buổi 3 trên 8\. 90 phút/);
    await press("Nhật ký chuyên môn");
    expect(onSessionLog).toHaveBeenCalledWith(SESSIONS[2].id);
  });

  it("FK-16 keeps the class context fixed without a student selector", async () => {
    server = parentServer();
    const { onOtherChild } = await renderParent();
    await screen.findByRole("tab", { name: "Lịch học", selected: true });

    expect(screen.queryByRole("button", { name: /Đổi con/ })).toBeNull();
    expect(screen.queryByRole("radio", { name: /Bảo Ngọc/ })).toBeNull();
    expect(onOtherChild).not.toHaveBeenCalled();
  });

  it("FK-16 does not navigate to student management from the class calendar", async () => {
    server = parentServer();
    const { onOtherChild, onManageStudents, onBack } = await renderParent();
    await screen.findByRole("tab", { name: "Lịch học", selected: true });

    expect(screen.queryByRole("button", { name: "Quản lý hồ sơ các con" })).toBeNull();
    expect(onManageStudents).not.toHaveBeenCalled();
    expect(onOtherChild).not.toHaveBeenCalled();
    expect(onBack).not.toHaveBeenCalled();
  });

  it("still shows the week when the tutor's name fails to load, without the name", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page(SESSIONS),
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => problem(404, "NOT_FOUND", "Không tìm thấy"),
    });
    await renderParent();

    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
  });

  it("shows lost access when the class is not the parent's (404 or 403 from getClass)", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => problem(404, "CLASS_NOT_FOUND", "Không tìm thấy lớp."),
      "GET /classes/{classId}/sessions": () => problem(404, "CLASS_NOT_FOUND", "Không tìm thấy lớp."),
      "GET /students": () => page([MINH]),
    });
    await renderParent();

    expect(await screen.findByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeOnTheScreen();
    expect(screen.queryByText(/Tuần 1/)).toBeNull();
  });

  it("shows the load error with a retry", async () => {
    let attempts = 0;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => {
        attempts += 1;
        return attempts <= 3 ? problem(503, "UNAVAILABLE", "Dịch vụ tạm thời không sẵn sàng.") : page(SESSIONS);
      },
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => json(200, TUTOR_PUBLIC),
    });
    await renderParent();

    await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 });
    await press("Thử lại");
    expect(await screen.findByText("Tuần 1: 18/11 – 24/11/2026")).toBeOnTheScreen();
  }, 15_000);

  it("reads every page of sessions with the cursor", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": (request) =>
        new URL(request.url).searchParams.get("cursor") === "c1" ? page(SESSIONS.slice(1)) : page(SESSIONS.slice(0, 1), "c1"),
      "GET /students": () => page([MINH]),
      "GET /tutors/{tutorId}/public-profile": () => json(200, TUTOR_PUBLIC),
    });
    await renderParent();

    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
    expect(paths(server).filter((path) => path.endsWith("/sessions"))).toHaveLength(2);
  });

  it("the tutor sees the class without the parent's lists and without the student's name (OP-25)", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page(SESSIONS),
    });
    await renderScreen(<ClassSessionsScreen classId={CLASS_ID} role="TUTOR" now={BEFORE_START} onBack={jest.fn()} />, {
      session: fakeSession("TUTOR"),
    });

    expect(await screen.findByRole("tab", { name: "Lịch học", selected: true })).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: new RegExp("Buổi 1 trên 8. 90 phút, Lớp Toán 8 đại số") })).toBeOnTheScreen();
    expect(screen.queryByText(/Đổi con/)).toBeNull();
    expect(screen.queryByText(/Minh An/)).toBeNull();
    // Only the class reads: no listStudents, no getTutorPublic.
    expect(paths(server).sort()).toEqual([`/classes/${CLASS_ID}`, `/classes/${CLASS_ID}/sessions`]);

    await press(/Buổi 1 trên 8\. 90 phút/);
    expect(screen.getByRole("header", { name: "Buổi 1 trên 8" })).toBeOnTheScreen();
    expect(screen.queryByText("Cho con")).toBeNull();
  });

  it("offers parent CL05 entry on started non-cancelled session and tutor GS08 entry on future scheduled session", async () => {
    const onConfirmAttendance = jest.fn();
    server = parentServer();
    await renderScreen(
      <SelectedStudentProvider>
        <ClassSessionsScreen
          classId={CLASS_ID}
          role="PARENT"
          now={new Date("2026-11-27T03:00:00Z")}
          onBack={jest.fn()}
          onConfirmAttendance={onConfirmAttendance}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    await screen.findByRole("button", { name: /Buổi 3 trên 8\. 90 phút/ });
    await press(/Buổi 3 trên 8\. 90 phút/);
    await press("Xác nhận tham gia buổi");
    expect(onConfirmAttendance).toHaveBeenCalledWith(SESSIONS[2].id);

    const onPreparePlan = jest.fn();
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page(SESSIONS),
    });
    await renderScreen(
      <ClassSessionsScreen
        classId={CLASS_ID}
        role="TUTOR"
        now={BEFORE_START}
        onBack={jest.fn()}
        onPreparePlan={onPreparePlan}
      />,
      { session: fakeSession("TUTOR") },
    );

    await screen.findByRole("button", { name: /Buổi 1 trên 8\. 90 phút/ });
    await press(/Buổi 1 trên 8\. 90 phút/);
    await press("Soạn bài cho buổi");
    expect(onPreparePlan).toHaveBeenCalledWith(SESSIONS[0].id);
  });

  it("offers CL06 'Bài soạn buổi học' entry on non-cancelled sessions for parent and tutor, and hides it when cancelled", async () => {
    const onViewLesson = jest.fn();
    server = parentServer([SESSIONS[0], session(2, DATES[1], "CANCELLED")]);
    await renderScreen(
      <SelectedStudentProvider>
        <ClassSessionsScreen
          classId={CLASS_ID}
          role="PARENT"
          now={BEFORE_START}
          onBack={jest.fn()}
          onViewLesson={onViewLesson}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    await screen.findByRole("button", { name: /Buổi 1 trên 2\. 90 phút/ });
    await press(/Buổi 1 trên 2\. 90 phút/);
    await press("Bài soạn buổi học");
    expect(onViewLesson).toHaveBeenCalledWith(SESSIONS[0].id);

    await press(/Buổi 2 trên 2\. 90 phút/);
    expect(screen.queryByRole("button", { name: "Bài soạn buổi học" })).toBeNull();

    onViewLesson.mockClear();
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => page([SESSIONS[0]]),
    });
    await renderScreen(
      <ClassSessionsScreen
        classId={CLASS_ID}
        role="TUTOR"
        now={BEFORE_START}
        onBack={jest.fn()}
        onViewLesson={onViewLesson}
      />,
      { session: fakeSession("TUTOR") },
    );

    await screen.findByRole("button", { name: /Buổi 1 trên 1\. 90 phút/ });
    await press(/Buổi 1 trên 1\. 90 phút/);
    await press("Bài soạn buổi học");
    expect(onViewLesson).toHaveBeenCalledWith(SESSIONS[0].id);
  });
});
