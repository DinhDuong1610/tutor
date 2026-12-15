import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import type { MaterialVersion } from "@/features/materials/labels";
import type { LogVersion } from "@/features/session-logs/labels";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { AiAvailability, AiJob, Context, PlanDraft } from "../labels";
import { PlanningContextScreen } from "./PlanningContextScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_1_ID = "00000000-0000-4000-8000-000000000001";
const SESSION_2_ID = "00000000-0000-4000-8000-000000000002";
const SESSION_3_ID = "00000000-0000-4000-8000-000000000003";
const GOAL_VERSION_ID = "4f108d72-6e95-4ecb-9e87-a14d406f3254";
const CONTEXT_ID = "55555555-5555-4555-8555-555555555555";
const JOB_ID = "66666666-6666-4666-8666-666666666666";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";
const LOG_COMPLETED_ID = "88888888-8888-4888-8888-888888888888";
const OP_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

const CLASS = {
  id: CLASS_ID,
  studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  studentDisplayName: "Minh An",
  tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
  revision: 1,
  state: "ACTIVE" as const,
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: GOAL_VERSION_ID,
  goal: "Củng cố hằng đẳng thức và phân thức đại số.",
};

const SESSIONS = [
  {
    id: SESSION_1_ID,
    classId: CLASS_ID,
    ordinal: 1,
    revision: 1,
    state: "SCHEDULED" as const,
    resultState: "COMPLETED" as const,
    makeupForId: null,
    during: { start: "2026-11-18T11:00:00Z", end: "2026-11-18T12:30:00Z" },
  },
  {
    id: SESSION_2_ID,
    classId: CLASS_ID,
    ordinal: 2,
    revision: 1,
    state: "SCHEDULED" as const,
    resultState: "DISPUTED" as const,
    makeupForId: null,
    during: { start: "2026-11-23T11:00:00Z", end: "2026-11-23T12:30:00Z" },
  },
  {
    id: SESSION_3_ID,
    classId: CLASS_ID,
    ordinal: 3,
    revision: 1,
    state: "SCHEDULED" as const,
    resultState: "UPCOMING" as const,
    makeupForId: null,
    during: { start: "2026-11-25T11:00:00Z", end: "2026-11-25T12:30:00Z" },
  },
];

const COMPLETED_LOG: LogVersion = {
  id: LOG_COMPLETED_ID,
  classId: CLASS_ID,
  sessionId: SESSION_1_ID,
  version: 1,
  headRevision: 2,
  status: "PUBLISHED",
  reportedAttendance: "PRESENT",
  actualDuring: SESSIONS[0].during,
  taughtContent: "Nhân đơn thức với đa thức.",
  professionalFeedback: "Con làm tốt.",
  nextPlan: "Học hằng đẳng thức.",
  publishedAt: "2026-11-18T13:00:00Z",
  attendanceState: "AGREED",
  eligibleForNewAiContext: true,
};

const makeMaterial = (n: number, overrides: Partial<MaterialVersion> = {}): MaterialVersion => ({
  id: `aaaaaaa0-0000-4000-8000-00000000000${n}`,
  classId: CLASS_ID,
  materialId: `bbbbbbb0-0000-4000-8000-00000000000${n}`,
  version: 1,
  revision: 1,
  accessEpoch: 2,
  title: `Tài liệu ${n}`,
  state: "READY",
  capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
  failureCode: null,
  mediaType: "application/pdf",
  pageCount: 6,
  segmentCount: 5,
  lowTextPages: [],
  ...overrides,
});

const makeDraft = (overrides: Partial<PlanDraft> = {}): PlanDraft => ({
  id: PLAN_V1_ID,
  planId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  classId: CLASS_ID,
  sessionId: SESSION_3_ID,
  contextId: CONTEXT_ID,
  revision: 1,
  planRevision: 1,
  version: 1,
  state: "DRAFT",
  origin: "AI",
  title: "Hằng đẳng thức",
  goal: CLASS.goal,
  activities: [{ ordinal: 1, kind: "REVIEW", content: "Ôn lại đa thức.", minutes: 15 }],
  homework: "",
  privateDraftAnswer: "",
  citations: [],
  warnings: [],
  ...overrides,
});

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const sent = (server: ReturnType<typeof mockApi>, method: string, end: string) =>
  server.requests.filter((r) => r.method === method && new URL(r.url).pathname.endsWith(end));

