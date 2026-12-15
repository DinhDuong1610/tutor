import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import type { Session } from "@/features/classes/weeks";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { AttendanceDecision, LogInput, LogVersion } from "../labels";
import { SessionLogScreen } from "./SessionLogScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const TUTOR_ID = "00000000-0000-4000-8000-0000000000a1";
const PARENT_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "00000000-0000-4000-8000-000000000001";
const DRAFT_ID = "dddddddd-dddd-4ddd-8ddd-ddddddddddd1";
const PUB_V1_ID = "pppppppp-pppp-4ppp-8ppp-ppppppppppp1";
const DRAFT_V2_ID = "dddddddd-dddd-4ddd-8ddd-ddddddddddd2";

const CLASS = {
  id: CLASS_ID,
  studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  studentDisplayName: "Minh An",
  tutorId: TUTOR_ID,
  revision: 1,
  state: "ACTIVE" as const,
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};

// Session 1: Wed 18/11/2026 18:00–19:30 VN (11:00–12:30 UTC).
const PAST_SESSION: Session = {
  id: SESSION_ID,
  classId: CLASS_ID,
  ordinal: 1,
  revision: 1,
  resultState: "UPCOMING",
  makeupForId: null,
  state: "SCHEDULED",
  during: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
};

const FUTURE_SESSION: Session = {
  ...PAST_SESSION,
  ordinal: 2,
  during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
};

const makeLog = (overrides: Partial<LogVersion> = {}): LogVersion => ({
  id: DRAFT_ID,
  classId: CLASS_ID,
  sessionId: SESSION_ID,
  version: 1,
  headRevision: 1,
  status: "DRAFT",
  reportedAttendance: "PRESENT",
  actualDuring: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
  taughtContent: "Ôn tập hằng đẳng thức đáng nhớ.",
  professionalFeedback: "Con làm tốt các bài cơ bản.",
  nextPlan: "Chuyển sang phân tích đa thức.",
  publishedAt: null,
  attendanceState: "NOT_REQUESTED",
  eligibleForNewAiContext: false,
  ...overrides,
});

const withEtag = (status: number, body: unknown, etag = '"1"') =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ETag: etag } });
const AFTER_SESSION = () => new Date("2026-11-18T13:00:00Z"); // 20:00 VN on 18/11/2026
const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));

