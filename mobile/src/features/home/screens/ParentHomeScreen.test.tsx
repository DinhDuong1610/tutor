import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import { ParentHomeScreen } from "./ParentHomeScreen";

// Fake children only (AGENTS.md): no real names.
const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NGOC = { id: "1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21", displayName: "Bảo Ngọc", grade: 8, revision: 1, shortGoal: "" };

const page = (items: unknown[]) => json(200, { items, nextCursor: null });

function serve(routes: Parameters<typeof mockApi>[0]) {
  return mockApi({
    "GET /students/{studentId}/needs": () => page([]),
    "GET /students/{studentId}/calendar": () => problem(404, "CALENDAR_NOT_FOUND", "Chưa có lịch rảnh."),
    "GET /me/classes": () => page([]),
    "GET /me/offers": () => page([]),
    "GET /me/notifications": () => page([]),
    ...routes,
  });
}

async function renderHome(now = new Date("2026-11-19T02:00:00Z")) {
  const handlers = {
    onAddStudent: jest.fn(),
    onManageStudents: jest.fn(),
    onCreateNeed: jest.fn(),
    onContinueNeed: jest.fn(),
    onNotifications: jest.fn(),
    onClassSessions: jest.fn(),
    onOpenOffer: jest.fn(),
  };
  const { queryClient } = await renderScreen(
    <SelectedStudentProvider>
      <ParentHomeScreen {...handlers} now={now} />
    </SelectedStudentProvider>,
    { session: fakeSession("PARENT") },
  );
  return { ...handlers, queryClient };
}

const NEED_ID = "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32";
const COMPLETE = { goal: "Ôn tập phân thức đại số lớp 8.", durationMinutes: 90, frequencyPer7Days: 2, budgetVndSession: 400000, cycleStartDate: "2026-12-02" } as const;
function need(status: "DRAFT" | "CONFIRMED" | "CLOSED", draft: Record<string, unknown>) {
  return { id: NEED_ID, studentId: MINH.id, revision: 1, versionId: "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43", status, draft, studentCalendarId: null };
}

const OFFER_SCHEDULE = ["2026-11-18", "2026-11-23"].map((day) => ({
  start: new Date(`${day}T18:00:00+07:00`).toISOString(),
  end: new Date(`${day}T19:30:00+07:00`).toISOString(),
}));
let offerSeq = 0;
function anOffer(needId: string, tutorId: string, extra: Record<string, unknown> = {}) {
  offerSeq += 1;
  return {
    id: `1d2e3f4a-5b6c-4d7e-8f9a-0b1c2d3e4f${String(offerSeq).padStart(2, "0")}`,
    needId,
    needVersionId: "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43",
    revision: 1,
    state: "PENDING",
    tutorId,
    goalSnapshot: "Ôn tập phân thức đại số lớp 8.",
    durationMinutes: 90,
    frequencyPer7Days: 2,
    cycleStartDate: "2026-11-18",
    rateVnd60: 250000,
    priceVndSession: 375000,
    schedule: OFFER_SCHEDULE,
    sentAt: "2026-11-17T11:00:00Z",
    expiresAt: "2026-11-20T11:00:00Z",
    reasonCode: null,
    classId: null,
    ...extra,
  };
}
const note = (n: number, eventType: string, createdAt: string, read = false) => ({
  id: `2d9e6b50-4c73-4caf-9c65-8f3b2e4d10${String(n).padStart(2, "0")}`,
  eventType,
  targetType: eventType === "CLASS_CREATED" ? "CLASS" : "OFFER",
  targetId: "9f0e8d7c-6b5a-4c3d-8e2f-1a0b9c8d7e6f",
  targetVersion: "1",
  createdAt,
  read,
});

const switcher = (label: string) => screen.getByRole("button", { name: `Đổi con. Đang xem ${label}` });

