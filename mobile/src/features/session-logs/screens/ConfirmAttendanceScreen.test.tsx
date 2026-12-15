import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { AttendanceDecision, LogVersion } from "../labels";
import { ConfirmAttendanceScreen } from "./ConfirmAttendanceScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const LOG_V1_ID = "11111111-1111-4111-8111-111111111111";
const LOG_V2_ID = "11111111-1111-4111-8111-111111111112";
const DECISION_ID = "22222222-2222-4222-8222-222222222222";
const OP_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

const MINH = {
  id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  displayName: "Minh An",
  grade: 8,
  shortGoal: "Củng cố đại số.",
};
const HOA = {
  id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e11",
  displayName: "Gia Hân",
  grade: 8,
  shortGoal: "",
};

const CLASS = {
  id: CLASS_ID,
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

const PAST_SESSION = {
  id: SESSION_ID,
  classId: CLASS_ID,
  ordinal: 1,
  revision: 1,
  state: "SCHEDULED",
  resultState: "AWAITING_PARENT",
  during: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
};

const makePublishedLog = (overrides: Partial<LogVersion> = {}): LogVersion => ({
  id: LOG_V1_ID,
  classId: CLASS_ID,
  sessionId: SESSION_ID,
  version: 1,
  headRevision: 2,
  status: "PUBLISHED",
  reportedAttendance: "PRESENT",
  actualDuring: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
  taughtContent: "Hằng đẳng thức (a + b)^2 và (a - b)^2.",
  professionalFeedback: "Con tính toán cẩn thận, giải đủ 4 bài.",
  nextPlan: "Luyện hiệu hai bình phương.",
  publishedAt: "2026-11-18T13:00:00Z",
  attendanceState: "PENDING",
  eligibleForNewAiContext: false,
  ...overrides,
});

function withEtag(status: number, body: unknown, etag = '"2"', extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag, ...extraHeaders },
  });
}

const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const sent = (server: ReturnType<typeof mockApi>, method: string, end: string) =>
  server.requests.filter((r) => r.method === method && new URL(r.url).pathname.endsWith(end));

const renderConfirm = (props: Partial<React.ComponentProps<typeof ConfirmAttendanceScreen>> = {}) =>
  renderScreen(
    <SelectedStudentProvider>
      <ConfirmAttendanceScreen classId={CLASS_ID} sessionId={SESSION_ID} onBack={jest.fn()} {...props} />
    </SelectedStudentProvider>,
    { session: fakeSession("PARENT") },
  );

