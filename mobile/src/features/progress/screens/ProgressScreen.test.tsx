import { act, fireEvent, screen } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import type { Session } from "@/features/classes/weeks";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Progress } from "../labels";
import { ProgressScreen } from "./ProgressScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR_ID = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const STUDENT_MINH = {
  id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  displayName: "Minh An",
  grade: 8,
  revision: 1,
  shortGoal: "",
};
const STUDENT_NGOC = {
  id: "1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21",
  displayName: "Bảo Ngọc",
  grade: 8,
  revision: 1,
  shortGoal: "",
};

const LONG_GOAL =
  "Củng cố toàn bộ hằng đẳng thức đáng nhớ, phân tích đa thức thành nhân tử, rút gọn phân thức đại số, ôn tập chứng minh hình thang cân và luyện đề kiểm tra giữa học kỳ 1 Toán 8 đạt độ chính xác cao và trình bày mạch lạc.";

const CLASS = {
  id: CLASS_ID,
  studentId: STUDENT_MINH.id,
  studentDisplayName: STUDENT_MINH.displayName,
  tutorId: TUTOR_ID,
  revision: 1,
  state: "ACTIVE",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: LONG_GOAL,
};

const TUTOR_PUBLIC = {
  tutorId: TUTOR_ID,
  profileVersionId: CLASS_ID,
  displayName: "Nguyễn Thị Lan",
  description: "",
  rateVnd60: 250000,
  experienceMonths: 24,
  experienceLabel: "SELF_DECLARED",
  verificationScopes: [],
};

const S1_ID = "00000000-0000-4000-8000-000000000001";
const S2_ID = "00000000-0000-4000-8000-000000000002";

const SESSIONS: Session[] = [
  {
    id: S1_ID,
    classId: CLASS_ID,
    ordinal: 1,
    revision: 2,
    state: "COMPLETED",
    resultState: "COMPLETED",
    makeupForId: null,
    during: { start: "2026-11-12T11:00:00Z", end: "2026-11-12T12:30:00Z" },
  },
  {
    id: S2_ID,
    classId: CLASS_ID,
    ordinal: 2,
    revision: 1,
    state: "SCHEDULED",
    resultState: "AWAITING_PARENT",
    makeupForId: null,
    during: { start: "2026-11-16T11:00:00Z", end: "2026-11-16T12:30:00Z" },
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    classId: CLASS_ID,
    ordinal: 3,
    revision: 1,
    state: "SCHEDULED",
    resultState: "UPCOMING",
    makeupForId: null,
    during: { start: "2026-11-21T11:00:00Z", end: "2026-11-21T12:30:00Z" },
  },
];

function makeProgress(overrides: Partial<Progress> = {}): Progress {
  return {
    studentId: STUDENT_MINH.id,
    classId: CLASS_ID,
    from: "2026-10-21T17:00:00Z",
    to: "2026-11-18T17:00:00Z",
    asOf: "2026-11-18T10:00:00Z",
    definitionVersion: "R0-v1",
    dataRevision: "rev-5",
    arrivedSessionCounts: {
      completed: 2,
      absent: 1,
      cancelled: 1,
      awaitingTutor: 1,
      awaitingParent: 2,
      disputed: 1,
    },
    notYetDueSessions: 4,
    updateRatio: {
      numerator: 4,
      denominator: 8,
      value: 0.5,
      status: "AVAILABLE",
    },
    // P1 fields from contract schema that MUST stay hidden (FK-14)
    assignmentCount: 99,
    submissionAttemptCount: 88,
    reviewedAttemptCount: 77,
    sourceSessionIds: [S1_ID, S2_ID],
    dataCompleteness: "COMPLETE",
    notice: "Dữ kiện xác nhận; không suy ra học lực hoặc mức tiến bộ.",
    ...overrides,
  };
}