describe("PH01 Trang chủ phụ huynh (v2)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("AC-UC02-02 shows BrandHeader with StudentChip for the first child and no owner in the request", async () => {
    server = serve({ "GET /students": () => page([MINH, NGOC]) });

    await renderHome();

    await waitFor(() => expect(screen.getByRole("header", { name: "Tổng quan học tập" })).toBeOnTheScreen());
    expect(await screen.findByText("TutorBridge")).toBeOnTheScreen();
    expect(await screen.findByText("Minh An")).toBeOnTheScreen();
    expect(screen.getByText("Lớp 8")).toBeOnTheScreen();
    expect(screen.getByText("Thứ 5, 19 Tháng 11 · Chào phụ huynh Minh An")).toBeOnTheScreen();
    expect(switcher("Minh An, lớp 8")).toBeOnTheScreen();
    expect(screen.getByTestId("icon-expand_more", { includeHiddenElements: true })).toBeOnTheScreen();
    const url = new URL(server.requests[0].url);
    expect([...url.searchParams.keys()].sort()).toEqual(["limit"]);
    expect(server.unexpected).toEqual([]);
    assertMobileA11y();
  });

  it("with no offer waiting and nothing unread, shows neither 'Việc đang chờ' nor 'Cập nhật mới nhất'", async () => {
    server = serve({
      "GET /students": () => page([MINH]),
      "GET /students/{studentId}/needs": () => page([need("CONFIRMED", COMPLETE)]),
    });

    await renderHome();
    await screen.findByText("Minh An");

    for (const block of ["Việc đang chờ", "Cập nhật mới nhất", "chưa có nhu cầu"]) {
      expect(screen.queryByText(block, { exact: false })).toBeNull();
    }
    expect(new Set(server.requests.map((request) => new URL(request.url).pathname))).toEqual(
      new Set([
        "/api/v1/students",
        `/api/v1/students/${MINH.id}/needs`,
        `/api/v1/students/${MINH.id}/calendar`,
        "/api/v1/me/classes",
        "/api/v1/me/offers",
        "/api/v1/me/notifications",
      ]),
    );
  });

  describe("#14 Buổi sắp tới (Đính, proposal A, 01/12/2026)", () => {
    const LAN = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
    const HA = "5a2f9c10-7b31-4c8e-9d42-1e6f3a7b8c90";
    const klass = (n: number, tutorId: string, state = "ACTIVE") => ({
      id: `3e0f7c61-5d84-4dba-8d76-90${String(n).padStart(10, "0")}`,
      studentId: MINH.id,
      studentDisplayName: "Minh An",
      tutorId,
      revision: 1,
      state,
      priceVndSession: 375000,
      durationMinutes: 90,
      effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
      goal: "Củng cố hằng đẳng thức.",
    });
    const next = (classId: string, date: string) => ({
      id: `00000000-0000-4000-8000-${date.replaceAll("-", "").padStart(12, "0")}`,
      classId,
      ordinal: 1,
      revision: 1,
      state: "SCHEDULED",
      resultState: "UPCOMING",
      makeupForId: null,
      during: { start: `${date}T11:00:00Z`, end: `${date}T12:30:00Z` },
    });
    const item = (n: number, tutorId: string, date: string | null, state = "ACTIVE") => {
      const cls = klass(n, tutorId, state);
      return { class: cls, nextSession: date ? next(cls.id, date) : null };
    };
    const tutors = (request: Request) =>
      json(200, {
        tutorId: request.url.includes(LAN) ? LAN : HA,
        profileVersionId: LAN,
        displayName: request.url.includes(LAN) ? "Nguyễn Thị Lan" : "Trần Văn Hà",
        description: "",
        rateVnd60: 250000,
        experienceMonths: 24,
        experienceLabel: "SELF_DECLARED",
        verificationScopes: [],
      });

    it("shows nearest class as TicketCard and up to two more below; 'Lịch tuần' and CTA open CL02 without calling /sessions", async () => {
      const classes = [item(1, LAN, "2026-12-09"), item(2, HA, "2026-11-25"), item(3, LAN, null), item(4, HA, "2026-12-02"), item(5, LAN, "2026-12-16")];
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/classes": () => page(classes),
        "GET /tutors/{tutorId}/public-profile": tutors,
      });
      const { onClassSessions } = await renderHome();

      expect(await screen.findByRole("header", { name: "Buổi học sắp tới" })).toBeOnTheScreen();
      expect(await screen.findByText("Gia sư Trần Văn Hà · 90 phút, Minh An học trực tuyến")).toBeOnTheScreen();
      expect(screen.getByText("18:00 – 19:30")).toBeOnTheScreen();
      expect(screen.getByText("Buổi 1")).toBeOnTheScreen();

      const extraCards = screen.getAllByRole("button", { name: /Đã chốt$/ });
      expect(extraCards.map((card) => card.props.accessibilityLabel)).toEqual([
        "T4 02/12, 18:00–19:30. 90 phút, Minh An học với Trần Văn Hà. Đã chốt",
        "T4 09/12, 18:00–19:30. 90 phút, Minh An học với Nguyễn Thị Lan. Đã chốt",
      ]);

      const reads = server.requests.map((r) => new URL(r.url)).filter((url) => url.pathname.endsWith("/me/classes"));
      expect(reads).toHaveLength(1);
      expect(reads[0].searchParams.get("studentId")).toBe(MINH.id);
      expect(server.requests.some((r) => r.url.includes("/sessions"))).toBe(false);

      await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem lịch của Minh An" })));
      expect(onClassSessions).toHaveBeenLastCalledWith(classes[1].class.id);

      await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem chi tiết buổi học ›" })));
      expect(onClassSessions).toHaveBeenLastCalledWith(classes[1].class.id);

      await act(async () => fireEvent.press(extraCards[1]));
      expect(onClassSessions).toHaveBeenLastCalledWith(classes[0].class.id);
      assertMobileA11y();
    });

    it("leaves 'Gia sư ...' out when the tutor's name cannot be read", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/classes": () => page([item(1, LAN, "2026-11-25")]),
        "GET /tutors/{tutorId}/public-profile": () => problem(404, "NOT_FOUND", "Không tìm thấy."),
      });
      await renderHome();

      expect(await screen.findByText("90 phút, Minh An học · Học trực tuyến")).toBeOnTheScreen();
    });

    it("says there is no session yet when no class has one left", async () => {
      server = serve({ "GET /students": () => page([MINH]), "GET /me/classes": () => page([item(1, LAN, null)]) });
      await renderHome();

      expect(
        await screen.findByText("Chưa có buổi học nào. Lịch sẽ hiện ở đây sau khi gia sư chấp nhận đề nghị và lớp được chốt."),
      ).toBeOnTheScreen();
      expect(screen.queryByRole("button", { name: /Xem lịch/ })).toBeNull();
    });

    it("a refused class read shows in the block only; the rest of the home stays", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/classes": () => problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền."),
      });
      await renderHome();

      expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
      expect(await screen.findByRole("header", { name: "Minh An chưa có nhu cầu học kèm." })).toBeOnTheScreen();
      expect(switcher("Minh An, lớp 8")).toBeOnTheScreen();
    });

    it("AC-UC02-01 the block follows the child being viewed", async () => {
      server = serve({
        "GET /students": () => page([MINH, NGOC]),
        "GET /me/classes": (request) =>
          new URL(request.url).searchParams.get("studentId") === MINH.id ? page([item(1, LAN, "2026-11-25")]) : page([]),
        "GET /tutors/{tutorId}/public-profile": tutors,
      });
      await renderHome();
      expect(await screen.findByText("Gia sư Nguyễn Thị Lan · 90 phút, Minh An học trực tuyến")).toBeOnTheScreen();

      await act(async () => fireEvent.press(switcher("Minh An, lớp 8")));
      await act(async () => fireEvent.press(screen.getByRole("radio", { name: /Bảo Ngọc/ })));

      expect(await screen.findByText(/^Chưa có buổi học nào\./)).toBeOnTheScreen();
      expect(screen.queryByText("Gia sư Nguyễn Thị Lan · 90 phút, Minh An học trực tuyến")).toBeNull();
    });

    it("reads every page of listClasses: a class on page two can hold the nearest session, and it is counted (Codex, #296)", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/classes": (request) =>
          new URL(request.url).searchParams.get("cursor") === "c1"
            ? page([item(2, HA, "2026-11-25")])
            : json(200, { items: [item(1, LAN, null)], nextCursor: "c1" }),
        "GET /tutors/{tutorId}/public-profile": tutors,
      });
      await renderHome();

      expect(await screen.findByText("Gia sư Trần Văn Hà · 90 phút, Minh An học trực tuyến")).toBeOnTheScreen();
      const reads = server.requests.map((r) => new URL(r.url)).filter((url) => url.pathname.endsWith("/me/classes"));
      expect(reads.map((url) => [url.searchParams.get("studentId"), url.searchParams.get("cursor")])).toEqual([
        [MINH.id, null],
        [MINH.id, "c1"],
      ]);
      await act(async () => fireEvent.press(switcher("Minh An, lớp 8")));
      expect(screen.getByRole("radio", { name: "Minh An. Lớp 8. Có 2 lớp đang học." })).toBeChecked();
    });

    it("INV-06 a refresh answering 403 drops the sessions and the count loaded before (Codex, #296)", async () => {
      let reads = 0;
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/classes": () => {
          reads += 1;
          return reads === 1 ? page([item(1, LAN, "2026-11-25")]) : problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền.");
        },
        "GET /tutors/{tutorId}/public-profile": tutors,
      });
      const { queryClient } = await renderHome();
      expect(await screen.findByText("Gia sư Nguyễn Thị Lan · 90 phút, Minh An học trực tuyến")).toBeOnTheScreen();

      await act(async () => queryClient.invalidateQueries({ queryKey: ["classes", "list"] }));

      expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
      expect(screen.queryByText("Gia sư Nguyễn Thị Lan · 90 phút, Minh An học trực tuyến")).toBeNull();
      await act(async () => fireEvent.press(switcher("Minh An, lớp 8")));
      expect(screen.getByRole("radio", { name: "Minh An. Lớp 8." })).toBeChecked();
    });

    it("Q3 the switcher counts each child's classes in progress, not offers", async () => {
      server = serve({
        "GET /students": () => page([MINH, NGOC]),
        "GET /me/classes": (request) =>
          new URL(request.url).searchParams.get("studentId") === MINH.id
            ? page([item(1, LAN, "2026-11-25"), item(2, HA, "2026-12-02", "WAITING")])
            : page([]),
        "GET /tutors/{tutorId}/public-profile": tutors,
      });
      await renderHome();
      await screen.findByText("Gia sư Nguyễn Thị Lan · 90 phút, Minh An học trực tuyến");

      await act(async () => fireEvent.press(switcher("Minh An, lớp 8")));

      expect(await screen.findByRole("radio", { name: "Minh An. Lớp 8. Có 1 lớp đang học." })).toBeChecked();
      expect(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })).not.toBeChecked();
    });

    it("leaves ENDED classes out of 'Buổi học sắp tới' and the switcher's active class count", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/classes": () => page([item(1, LAN, "2026-11-25"), item(2, HA, "2026-11-20", "ENDED")]),
        "GET /tutors/{tutorId}/public-profile": tutors,
      });
      await renderHome();

      expect(await screen.findByText("Gia sư Nguyễn Thị Lan · 90 phút, Minh An học trực tuyến")).toBeOnTheScreen();
      expect(screen.queryByText("Gia sư Trần Văn Hà · 90 phút, Minh An học trực tuyến")).toBeNull();
      await act(async () => fireEvent.press(switcher("Minh An, lớp 8")));
      expect(screen.getByRole("radio", { name: "Minh An. Lớp 8. Có 1 lớp đang học." })).toBeChecked();
    });
  });

  describe("#14 Việc đang chờ and Cập nhật mới nhất (Đính, Q2, 01/12/2026)", () => {
    const LAN = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
    const OTHER_NEED = "7a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
    const lan = () =>
      json(200, {
        tutorId: LAN,
        profileVersionId: LAN,
        displayName: "Nguyễn Thị Lan",
        description: "",
        rateVnd60: 250000,
        experienceMonths: 24,
        experienceLabel: "SELF_DECLARED",
        verificationScopes: [],
      });

    it("lists the child's offers waiting for a tutor in PH01's words, shows BentoStat countdown, and opens PH09's offer", async () => {
      const waiting = anOffer(NEED_ID, LAN);
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /students/{studentId}/needs": () => page([need("CONFIRMED", COMPLETE)]),
        "GET /me/offers": () =>
          page([
            waiting,
            anOffer(OTHER_NEED, LAN),
            anOffer(NEED_ID, LAN, { state: "REJECTED", reasonCode: "DECLINED" }),
            anOffer(NEED_ID, LAN, { state: "EXPIRED" }),
          ]),
        "GET /tutors/{tutorId}/public-profile": lan,
      });
      const { onOpenOffer } = await renderHome(new Date("2026-11-18T03:00:00Z"));

      expect(await screen.findByText("Đề nghị gửi Nguyễn Thị Lan")).toBeOnTheScreen();
      expect(screen.getByText("1 đề nghị chờ")).toBeOnTheScreen();
      expect(screen.getByRole("header", { name: "Việc đang chờ" })).toBeOnTheScreen();
      expect(screen.getByText("Đang chờ gia sư trả lời")).toBeOnTheScreen();
      expect(
        screen.getByText("Hết hạn lúc 18:00 20/11/2026 (còn 56 giờ). Chưa giữ chỗ cho tới khi gia sư chấp nhận."),
      ).toBeOnTheScreen();
      expect(screen.getAllByRole("button", { name: "Xem đề nghị ›" })).toHaveLength(1);
      expect(screen.getAllByText("56h")).toHaveLength(2);

      await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem đề nghị ›" })));
      expect(onOpenOffer).toHaveBeenCalledWith(waiting.id);
    });

    it("shows the newest unread notifications only inside InboxSheet, at most three, and opens COM01", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/notifications": () =>
          page([
            note(1, "OFFER_REJECTED", "2026-11-18T02:15:00Z"),
            note(2, "CLASS_CREATED", "2026-11-17T14:02:00Z"),
            note(3, "OFFER_EXPIRED", "2026-11-16T11:00:00Z", true),
            note(4, "OFFER_EXPIRED", "2026-11-15T11:00:00Z"),
            note(5, "CLASS_CREATED", "2026-11-14T11:00:00Z"),
          ]),
      });
      const { onNotifications } = await renderHome();

      expect(await screen.findByRole("header", { name: "Cập nhật mới nhất" })).toBeOnTheScreen();
      expect(screen.getByText("3 mới")).toBeOnTheScreen();
      expect(screen.getByText("Gia sư đã trả lời đề nghị của bạn")).toBeOnTheScreen();
      expect(screen.getByLabelText(new RegExp("Chưa đọc, 09:15 18/11/2026$"))).toBeOnTheScreen();
      expect(screen.getByText("Lớp học đã được chốt")).toBeOnTheScreen();
      expect(screen.getByLabelText(new RegExp("Chưa đọc, 21:02 17/11/2026$"))).toBeOnTheScreen();
      expect(screen.getByText("Một đề nghị của bạn đã hết hạn")).toBeOnTheScreen();
      expect(screen.getAllByLabelText(/, Chưa đọc, /)).toHaveLength(3);
      expect(screen.queryByLabelText(new RegExp("Chưa đọc, 18:00 16/11/2026$"))).toBeNull();
      expect(screen.queryByLabelText(new RegExp("Chưa đọc, 18:00 14/11/2026$"))).toBeNull();
      expect(server.requests.some((r) => r.method === "POST")).toBe(false);

      await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem tất cả thông báo" })));
      expect(onNotifications).toHaveBeenCalledTimes(1);
    });

    it("shows Lát 2 unread notification titles in 'Cập nhật mới nhất' on PH01", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/notifications": () =>
          page([
            note(1, "LESSON_LOG_PUBLISHED", "2026-11-18T02:15:00Z"),
            note(2, "SCHEDULE_CHANGE_PENDING", "2026-11-17T14:02:00Z"),
            note(3, "CLASS_GOAL_PROPOSED", "2026-11-16T11:00:00Z"),
          ]),
      });
      await renderHome();

      expect(await screen.findByText("Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận")).toBeOnTheScreen();
      expect(screen.getByText("Có đề xuất đổi lịch, cần bạn trả lời")).toBeOnTheScreen();
      expect(screen.getByText("Có đề xuất đổi mục tiêu lớp, cần bạn duyệt")).toBeOnTheScreen();
    });

    it("reads the next inbox page when the first holds fewer than three unread (Codex, #297)", async () => {
      const readPage = Array.from({ length: 3 }, (_, i) => note(10 + i, "CLASS_CREATED", "2026-11-18T02:15:00Z", true));
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/notifications": (request) =>
          new URL(request.url).searchParams.get("cursor") === "n2"
            ? page([note(20, "OFFER_EXPIRED", "2026-11-15T11:00:00Z")])
            : json(200, { items: readPage, nextCursor: "n2" }),
      });
      await renderHome();

      expect(await screen.findByText("Một đề nghị của bạn đã hết hạn")).toBeOnTheScreen();
      expect(screen.getAllByLabelText(/, Chưa đọc, /)).toHaveLength(1);
      const reads = server.requests.map((r) => new URL(r.url)).filter((url) => url.pathname.endsWith("/me/notifications"));
      expect(reads.map((url) => url.searchParams.get("cursor"))).toEqual([null, "n2"]);
    });

    it("stops reading the inbox once three unread ones are found", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/notifications": () =>
          json(200, {
            items: [note(1, "CLASS_CREATED", "2026-11-18T02:15:00Z"), note(2, "CLASS_CREATED", "2026-11-17T02:15:00Z"), note(3, "CLASS_CREATED", "2026-11-16T02:15:00Z")],
            nextCursor: "n2",
          }),
      });
      await renderHome();

      expect(await screen.findAllByLabelText(/, Chưa đọc, /)).toHaveLength(3);
      expect(server.requests.filter((r) => r.url.includes("/me/notifications"))).toHaveLength(1);
    });

    it("INV-06 a refresh answering 403 drops the offers and notifications loaded before (Codex, #297)", async () => {
      const reads = { offers: 0, notifications: 0 };
      const refusedAfterFirst = (key: keyof typeof reads, body: () => Response) => () => {
        reads[key] += 1;
        return reads[key] === 1 ? body() : problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền.");
      };
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /students/{studentId}/needs": () => page([need("CONFIRMED", COMPLETE)]),
        "GET /me/offers": refusedAfterFirst("offers", () => page([anOffer(NEED_ID, LAN)])),
        "GET /me/notifications": refusedAfterFirst("notifications", () => page([note(1, "CLASS_CREATED", "2026-11-17T14:02:00Z")])),
        "GET /tutors/{tutorId}/public-profile": lan,
      });
      const { queryClient } = await renderHome(new Date("2026-11-18T03:00:00Z"));
      expect(await screen.findByText("Đề nghị gửi Nguyễn Thị Lan")).toBeOnTheScreen();
      expect(await screen.findByText("Lớp học đã được chốt")).toBeOnTheScreen();

      await act(async () => {
        await queryClient.invalidateQueries({ queryKey: ["offers"] });
        await queryClient.invalidateQueries({ queryKey: ["notifications"] });
      });

      await waitFor(() => expect(reads).toEqual({ offers: 2, notifications: 2 }));
      await waitFor(() => expect(screen.queryByText("Đề nghị gửi Nguyễn Thị Lan")).toBeNull());
      await waitFor(() => expect(screen.queryByText("Lớp học đã được chốt")).toBeNull());
      expect(screen.queryByText("Cập nhật mới nhất")).toBeNull();
    });

    it("a failed read of offers or notifications leaves those cards out; the rest of the home stays", async () => {
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /me/offers": () => problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền."),
        "GET /me/notifications": () => problem(403, "ACCESS_UNAVAILABLE", "Bạn không có quyền."),
      });
      await renderHome();

      expect(await screen.findByRole("header", { name: "Minh An chưa có nhu cầu học kèm." })).toBeOnTheScreen();
      expect(screen.queryByText("Cập nhật mới nhất")).toBeNull();
      expect(screen.queryByText("Bạn không còn quyền xem nội dung này.")).toBeNull();
    });
  });

  it("#70 a child with no need gets PH01's frame 'Con chưa có nhu cầu' and its button to PH04", async () => {
    server = serve({ "GET /students": () => page([NGOC]) });
    const { onCreateNeed } = await renderHome();

    expect(await screen.findByRole("header", { name: "Bảo Ngọc chưa có nhu cầu học kèm." })).toBeOnTheScreen();
    expect(
      screen.getByText("Nhập mục tiêu, ngân sách mỗi buổi và giờ rảnh của con. Hệ thống lọc gia sư đáp ứng đủ điều kiện để bạn chọn."),
    ).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Tạo nhu cầu học kèm ›" })));
    expect(onCreateNeed).toHaveBeenCalledTimes(1);
  });

  it("#70 a draft waits under 'Việc đang chờ' in PH01's words, naming the free time the calendar lacks", async () => {
    server = serve({
      "GET /students": () => page([MINH]),
      "GET /students/{studentId}/needs": () => page([need("DRAFT", { goal: "Ôn tập phân thức đại số lớp 8.", durationMinutes: 90 })]),
    });
    const { onContinueNeed } = await renderHome();

    expect(await screen.findByRole("header", { name: "Việc đang chờ" })).toBeOnTheScreen();
    expect(screen.getByText("Nhu cầu học kèm Toán 8")).toBeOnTheScreen();
    expect(
      await screen.findByText(
        "Cần thêm: ngân sách, số buổi mỗi tuần, ngày bắt đầu, khung giờ rảnh. Chưa thể tìm gia sư từ bản nháp.",
      ),
    ).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Tiếp tục nhập ›" })));
    expect(onContinueNeed).toHaveBeenCalledWith(NEED_ID);
  });

  describe("#70 a calendar read that fails again leaves the free time unsaid, whatever is cached (Đính, #267)", () => {
    const DRAFT = need("DRAFT", { goal: "Ôn tập phân thức đại số lớp 8.", durationMinutes: 90 });
    const KNOWN = "Cần thêm: ngân sách, số buổi mỗi tuần, ngày bắt đầu, khung giờ rảnh. Chưa thể tìm gia sư từ bản nháp.";
    const UNSAID = "Cần thêm: ngân sách, số buổi mỗi tuần, ngày bắt đầu. Chưa thể tìm gia sư từ bản nháp.";
    const blockedOnly = () =>
      new Response(
        JSON.stringify({
          id: "6a1b2c3d-4e5f-4a6b-8c7d-9e0f1a2b3c4d",
          version: 1,
          timezone: "Asia/Ho_Chi_Minh",
          windows: [{ start: "2026-11-23T11:00:00Z", end: "2026-11-23T14:00:00Z", kind: "BLOCKED" }],
        }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
      );

    it.each([
      ["no calendar (404)", () => problem(404, "CALENDAR_NOT_FOUND", "Chưa có lịch rảnh.")],
      ["a calendar with no free time", blockedOnly],
    ])("cached %s, then 503", async (_, first) => {
      let reads = 0;
      server = serve({
        "GET /students": () => page([MINH]),
        "GET /students/{studentId}/needs": () => page([DRAFT]),
        "GET /students/{studentId}/calendar": () => {
          reads += 1;
          return reads === 1 ? first() : problem(503, "UNAVAILABLE", "Dịch vụ tạm thời không sẵn sàng.");
        },
      });
      const { queryClient } = await renderHome();
      expect(await screen.findByText(KNOWN)).toBeOnTheScreen();

      await act(async () => {
        await queryClient.refetchQueries({ queryKey: ["calendars"] });
      });

      expect(queryClient.getQueryState(["calendars", "student", MINH.id])?.status).toBe("error");
      expect(await screen.findByText(UNSAID)).toBeOnTheScreen();
      expect(screen.queryByText(KNOWN)).toBeNull();
    }, 15_000);
  });

  it("AC-UC02-01 changing child reloads the need block for that child", async () => {
    server = serve({
      "GET /students": () => page([MINH, NGOC]),
      "GET /students/{studentId}/needs": (request) =>
        request.url.includes(MINH.id) ? page([need("DRAFT", { goal: "Ôn tập phân thức đại số lớp 8." })]) : page([]),
    });
    await renderHome();
    expect(await screen.findByText("Nhu cầu học kèm Toán 8")).toBeOnTheScreen();

    await act(async () => fireEvent.press(switcher("Minh An, lớp 8")));
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: /Bảo Ngọc/ })));

    expect(await screen.findByRole("header", { name: "Bảo Ngọc chưa có nhu cầu học kèm." })).toBeOnTheScreen();
    expect(screen.queryByText("Nhu cầu học kèm Toán 8")).toBeNull();
  });

  it("AC-UC02-01 switches the child from the v2 chip sheet and triggers adding a child", async () => {
    server = serve({ "GET /students": () => page([MINH, NGOC]) });
    const { onAddStudent } = await renderHome();
    await screen.findByText("Minh An");

    await act(async () => fireEvent.press(switcher("Minh An, lớp 8")));

    expect(screen.getByRole("header", { name: "Chọn con" })).toBeOnTheScreen();
    expect(screen.getByRole("radio", { name: "Minh An. Lớp 8." })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })).not.toBeChecked();
    expect(screen.getByTestId("sheet-handle", { includeHiddenElements: true })).toBeOnTheScreen();
    expect(screen.queryByTestId("sheet-handle")).toBeNull();

    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 8." })));

    expect(switcher("Bảo Ngọc, lớp 8")).toBeOnTheScreen();
    expect(screen.queryByRole("header", { name: "Chọn con" })).toBeNull();

    await act(async () => fireEvent.press(switcher("Bảo Ngọc, lớp 8")));
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "+ Thêm hồ sơ con khác" })));
    expect(onAddStudent).toHaveBeenCalledTimes(1);
  });

  it("shows the no-child state with a way to add the first child", async () => {
    server = serve({ "GET /students": () => page([]) });
    const { onAddStudent } = await renderHome();

    expect(await screen.findByText("Chào bạn")).toBeOnTheScreen();
    expect(screen.getByText("Tạo hồ sơ cho con trước. Mọi việc tìm gia sư, lịch và lớp đều gắn với một con.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: /Đổi con/ })).toBeNull();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Thêm hồ sơ con ›" })));
    expect(onAddStudent).toHaveBeenCalledTimes(1);
  });

  it("shows the load error with a retry that reads the list again", async () => {
    let attempts = 0;
    server = serve({
      "GET /students": () => {
        attempts += 1;
        return attempts <= 3 ? problem(503, "UNAVAILABLE", "Dịch vụ tạm thời không sẵn sàng.") : page([MINH]);
      },
    });
    await renderHome();

    expect(await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 })).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Thử lại" })));

    expect(await screen.findByText("Minh An")).toBeOnTheScreen();
  }, 15_000);

  it("lets long draft/greeting text wrap without maxFontSizeMultiplier at 200% text", async () => {
    const long = { ...MINH, displayName: "Nguyễn Hoàng Gia Bảo Khôi Nguyên ".repeat(2).trim() };
    server = serve({ "GET /students": () => page([long]) });
    await renderHome();

    const greeting = await screen.findByText(`Thứ 5, 19 Tháng 11 · Chào phụ huynh ${long.displayName}`);
    expect(greeting).not.toHaveProp("numberOfLines");
    expect(greeting).not.toHaveProp("maxFontSizeMultiplier");
    expect(within(switcher(`${long.displayName}, lớp 8`)).getByText(long.displayName)).toBeOnTheScreen();
  });
});