describe("CL05 Xác nhận tham gia buổi học", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  it("renders WashiNoteCard for published log and confirms AGREE with If-Match and Idempotency-Key", async () => {
    let headRevision = 2;
    let attendanceState: LogVersion["attendanceState"] = "PENDING";
    let decisions: AttendanceDecision[] = [];

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () =>
        withEtag(200, makePublishedLog({ headRevision, attendanceState }), `"${headRevision}"`),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: decisions, nextCursor: null }),
      "POST /sessions/{sessionId}/attendance-decisions": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"2"');
        expect(req.headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
        expect(await req.json()).toEqual({ logVersionId: LOG_V1_ID, decision: "AGREE" });
        headRevision = 3;
        attendanceState = "AGREED";
        const created: AttendanceDecision = {
          id: DECISION_ID,
          logVersionId: LOG_V1_ID,
          decisionRevision: 3,
          decision: "AGREE",
          actorId: "parent-1",
          note: "",
          decidedAt: "2026-11-18T14:00:00Z",
          resultState: "COMPLETED",
        };
        decisions = [created];
        return withEtag(200, created, '"3"');
      },
    });

    await renderConfirm();

    expect(await screen.findByText("Hằng đẳng thức (a + b)^2 và (a - b)^2.")).toBeOnTheScreen();
    expect(screen.getByText("Chờ phụ huynh xác nhận")).toBeOnTheScreen();
    expect(screen.getByText("Có mặt")).toBeOnTheScreen();
    expect(screen.getByText("Con tính toán cẩn thận, giải đủ 4 bài.")).toBeOnTheScreen();
    expect(screen.getByText("Luyện hiệu hai bình phương.")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Xác nhận tham gia buổi" })).not.toHaveProp("numberOfLines", 1);
    expect(screen.getByText("Buổi 1 · Thứ 4, 18/11/2026, 18:00–19:30")).not.toHaveProp("numberOfLines", 1);
    expect(screen.queryByTestId("washi-tape", { includeHiddenElements: true })).toBeNull();

    await press("Xác nhận tham gia");

    expect(await screen.findByText("Đã xác nhận tham gia buổi học")).toBeOnTheScreen();
    expect(screen.getByText("Phụ huynh đã xác nhận")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Xác nhận tham gia buổi" })).not.toHaveProp("numberOfLines", 1);
    expect(screen.queryByRole("button", { name: "Xác nhận tham gia" })).toBeNull();
  });

  it("handles ABSENT + AGREE without claiming completed, and warns when >72h overdue (INV-51)", async () => {
    let headRevision = 2;
    let attendanceState: LogVersion["attendanceState"] = "PENDING";
    let decisions: AttendanceDecision[] = [];

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () =>
        withEtag(
          200,
          makePublishedLog({
            headRevision,
            attendanceState,
            reportedAttendance: "ABSENT",
            actualDuring: null,
            taughtContent: "",
            professionalFeedback: "",
            nextPlan: "",
          }),
          `"${headRevision}"`,
        ),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: decisions, nextCursor: null }),
      "POST /sessions/{sessionId}/attendance-decisions": async (req) => {
        expect(await req.json()).toEqual({ logVersionId: LOG_V1_ID, decision: "AGREE" });
        headRevision = 3;
        attendanceState = "AGREED";
        const created: AttendanceDecision = {
          id: DECISION_ID,
          logVersionId: LOG_V1_ID,
          decisionRevision: 3,
          decision: "AGREE",
          actorId: "parent-1",
          note: "",
          decidedAt: "2026-11-22T14:00:00Z",
          resultState: "ABSENT",
        };
        decisions = [created];
        return withEtag(200, created, '"3"');
      },
    });

    await renderConfirm({ now: () => new Date("2026-11-22T14:00:00Z") });

    expect(await screen.findByText("Nhật ký đã công bố quá 72 giờ và vẫn đang chờ bạn xác nhận.")).toBeOnTheScreen();
    expect(screen.getByText(/Gia sư ghi nhận buổi này vắng/)).toBeOnTheScreen();

    await press("Xác nhận buổi học vắng");

    expect(await screen.findByText("Đã xác nhận buổi học vắng")).toBeOnTheScreen();
    expect(screen.getByText("Buổi này được ghi nhận vắng, không tính hoàn thành.")).toBeOnTheScreen();
    expect(screen.getByText("Đã xác nhận vắng")).toBeOnTheScreen();
  });

  it("handles DISPUTE with required note, displays DISPUTED banner and support action", async () => {
    let headRevision = 2;
    let attendanceState: LogVersion["attendanceState"] = "PENDING";
    let decisions: AttendanceDecision[] = [];
    const onSupport = jest.fn();

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () =>
        withEtag(200, makePublishedLog({ headRevision, attendanceState }), `"${headRevision}"`),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: decisions, nextCursor: null }),
      "POST /sessions/{sessionId}/attendance-decisions": async (req) => {
        expect(await req.json()).toEqual({
          logVersionId: LOG_V1_ID,
          decision: "DISPUTE",
          note: "Buổi học thực tế kết thúc lúc 19:00.",
        });
        headRevision = 3;
        attendanceState = "DISPUTED";
        const created: AttendanceDecision = {
          id: DECISION_ID,
          logVersionId: LOG_V1_ID,
          decisionRevision: 3,
          decision: "DISPUTE",
          actorId: "parent-1",
          note: "Buổi học thực tế kết thúc lúc 19:00.",
          decidedAt: "2026-11-18T14:00:00Z",
          resultState: "DISPUTED",
        };
        decisions = [created];
        return withEtag(200, created, '"3"');
      },
    });

    await renderConfirm({ onSupport });

    await screen.findByText("Hằng đẳng thức (a + b)^2 và (a - b)^2.");
    assertMobileA11y();
    await press("Báo khác biệt");

    const modalHeader = screen.getByRole("header", { name: "Báo điểm khác biệt" });
    const sheet = modalHeader.parent!;
    assertMobileA11y();
    expect(within(sheet).getByRole("button", { name: "Gửi báo khác biệt" })).toBeDisabled();

    await fireEvent.changeText(
      within(sheet).getByLabelText("Mô tả điểm khác biệt"),
      "Buổi học thực tế kết thúc lúc 19:00.",
    );
    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Gửi báo khác biệt" })));

    expect(await screen.findByText("Đã ghi nhận phản hồi khác biệt")).toBeOnTheScreen();
    expect(screen.getByText(/Buổi học chưa được tính hoàn thành/)).toBeOnTheScreen();
    await press("Gửi yêu cầu hỗ trợ ›");
    expect(onSupport).toHaveBeenCalledTimes(1);
  });

  it("shows empty notice instead of 404 error when tutor has not published any lesson log yet", async () => {
    const onBack = jest.fn();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () => problem(404, "LESSON_LOG_NOT_FOUND", "Chưa có nhật ký."),
    });

    await renderConfirm({ onBack });

    expect(await screen.findByText("Chưa có nhật ký buổi học")).toBeOnTheScreen();
    expect(screen.getByText(/Gia sư chưa công bố nhật ký cho buổi học này/)).toBeOnTheScreen();
    const backButtons = screen.getAllByRole("button", { name: "Quay lại" });
    await act(async () => fireEvent.press(backButtons[1]));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("INV-23 & INV-52 preserves dispute note across 412 reload to v2 and resolves X-Operation-Id / retry with same Idempotency-Key", async () => {
    let activeVersion = 1;
    let headRevision = 1;
    let attempts = 0;
    const keys: (string | null)[] = [];

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () =>
        withEtag(
          200,
          makePublishedLog({
            id: activeVersion === 1 ? LOG_V1_ID : LOG_V2_ID,
            version: activeVersion,
            headRevision,
          }),
          `"${headRevision}"`,
        ),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [], nextCursor: null }),
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy."),
      "POST /sessions/{sessionId}/attendance-decisions": async (req) => {
        attempts += 1;
        if (attempts === 1) {
          activeVersion = 2;
          headRevision = 4;
          return problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi.");
        }
        const body = await req.json();
        expect(body.logVersionId).toBe(LOG_V2_ID);
        expect(req.headers.get("If-Match")).toBe('"4"');
        keys.push(req.headers.get("Idempotency-Key"));
        if (attempts === 2) {
          return new Response(
            JSON.stringify({
              type: "urn:tutorbridge:problem:SERVICE_BUSY",
              title: "Dịch vụ tạm bận.",
              status: 503,
              code: "SERVICE_BUSY",
              detail: "Dịch vụ tạm bận.",
              traceId: "0123456789abcdef0123456789abcdef",
            }),
            { status: 503, headers: { "Content-Type": "application/problem+json", "X-Operation-Id": OP_ID } },
          );
        }
        const created: AttendanceDecision = {
          id: DECISION_ID,
          logVersionId: LOG_V2_ID,
          decisionRevision: 5,
          decision: "DISPUTE",
          actorId: "parent-1",
          note: "Giờ kết thúc là 19:15.",
          decidedAt: "2026-11-18T14:00:00Z",
          resultState: "DISPUTED",
        };
        return withEtag(200, created, '"5"');
      },
    });

    await renderConfirm();

    await screen.findByText("Hằng đẳng thức (a + b)^2 và (a - b)^2.");
    await press("Báo khác biệt");

    const sheet = screen.getByRole("header", { name: "Báo điểm khác biệt" }).parent!;
    await fireEvent.changeText(within(sheet).getByLabelText("Mô tả điểm khác biệt"), "Giờ kết thúc là 19:15.");
    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Gửi báo khác biệt" })));

    expect(await screen.findByText("Nhật ký vừa thay đổi")).toBeOnTheScreen();
    expect(within(sheet).getByLabelText("Mô tả điểm khác biệt")).toHaveProp("value", "Giờ kết thúc là 19:15.");

    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Tải lại" })));
    await waitFor(() => expect(within(sheet).getByRole("button", { name: "Gửi báo khác biệt" })).toBeEnabled());
    expect(within(sheet).getByLabelText("Mô tả điểm khác biệt")).toHaveProp("value", "Giờ kết thúc là 19:15.");

    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Gửi báo khác biệt" })));
    expect(await within(sheet).findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);

    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Thử lại" })));
    expect(await screen.findByText("Đã ghi nhận phản hồi khác biệt")).toBeOnTheScreen();
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it("FK-16 fixes session context, handles 403 lost access and 200% font scale", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    const onOtherChild = jest.fn();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH, HOA], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () => withEtag(200, makePublishedLog(), '"2"'),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [], nextCursor: null }),
    });

    await renderConfirm({ onOtherChild });

    const contentNode = await screen.findByText("Hằng đẳng thức (a + b)^2 và (a - b)^2.");
    expect(contentNode.props.numberOfLines).toBeUndefined();
    expect(screen.getByRole("button", { name: "Xác nhận tham gia" })).toBeOnTheScreen();

    expect(screen.queryByRole("button", { name: /Đổi con/ })).toBeNull();
    expect(onOtherChild).not.toHaveBeenCalled();

    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => problem(403, "FORBIDDEN", "Bạn không còn quyền xem lớp này."),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () =>
        problem(403, "FORBIDDEN", "Bạn không còn quyền xem nhật ký."),
    });

    await renderConfirm();
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });
});