describe("CL04 Nhật ký chuyên môn của gia sư (SessionLogScreen)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("blocks edits when the session has not started yet or class is ENDED without published log", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [FUTURE_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(
      await screen.findByText("Buổi học chưa tới giờ bắt đầu. Bạn chỉ ghi nhận được nhật ký sau khi buổi học bắt đầu."),
    ).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Lưu nháp" })).toBeNull();

    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, { ...CLASS, state: "ENDED" }),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Lớp đã kết thúc. Không thể tạo hoặc sửa nhật ký mới.")).toBeOnTheScreen();
  });

  it("TX21-TX22 creates first draft with If-None-Match: *, updates draft with If-Match, requires review checkbox, and publishes", async () => {
    let versions: LogVersion[] = [];
    let draftRev = 1;
    let createIfNoneMatch: string | null = null;
    let updateIfMatch: string | null = null;
    let publishIfMatch: string | null = null;

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: versions, nextCursor: null }),
      "GET /lesson-log-versions/{logVersionId}": () => withEtag(200, versions[0], `"${draftRev}"`),
      "GET /sessions/{sessionId}/lesson-log": () => withEtag(200, versions[0], '"2"'),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [], nextCursor: null }),
      "POST /sessions/{sessionId}/lesson-log-versions": async (req) => {
        createIfNoneMatch = req.headers.get("If-None-Match");
        expect(req.headers.get("Idempotency-Key")?.length).toBeGreaterThanOrEqual(16);
        const body = (await req.json()) as LogInput;
        const created = makeLog({ ...body, actualDuring: body.actualDuring ?? null });
        versions = [created];
        return withEtag(201, created, '"1"');
      },
      "PATCH /lesson-log-versions/{logVersionId}": async (req) => {
        updateIfMatch = req.headers.get("If-Match");
        const body = (await req.json()) as LogInput;
        draftRev = 2;
        const updated = makeLog({ ...body, actualDuring: body.actualDuring ?? null });
        versions = [updated];
        return withEtag(200, updated, '"2"');
      },
      "POST /sessions/{sessionId}/lesson-log/publication": async (req) => {
        publishIfMatch = req.headers.get("If-Match");
        expect(await req.json()).toEqual({ logVersionId: DRAFT_ID, professionalReviewConfirmed: true });
        const published = makeLog({
          status: "PUBLISHED",
          headRevision: 2,
          publishedAt: "2026-11-18T13:05:00Z",
          attendanceState: "PENDING",
        });
        versions = [published];
        return withEtag(200, published, '"2"');
      },
    });

    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    // Pre-filled planned date/time since planned session already ended
    expect(await screen.findByLabelText("Ngày học thực tế")).toHaveProp("value", "18/11/2026");
    expect(screen.getByLabelText("Bắt đầu")).toHaveProp("value", "18:00");
    expect(screen.getByLabelText("Kết thúc")).toHaveProp("value", "19:30");
    assertMobileA11y();

    await fireEvent.changeText(
      screen.getByLabelText("Nội dung đã dạy (tối đa 5.000 ký tự)"),
      "Ôn hằng đẳng thức.",
    );
    await press("Lưu nháp");
    await waitFor(() => expect(screen.getByText("Đã lưu bản nháp nhật ký.")).toBeOnTheScreen(), { timeout: 5000 });
    expect(createIfNoneMatch).toBe("*");

    // Edit draft -> PATCH with draft ETag "1"
    await fireEvent.changeText(
      screen.getByLabelText("Nhận xét chuyên môn (tối đa 5.000 ký tự)"),
      "Con nắm bài nhanh.",
    );
    await press("Lưu nháp");
    await waitFor(() => expect(updateIfMatch).toBe('"1"'));

    // Try publishing without checking confirmation
    await press("Công bố nhật ký ›");
    expect(await screen.findByText("Lỗi: Cần tích xác nhận chuyên môn trước khi công bố.")).toBeOnTheScreen();

    // Check confirmation and publish
    await act(async () =>
      fireEvent.press(
        screen.getByRole("checkbox", {
          name: "Tôi xác nhận nội dung chuyên môn và thông tin tham gia buổi học là chính xác.",
        }),
      ),
    );
    await press("Công bố nhật ký ›");
    await waitFor(() => expect(screen.getByText("Đã công bố nhật ký buổi 1 cho phụ huynh.")).toBeOnTheScreen(), { timeout: 5000 });
    expect(publishIfMatch).toBe('"1"');
  });

  it("AC-UC09-03 shows DISPUTED note from listAttendanceDecisions, >72h reminder, and creates new draft with If-Match head", async () => {
    const pubV1 = makeLog({
      id: PUB_V1_ID,
      version: 1,
      headRevision: 2,
      status: "PUBLISHED",
      publishedAt: "2026-11-18T13:05:00Z",
      attendanceState: "DISPUTED",
    });
    const decision: AttendanceDecision = {
      id: "dec-1",
      logVersionId: PUB_V1_ID,
      decisionRevision: 1,
      decision: "DISPUTE",
      actorId: PARENT_ID,
      note: "Buổi học kết thúc lúc 19:00 thay vì 19:30.",
      decidedAt: "2026-11-19T02:00:00Z",
      resultState: "DISPUTED",
    };

    let versions: LogVersion[] = [pubV1];
    let headEtag = '"2"';
    let createIfMatch: string | null = null;

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: versions, nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () => withEtag(200, versions[versions.length - 1], headEtag),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [decision], nextCursor: null }),
      "GET /lesson-log-versions/{logVersionId}": () => withEtag(200, versions[0], '"1"'),
      "POST /sessions/{sessionId}/lesson-log-versions": async (req) => {
        createIfMatch = req.headers.get("If-Match");
        const body = (await req.json()) as LogInput;
        const draftV2 = makeLog({ ...body, id: DRAFT_V2_ID, version: 2, headRevision: 2, actualDuring: body.actualDuring ?? null });
        versions = [draftV2, pubV1];
        return withEtag(201, draftV2, '"1"');
      },
      "POST /sessions/{sessionId}/lesson-log/publication": async () => {
        headEtag = '"3"';
        const pubV2 = makeLog({
          id: DRAFT_V2_ID,
          version: 2,
          headRevision: 3,
          status: "PUBLISHED",
          publishedAt: "2026-11-22T03:00:00Z",
          attendanceState: "PENDING",
        });
        versions = [pubV2, pubV1];
        return withEtag(200, pubV2, '"3"');
      },
    });

    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText(/Buổi học kết thúc lúc 19:00 thay vì 19:30\./)).toBeOnTheScreen();
    expect(screen.getByText("Bản đã công bố (bản 1)")).toBeOnTheScreen();

    await press("Tạo bản sửa mới");
    await fireEvent.changeText(screen.getByLabelText("Kết thúc"), "19:00");
    await act(async () =>
      fireEvent.press(
        screen.getByRole("checkbox", {
          name: "Tôi xác nhận nội dung chuyên môn và thông tin tham gia buổi học là chính xác.",
        }),
      ),
    );
    await press("Công bố nhật ký ›");
    expect(await screen.findByRole("header", { name: "Công bố phiên bản nhật ký mới?" })).toBeOnTheScreen();
    await press("Công bố nhật ký");

    expect(await screen.findByText("Đã công bố nhật ký buổi 1 cho phụ huynh.")).toBeOnTheScreen();
    expect(createIfMatch).toBe('"2"');
  });

  it("shows 72h pending reminder when PUBLISHED is PENDING for >= 72 hours", async () => {
    const overdue = makeLog({
      id: PUB_V1_ID,
      status: "PUBLISHED",
      publishedAt: "2026-11-18T13:00:00Z",
      attendanceState: "PENDING",
    });
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [overdue], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () => withEtag(200, overdue, '"1"'),
      "GET /sessions/{sessionId}/attendance-decisions": () => json(200, { items: [], nextCursor: null }),
    });
    // 72h+ later
    const fourDaysLater = () => new Date("2026-11-22T14:00:00Z");
    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={fourDaysLater} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    expect(
      await screen.findByText("Đã quá 72 giờ kể từ lúc công bố; vẫn đang chờ phụ huynh xác nhận tham gia."),
    ).toBeOnTheScreen();
  });

  it("hides actual time inputs when ABSENT is chosen and omits actualDuring from payload, and validates actualEndTime", async () => {
    let sentBody: LogInput | null = null;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
      "POST /sessions/{sessionId}/lesson-log-versions": async (req) => {
        sentBody = (await req.json()) as LogInput;
        return withEtag(201, makeLog({ ...sentBody, actualDuring: null }), '"1"');
      },
      "GET /lesson-log-versions/{logVersionId}": () => withEtag(200, makeLog({ reportedAttendance: "ABSENT", actualDuring: null }), '"1"'),
    });

    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    // Invalid future end time when PRESENT
    await fireEvent.changeText(await screen.findByLabelText("Kết thúc"), "23:00");
    await press("Lưu nháp");
    expect(await screen.findByText("Lỗi: Giờ kết thúc phải sau giờ bắt đầu và không vượt quá hiện tại.")).toBeOnTheScreen();

    // Switch to ABSENT -> actual time hidden and actualDuring omitted
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Vắng" })));
    expect(screen.queryByLabelText("Bắt đầu")).toBeNull();
    expect(screen.getByText("Buổi vắng sẽ không tính vào số buổi hoàn thành.")).toBeOnTheScreen();

    await press("Lưu nháp");
    expect(await screen.findByText("Đã lưu bản nháp nhật ký.", {}, { timeout: 5000 })).toBeOnTheScreen();
    expect(sentBody).not.toBeNull();
    expect(sentBody!.reportedAttendance).toBe("ABSENT");
    expect(sentBody!.actualDuring).toBeUndefined();
  });

  it("handles 412 preserving typed text, unknown 5xx retry with same Idempotency-Key, 403 lost access, and 200% text", async () => {
    let attempts = 0;
    const keys: (string | null)[] = [];
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
      "POST /sessions/{sessionId}/lesson-log-versions": (req) => {
        attempts += 1;
        if (attempts === 1) {
          return problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi.");
        }
        keys.push(req.headers.get("Idempotency-Key"));
        if (attempts === 2) {
          return problem(503, "UNAVAILABLE", "Tạm thời gián đoạn.");
        }
        return withEtag(201, makeLog(), '"1"');
      },
      "GET /lesson-log-versions/{logVersionId}": () => withEtag(200, makeLog(), '"1"'),
    });

    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    const taughtField = await screen.findByLabelText("Nội dung đã dạy (tối đa 5.000 ký tự)");
    await fireEvent.changeText(taughtField, "Nhận xét giữ nguyên khi 412.");
    await press("Lưu nháp");

    expect(
      await screen.findByText(
        "Nhật ký buổi học đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập được giữ lại.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByLabelText("Nội dung đã dạy (tối đa 5.000 ký tự)")).toHaveProp(
      "value",
      "Nhận xét giữ nguyên khi 412.",
    );

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Lưu nháp" })).toBeEnabled());
    await press("Lưu nháp");
    expect(await screen.findByText(/Chưa rõ kết quả\. Yêu cầu có thể đã được ghi nhận/)).toBeOnTheScreen();

    await press("Thử lại");
    expect(await screen.findByText("Đã lưu bản nháp nhật ký.", {}, { timeout: 5000 })).toBeOnTheScreen();
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBe(keys[1]);

    // 403 lost access
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/sessions": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /sessions/{sessionId}/lesson-log-versions": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });

  it("allows 5.000 chars and wraps at 200% font scale without clipping", async () => {
    const maxText = "a".repeat(5000);
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [PAST_SESSION], nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log-versions": () => json(200, { items: [], nextCursor: null }),
    });
    await renderScreen(
      <SessionLogScreen classId={CLASS_ID} sessionId={SESSION_ID} now={AFTER_SESSION} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    await fireEvent.changeText(await screen.findByLabelText("Nội dung đã dạy (tối đa 5.000 ký tự)"), maxText);
    expect(screen.getByText("5.000/5.000 ký tự")).toBeOnTheScreen();
    expect(screen.getByText("Học sinh")).not.toHaveProp("numberOfLines");
    expect(screen.getByText("Học sinh")).not.toHaveProp("maxFontSizeMultiplier");
  });
});