// 2026-11-18T10:00:00Z == 2026-11-18 17:00:00 Asia/Ho_Chi_Minh
const FIXED_NOW = () => new Date("2026-11-18T10:00:00Z");

describe("PH10 ProgressScreen (PARENT)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("shows 6 arrived counts separately, INV-71 notice, period tabs, goal toggle, source drill-down, no P1 assignments, and switcher", async () => {
    const onOpenSession = jest.fn();
    const onOtherChild = jest.fn();
    const progressQueries: string[] = [];

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "GET /students": () => json(200, { items: [STUDENT_MINH, STUDENT_NGOC], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(200, TUTOR_PUBLIC),
      "GET /students/{studentId}/classes/{classId}/progress": (req) => {
        progressQueries.push(req.url);
        if (req.url.includes("from=2026-11-11T17%3A00%3A00Z")) {
          return json(
            200,
            makeProgress({
              from: "2026-11-11T17:00:00Z",
              to: "2026-11-18T17:00:00Z",
              dataCompleteness: "PARTIAL",
              arrivedSessionCounts: {
                completed: 1,
                absent: 0,
                cancelled: 0,
                awaitingTutor: 0,
                awaitingParent: 1,
                disputed: 0,
              },
              updateRatio: { numerator: 1, denominator: 2, value: 0.5, status: "AVAILABLE" },
            }),
          );
        }
        return json(200, makeProgress());
      },
    });

    await renderScreen(
      <SelectedStudentProvider>
        <ProgressScreen
          classId={CLASS_ID}
          role="PARENT"
          onBack={() => undefined}
          onOpenSession={onOpenSession}
          onOtherChild={onOtherChild}
          now={FIXED_NOW}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("Toán 8 với Nguyễn Thị Lan")).toBeOnTheScreen();

    // INV-71 notice is always shown verbatim
    expect(
      await screen.findByText("Dữ kiện xác nhận; không suy ra học lực hoặc mức tiến bộ."),
    ).toBeOnTheScreen();

    // Every PH10 body block keeps the 16dp horizontal screen gutter.
    expect(screen.getByTestId("progress-scroll").props.style.marginHorizontal ?? 0).toBe(0);
    expect(screen.getByTestId("progress-scroll").props.contentContainerStyle.paddingHorizontal ?? 0).toBe(0); // QueryScreen supplies the single 16dp inset.
    expect(screen.queryByText(/Phiên bản định nghĩa R0-v1/)).toBeNull();
    // UnifiedMetricStrip ratio & upcoming sessions
    expect(screen.getByText("50%")).toBeOnTheScreen();
    expect(screen.getByText("4/8 buổi đã đến hạn")).toBeOnTheScreen();
    expect(screen.getByText("4 buổi")).toBeOnTheScreen();

    // 6 distinct arrived counts (never folded into completed, AC-UC13-01)
    expect(screen.getByLabelText("Đã hoàn thành (đủ 2 bên xác nhận): 2")).toBeOnTheScreen();
    expect(screen.getByLabelText("Vắng (đã xác nhận): 1")).toBeOnTheScreen();
    expect(screen.getByLabelText("Đã hủy: 1")).toBeOnTheScreen();
    expect(screen.getAllByText("Đã hủy")).toHaveLength(1);
    expect(screen.getAllByText("Vắng (đã xác nhận)")).toHaveLength(1);
    expect(screen.queryByText("Vắng")).toBeNull();
    expect(screen.getByLabelText("Chờ gia sư ghi nhật ký: 1")).toBeOnTheScreen();
    expect(screen.getByLabelText("Chờ phụ huynh xác nhận: 2")).toBeOnTheScreen();
    expect(screen.getByLabelText("Đang có khác biệt: 1")).toBeOnTheScreen();

    // FK-14: P1 assignment metrics must NOT be rendered
    expect(screen.queryByText("99")).toBeNull();
    expect(screen.queryByText("88")).toBeNull();
    expect(screen.queryByText("77")).toBeNull();
    expect(screen.queryByText(/Bài tập/)).toBeNull();

    // Goal collapse/expand toggle
    expect(screen.getByRole("button", { name: "Xem thêm ›" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Xem thêm ›" }));
    expect(screen.getByRole("button", { name: "Thu gọn" })).toBeOnTheScreen();

    // Source session drill-down (AC-UC13-04)
    expect(screen.getByText(/Buổi 1 trên 3 · 90 phút · Đã hoàn thành · Mở chi tiết ›/)).toBeOnTheScreen();
    await fireEvent.press(
      screen.getByRole("button", { name: /Buổi 1 trên 3 · 90 phút · Đã hoàn thành · Mở chi tiết ›/ }),
    );
    expect(onOpenSession).toHaveBeenCalledWith(S1_ID);

    // Switch period tab to 7 ngày qua -> triggers Asia/Ho_Chi_Minh 7d window + PARTIAL notice
    await fireEvent.press(screen.getByRole("tab", { name: "7 ngày qua" }));
    expect(
      await screen.findByText(
        "Một phần dữ kiện trong kỳ đang chờ đồng bộ hoặc chưa đầy đủ. Các số liệu dưới đây chỉ phản ánh dữ liệu hiện có.",
      ),
    ).toBeOnTheScreen();
    expect(progressQueries[0]).toContain("from=2026-10-21T17%3A00%3A00Z");
    expect(progressQueries[1]).toContain("from=2026-11-11T17%3A00%3A00Z");

    // A class-scoped screen keeps its child fixed (U2a, AC-UC02-01).
    expect(screen.queryByRole("button", { name: /^Đổi con/ })).toBeNull();
    expect(onOtherChild).not.toHaveBeenCalled();
  });

  it("shows 'Không áp dụng' without '0%' when N = 0 (INV-70) and renders NO_DATA notice", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
      "GET /students": () => json(200, { items: [STUDENT_MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /students/{studentId}/classes/{classId}/progress": () =>
        json(
          200,
          makeProgress({
            arrivedSessionCounts: {
              completed: 0,
              absent: 0,
              cancelled: 0,
              awaitingTutor: 0,
              awaitingParent: 0,
              disputed: 0,
            },
            notYetDueSessions: 0,
            updateRatio: {
              numerator: 0,
              denominator: 0,
              value: null,
              status: "NOT_APPLICABLE",
            },
            sourceSessionIds: [],
            dataCompleteness: "NO_DATA",
          }),
        ),
    });

    await renderScreen(
      <SelectedStudentProvider>
        <ProgressScreen
          classId={CLASS_ID}
          role="PARENT"
          onBack={() => undefined}
          onOpenSession={() => undefined}
          now={FIXED_NOW}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("Không áp dụng")).toBeOnTheScreen();
    expect(screen.getByText("0 buổi đã đến hạn")).toBeOnTheScreen();
    expect(screen.getByText("Chưa có dữ liệu buổi học trong kỳ đã chọn.")).toBeOnTheScreen();
    expect(screen.queryByText("0%")).toBeNull();
  });

  it("blocks unauthorized caller with 403 without leaking progress data (AC-UC13-02)", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "GET /students": () => json(200, { items: [STUDENT_MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(200, TUTOR_PUBLIC),
      "GET /students/{studentId}/classes/{classId}/progress": () =>
        problem(403, "FORBIDDEN", "Không có quyền xem tiến trình lớp này."),
    });

    await renderScreen(
      <SelectedStudentProvider>
        <ProgressScreen
          classId={CLASS_ID}
          role="PARENT"
          onBack={() => undefined}
          onOpenSession={() => undefined}
          now={FIXED_NOW}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    expect(screen.queryByText(/buổi đã đến hạn/)).toBeNull();
  });

  it("retries 503 progress read error and renders data when recovered", async () => {
    let progressCalls = 0;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "GET /students": () => json(200, { items: [STUDENT_MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(200, TUTOR_PUBLIC),
      "GET /students/{studentId}/classes/{classId}/progress": () => {
        progressCalls += 1;
        if (progressCalls <= 3) {
          return problem(503, "SERVICE_UNAVAILABLE", "Hệ thống đang bận.");
        }
        return json(200, makeProgress());
      },
    });

    await renderScreen(
      <SelectedStudentProvider>
        <ProgressScreen
          classId={CLASS_ID}
          role="PARENT"
          onBack={() => undefined}
          onOpenSession={() => undefined}
          now={FIXED_NOW}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    await screen.findByRole("button", { name: "Thử lại" }, { timeout: 10_000 });
    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));

    expect(await screen.findByText("50%")).toBeOnTheScreen();
    expect(screen.getByText("4/8 buổi đã đến hạn")).toBeOnTheScreen();
  }, 20_000);

  it("shows fallback session card, stale warning on refresh failure, 200% font scale, and passes AT14", async () => {
    const scaleSpy = jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    const onOpenSession = jest.fn();
    let refreshFail = false;
    try {
      server = mockApi({
        "GET /classes/{classId}": () => json(200, CLASS),
        "GET /classes/{classId}/sessions": () => json(200, { items: [SESSIONS[0]], nextCursor: null }),
        "GET /students": () => json(200, { items: [STUDENT_MINH], nextCursor: null }),
        "GET /tutors/{tutorId}/public-profile": () => json(200, TUTOR_PUBLIC),
        "GET /students/{studentId}/classes/{classId}/progress": () =>
          refreshFail
            ? problem(503, "UNAVAILABLE", "Hệ thống đang bận.")
            : json(200, makeProgress({ sourceSessionIds: [S1_ID, S2_ID] })),
      });

      const { queryClient } = await renderScreen(
        <SelectedStudentProvider>
          <ProgressScreen
            classId={CLASS_ID}
            role="PARENT"
            onBack={() => undefined}
            onOpenSession={onOpenSession}
            now={FIXED_NOW}
          />
        </SelectedStudentProvider>,
        { session: fakeSession("PARENT") },
      );

      expect(await screen.findByText("Buổi học chưa tải thông tin")).toBeOnTheScreen();
      assertMobileA11y();

      await fireEvent.press(screen.getByRole("button", { name: "Mở chi tiết ›" }));
      expect(onOpenSession).toHaveBeenCalledWith(S2_ID);

      refreshFail = true;
      await act(async () => queryClient.refetchQueries({ queryKey: ["progress"] }));
      expect(
        await screen.findByText("Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó.", {}, { timeout: 10_000 }),
      ).toBeOnTheScreen();
      expect(screen.getByText("50%")).toBeOnTheScreen();
    } finally {
      scaleSpy.mockRestore();
    }
  }, 20_000);
});

describe("PH10 ProgressScreen (TUTOR isolation)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("loads tutor progress without calling /students or /public-profile and opens session on press", async () => {
    const onOpenSession = jest.fn();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "GET /students/{studentId}/classes/{classId}/progress": () => json(200, makeProgress()),
    });

    await renderScreen(
      <ProgressScreen
        classId={CLASS_ID}
        role="TUTOR"
        onBack={() => undefined}
        onOpenSession={onOpenSession}
        now={FIXED_NOW}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Toán 8 · Minh An")).toBeOnTheScreen();
    expect(await screen.findByText("50%")).toBeOnTheScreen();

    expect(server.unexpected).toEqual([]);
    expect(server.requests.some((r) => r.url.includes("/students?") || r.url.endsWith("/students"))).toBe(false);
    expect(server.requests.some((r) => r.url.includes("public-profile"))).toBe(false);

    await fireEvent.press(
      screen.getByRole("button", { name: /Buổi 2 trên 3 · 90 phút · Chờ phụ huynh xác nhận/ }),
    );
    expect(onOpenSession).toHaveBeenCalledWith(S2_ID);
  });
});