describe("GS08 Ngữ cảnh soạn bài cho buổi học", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  it("INV-54 freezes eligible logs + up to 5 sources, starts AI job, polls COMPLETED, and opens GS09 draft", async () => {
    const mats = [1, 2, 3, 4, 5, 6].map((n) => makeMaterial(n));
    let jobReads = 0;
    const availability: AiAvailability = {
      enabled: true,
      reasonCode: null,
      classDayRemaining: 4,
      tutorDayRemaining: 19,
      policyVersion: "policy-2026-12",
    };

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () => json(200, COMPLETED_LOG),
      "GET /classes/{classId}/materials": () => json(200, { items: mats, nextCursor: null }),
      "GET /classes/{classId}/ai-availability": () => json(200, availability),
      "GET /classes/{classId}/ai-jobs": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        json(200, { items: [], nextCursor: null }),
      "POST /classes/{classId}/preparation-contexts": async (req) => {
        const body = await req.json();
        expect(body).toEqual({
          sessionId: SESSION_3_ID,
          goalVersionId: GOAL_VERSION_ID,
          topic: "Hằng đẳng thức (a + b)^2",
          sources: mats.slice(0, 5).map((m) => ({ materialVersionId: m.id, accessEpoch: m.accessEpoch })),
          eligibleLogVersionIds: [LOG_COMPLETED_ID],
          configVersion: "policy-2026-12",
        });
        const ctx: Context = { id: CONTEXT_ID, classId: CLASS_ID, durationMinutes: 90, ...body };
        return withEtag(201, ctx, '"1"');
      },
      "POST /classes/{classId}/ai-jobs": async (req) => {
        expect(await req.json()).toEqual({ contextId: CONTEXT_ID });
        const job: AiJob = {
          id: JOB_ID,
          classId: CLASS_ID,
          state: "QUEUED",
          createdAt: "2026-11-24T08:00:00Z",
          deadlineAt: "2026-11-24T08:05:00Z",
          resultPlanVersionId: null,
          failureCode: null,
        };
        return withEtag(202, job, '"1"');
      },
      "GET /ai-jobs/{jobId}": () => {
        jobReads += 1;
        return json(200, {
          id: JOB_ID,
          classId: CLASS_ID,
          state: jobReads >= 2 ? "COMPLETED" : "RUNNING",
          createdAt: "2026-11-24T08:00:00Z",
          deadlineAt: "2026-11-24T08:05:00Z",
          resultPlanVersionId: jobReads >= 2 ? PLAN_V1_ID : null,
          failureCode: null,
        } satisfies AiJob);
      },
    });

    const onOpenDraft = jest.fn();
    await renderScreen(
      <PlanningContextScreen
        classId={CLASS_ID}
        sessionId={SESSION_3_ID}
        onBack={jest.fn()}
        onOpenDraft={onOpenDraft}
        pollIntervalMs={40}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Buổi 1 · Đã xác nhận hai phía")).toBeOnTheScreen();
    expect(screen.getByText("AI sẵn sàng · còn 4/5 lượt của lớp · còn 19/20 lượt của bạn")).toBeOnTheScreen();
    expect(screen.getByText("Nguồn dùng cho bài")).toBeOnTheScreen();
    expect(screen.getByText("0/5 đã chọn")).toBeOnTheScreen();
    expect(screen.getByText("Chủ đề buổi học *")).toBeOnTheScreen();
    await press("Tạo nháp bằng AI ›");
    await waitFor(() => expect(screen.getByLabelText("Chủ đề buổi học *")).toHaveProp(
      "accessibilityHint", "Nhập chủ đề buổi học trước khi soạn bài.",
    ));
    expect(sent(server, "POST", "/preparation-contexts")).toHaveLength(0);
    expect(screen.queryByText(/Buổi 2/)).toBeNull();
    expect(sent(server, "GET", `/${SESSION_2_ID}/lesson-log`)).toHaveLength(0);

    await fireEvent.changeText(screen.getByLabelText("Chủ đề buổi học *"), "Hằng đẳng thức (a + b)^2");
    for (let i = 1; i <= 5; i++) {
      await act(async () => fireEvent.press(screen.getByRole("checkbox", { name: new RegExp(`Tài liệu ${i}`) })));
    }
    expect(screen.getByRole("checkbox", { name: /Tài liệu 6/ })).toBeDisabled();
    expect(screen.getByText("5/5 đã chọn")).toBeOnTheScreen();

    await press("Tạo nháp bằng AI ›");

    await waitFor(() => expect(onOpenDraft).toHaveBeenCalledWith(PLAN_V1_ID));
  });

  it("cancels a pending AI job with ReasonInput reasonCode OTHER", async () => {
    let jobState: AiJob["state"] = "RUNNING";
    const job: AiJob = {
      id: JOB_ID,
      classId: CLASS_ID,
      state: "RUNNING",
      createdAt: "2026-11-24T08:00:00Z",
      deadlineAt: "2026-11-24T08:05:00Z",
      resultPlanVersionId: null,
      failureCode: null,
    };

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: SESSIONS, nextCursor: null }),
      "GET /sessions/{sessionId}/lesson-log": () => json(200, COMPLETED_LOG),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/ai-availability": () =>
        json(200, { enabled: true, reasonCode: null, classDayRemaining: 5, tutorDayRemaining: 20, policyVersion: "v1" }),
      "GET /classes/{classId}/ai-jobs": () => json(200, { items: [{ ...job, state: jobState }], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        json(200, { items: [], nextCursor: null }),
      "GET /ai-jobs/{jobId}": () => json(200, { ...job, state: jobState }),
      "POST /ai-jobs/{jobId}/cancel": async (req) => {
        expect(await req.json()).toEqual({ reasonCode: "OTHER" });
        jobState = "CANCELLED";
        return withEtag(200, { ...job, state: "CANCELLED" }, '"2"');
      },
    });

    await renderScreen(
      <PlanningContextScreen
        classId={CLASS_ID}
        sessionId={SESSION_3_ID}
        onBack={jest.fn()}
        onOpenDraft={jest.fn()}
        pollIntervalMs={60_000}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("AI đang soạn")).toBeOnTheScreen();
    await press("Hủy yêu cầu AI");

    expect(await screen.findByText("Đã hủy AI")).toBeOnTheScreen();
    expect(screen.getByText(/Yêu cầu AI đã được hủy/)).toBeOnTheScreen();
  });

  it("supports manual drafting when AI is disabled and reopens existing drafts", async () => {
    const existing = makeDraft({ origin: "MANUAL", title: "Giáo án đã lưu" });
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSIONS[2]], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/ai-availability": () =>
        json(200, {
          enabled: false,
          reasonCode: "FEATURE_DISABLED",
          classDayRemaining: 0,
          tutorDayRemaining: 0,
          policyVersion: "v1",
        }),
      "GET /classes/{classId}/ai-jobs": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        json(200, { items: [existing], nextCursor: null }),
      "POST /classes/{classId}/preparation-contexts": () =>
        withEtag(
          201,
          {
            id: CONTEXT_ID,
            classId: CLASS_ID,
            sessionId: SESSION_3_ID,
            goalVersionId: GOAL_VERSION_ID,
            durationMinutes: 90,
            topic: "Phân tích đa thức",
            sources: [],
            eligibleLogVersionIds: [],
            configVersion: "v1",
          },
          '"1"',
        ),
      "POST /classes/{classId}/sessions/{sessionId}/plan-versions": async (req) => {
        const body = await req.json();
        expect(body.title).toBe("Phân tích đa thức");
        expect(body.activities).toHaveLength(1);
        return withEtag(201, makeDraft({ id: "new-plan-1", title: "Phân tích đa thức", origin: "MANUAL" }), '"1"');
      },
    });

    const onOpenDraft = jest.fn();
    await renderScreen(
      <PlanningContextScreen
        classId={CLASS_ID}
        sessionId={SESSION_3_ID}
        onBack={jest.fn()}
        onOpenDraft={onOpenDraft}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText(/Tính năng AI chưa bật ở giai đoạn này/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Tạo nháp bằng AI ›" })).toBeNull();

    await press("Tiếp tục sửa nháp ›");
    expect(onOpenDraft).toHaveBeenCalledWith(PLAN_V1_ID);

    // Blank topic validation
    await press("Soạn thủ công ›");
    expect(await screen.findByText("Lỗi: Nhập chủ đề buổi học trước khi soạn bài.")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Chủ đề buổi học *"), "Phân tích đa thức");
    await press("Soạn thủ công ›");
    await waitFor(() => expect(onOpenDraft).toHaveBeenCalledWith("new-plan-1"));
  });

  it("handles unknown 5xx retry with X-Operation-Id without duplicating Context, 403 lost access, and 200% font scale", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    let planAttempts = 0;
    const planKeys: (string | null)[] = [];

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSIONS[2]], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [makeMaterial(1)], nextCursor: null }),
      "GET /classes/{classId}/ai-availability": () =>
        json(200, { enabled: false, reasonCode: "FEATURE_DISABLED", classDayRemaining: 0, tutorDayRemaining: 0, policyVersion: "v1" }),
      "GET /classes/{classId}/ai-jobs": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        json(200, { items: [], nextCursor: null }),
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy."),
      "POST /classes/{classId}/preparation-contexts": () =>
        withEtag(
          201,
          {
            id: CONTEXT_ID,
            classId: CLASS_ID,
            sessionId: SESSION_3_ID,
            goalVersionId: GOAL_VERSION_ID,
            durationMinutes: 90,
            topic: "Nháp ổn định",
            sources: [],
            eligibleLogVersionIds: [],
            configVersion: "v1",
          },
          '"1"',
        ),
      "POST /classes/{classId}/sessions/{sessionId}/plan-versions": (req) => {
        planAttempts += 1;
        planKeys.push(req.headers.get("Idempotency-Key"));
        if (planAttempts === 1) {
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
        return withEtag(201, makeDraft({ id: "recovered-plan", origin: "MANUAL" }), '"1"');
      },
    });

    const onOpenDraft = jest.fn();
    await renderScreen(
      <PlanningContextScreen
        classId={CLASS_ID}
        sessionId={SESSION_3_ID}
        onBack={jest.fn()}
        onOpenDraft={onOpenDraft}
      />,
      { session: fakeSession("TUTOR") },
    );

    const matTitle = await screen.findByText("Tài liệu 1");
    expect(matTitle.props.numberOfLines).toBeUndefined();

    await fireEvent.changeText(screen.getByLabelText("Chủ đề buổi học *"), "Nháp ổn định");
    await press("Soạn thủ công ›");

    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);
    expect(sent(server, "POST", "/preparation-contexts")).toHaveLength(1);

    await press("Thử lại");
    await waitFor(() => expect(onOpenDraft).toHaveBeenCalledWith("recovered-plan"));
    expect(sent(server, "POST", "/preparation-contexts")).toHaveLength(1);
    expect(planKeys).toHaveLength(2);
    expect(planKeys[1]).toBe(planKeys[0]);

    // 403 lost access
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/sessions": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/materials": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/ai-availability": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/ai-jobs": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderScreen(
      <PlanningContextScreen
        classId={CLASS_ID}
        sessionId={SESSION_3_ID}
        onBack={jest.fn()}
        onOpenDraft={jest.fn()}
      />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });

  it("blocks missing READ_DERIVATIVE selection, blocks AI when USE_AI missing while allowing manual, handles FAILED AI job, and locks ENDED class", async () => {
    const SESSION_4_ID = "00000000-0000-4000-8000-000000000004";
    const SESSION_4 = {
      ...SESSIONS[2],
      id: SESSION_4_ID,
      ordinal: 4,
      during: { start: "2030-12-02T11:00:00Z", end: "2030-12-02T12:30:00Z" },
    };
    const noParentGrant = makeMaterial(1, {
      title: "Chưa cấp phụ huynh",
      capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: false },
    });
    const noAiGrant = makeMaterial(2, {
      title: "Chỉ soạn tay",
      capabilities: { viewOriginal: true, downloadOriginal: true, useAi: false, readDerivative: true },
    });

    const onOpenMaterial = jest.fn();
    const onOpenDraft = jest.fn();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () =>
        json(200, { items: [SESSIONS[2], SESSION_4], nextCursor: null }),
      "GET /classes/{classId}/materials": () =>
        json(200, { items: [noParentGrant, noAiGrant], nextCursor: null }),
      "GET /classes/{classId}/ai-availability": () =>
        json(200, {
          enabled: true,
          reasonCode: null,
          classDayRemaining: 5,
          tutorDayRemaining: 20,
          policyVersion: "v1",
        }),
      "GET /classes/{classId}/ai-jobs": () =>
        json(200, {
          items: [
            {
              id: JOB_ID,
              classId: CLASS_ID,
              state: "FAILED",
              createdAt: "2026-11-24T08:00:00Z",
              deadlineAt: "2026-11-24T08:05:00Z",
              resultPlanVersionId: null,
              failureCode: "AI_TIMEOUT",
            },
          ],
          nextCursor: null,
        }),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        json(200, { items: [], nextCursor: null }),
      "POST /classes/{classId}/preparation-contexts": async (req) => {
        const body = await req.json();
        expect(body.sessionId).toBe(SESSION_4_ID);
        expect(body.sources).toEqual([{ materialVersionId: noAiGrant.id, accessEpoch: noAiGrant.accessEpoch }]);
        return withEtag(201, { id: CONTEXT_ID, classId: CLASS_ID, durationMinutes: 90, ...body }, '"1"');
      },
      "POST /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        withEtag(201, makeDraft({ id: "manual-after-grant", sessionId: SESSION_4_ID, origin: "MANUAL" }), '"1"'),
    });

    await renderScreen(
      <PlanningContextScreen
        classId={CLASS_ID}
        sessionId={SESSION_3_ID}
        onBack={jest.fn()}
        onOpenDraft={onOpenDraft}
        onOpenMaterial={onOpenMaterial}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByRole("checkbox", { name: /Chưa cấp phụ huynh/ })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /Chỉ soạn tay/ })).toBeEnabled();

    await press("Cấp quyền Chưa cấp phụ huynh ›");
    expect(onOpenMaterial).toHaveBeenCalledWith(noParentGrant.id);

    await act(async () => fireEvent.press(screen.getByRole("checkbox", { name: /Chỉ soạn tay/ })));
    expect(screen.getByText(/Học liệu đã chọn chưa có quyền Dùng cho AI/)).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Tạo nháp bằng AI ›" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Soạn thủ công ›" })).toBeEnabled();

    await press("Đổi ›");
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: /Buổi 4/ })));
    expect(await screen.findByText("Buổi 4 · 90 phút")).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Chủ đề buổi học *"), "Ôn tập học kỳ");
    await press("Soạn thủ công ›");
    await waitFor(() => expect(onOpenDraft).toHaveBeenCalledWith("manual-after-grant"));

    // ENDED class hides creation buttons (AC-UC08-03)
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, { ...CLASS, state: "ENDED" }),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSIONS[2]], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/ai-availability": () =>
        json(200, { enabled: false, reasonCode: "FEATURE_DISABLED", classDayRemaining: 0, tutorDayRemaining: 0, policyVersion: "v1" }),
      "GET /classes/{classId}/ai-jobs": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/plan-versions": () =>
        json(200, { items: [], nextCursor: null }),
    });
    await renderScreen(
      <PlanningContextScreen
        classId={CLASS_ID}
        sessionId={SESSION_3_ID}
        onBack={jest.fn()}
        onOpenDraft={jest.fn()}
      />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Lớp học đã kết thúc nên không tạo giáo án mới.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Soạn thủ công ›" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Tạo nháp bằng AI ›" })).toBeNull();
  });
});
