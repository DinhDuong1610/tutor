import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { PlanDraft } from "../labels";
import { DraftEditorScreen } from "./DraftEditorScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000003";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";
const PLAN_V2_ID = "77777777-7777-4777-8777-777777777778";
const MAT_ID = "aaaaaaa0-0000-4000-8000-000000000001";
const SEG_ID = "11111111-1111-4111-8111-111111111111";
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
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};

const makeDraft = (overrides: Partial<PlanDraft> = {}): PlanDraft => ({
  id: PLAN_V1_ID,
  planId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  classId: CLASS_ID,
  sessionId: SESSION_ID,
  contextId: null,
  revision: 2,
  planRevision: 2,
  version: 1,
  state: "DRAFT",
  origin: "AI",
  title: "Hằng đẳng thức đáng nhớ",
  goal: "Nắm chắc 3 hằng đẳng thức đầu tiên.",
  activities: [
    { ordinal: 1, kind: "REVIEW", content: "Nhắc lại quy tắc nhân đa thức.", minutes: 20 },
    { ordinal: 2, kind: "PRACTICE", content: "Giải 5 bài tập khai triển.", minutes: 50 },
  ],
  homework: "Làm bài 1–4 trang 12.",
  privateDraftAnswer: "Bài 4 chú ý dấu trừ ở (a - b)^2.",
  citations: [
    {
      materialVersionId: MAT_ID,
      segmentId: SEG_ID,
      materialTitle: "Đề cương đại số 8",
      locator: "Trang 2 · Đoạn 1",
      excerpt: "(a + b)^2 = a^2 + 2ab + b^2",
      activityOrdinal: 1,
    },
  ],
  warnings: ["Nguồn 'Đề cương đại số 8' đã bị thu hồi; hãy bỏ nguồn trước khi công bố lại."],
  ...overrides,
});

function withEtag(status: number, body: unknown, etag = '"2"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const sent = (server: ReturnType<typeof mockApi>, method: string, end: string) =>
  server.requests.filter((r) => r.method === method && new URL(r.url).pathname.endsWith(end));

describe("GS09 Chỉnh sửa bản nháp giáo án", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  it("renders draft overview, duration mismatch notice, private answer guard, removes citation, and saves title/goal", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(1);
    let currentDraft = makeDraft();
    let revision = 2;

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, currentDraft, `"${revision}"`),
      "GET /classes/{classId}": () => json(200, CLASS),
      "PATCH /plan-versions/{planVersionId}": async (req) => {
        expect(req.headers.get("If-Match")).toBe(`"${revision}"`);
        const body = await req.json();
        revision += 1;
        currentDraft = { ...currentDraft, ...body, revision };
        return withEtag(200, currentDraft, `"${revision}"`);
      },
    });

    const handlers = {
      onBack: jest.fn(),
      onEditActivity: jest.fn(),
      onAddActivity: jest.fn(),
      onEditHomework: jest.fn(),
      onOpenCitation: jest.fn(),
    };
    await renderScreen(<DraftEditorScreen planVersionId={PLAN_V1_ID} {...handlers} />, {
      session: fakeSession("TUTOR"),
    });

    expect(await screen.findByText(/Nguồn 'Đề cương đại số 8' đã bị thu hồi/)).toBeOnTheScreen();
    expect(screen.getByText(/Tổng thời lượng các hoạt động hiện là 70 phút, khác với thời lượng buổi học 90 phút/)).toBeOnTheScreen();
    expect(screen.getByText("Đáp án riêng tư (chỉ gia sư thấy)")).toBeOnTheScreen();
    expect(screen.getByText("Do AI tạo nháp, cần rà soát và đối chiếu nguồn")).toBeOnTheScreen();
    expect(screen.getByText("Hoạt động 1 · Ôn tập")).toBeOnTheScreen();
    expect(screen.getByText("Nguồn: Đề cương đại số 8 · Trang 2 · Đoạn 1")).toBeOnTheScreen();
    expect(screen.getByText("Tự biên soạn")).toBeOnTheScreen();
    expect(screen.getByText("Nhắc lại quy tắc nhân đa thức.")).toHaveProp("numberOfLines", 3);
    expect(screen.getAllByText("Sửa ›")).toHaveLength(2);
    expect(screen.getByText("Bài 4 chú ý dấu trừ ở (a - b)^2.")).toBeOnTheScreen();

    await press("Xem đoạn nguồn Trang 2 · Đoạn 1 ›");
    expect(handlers.onOpenCitation).toHaveBeenCalledWith(PLAN_V1_ID, SEG_ID);

    await press("Sửa hoạt động 1 ›");
    expect(handlers.onEditActivity).toHaveBeenCalledWith(PLAN_V1_ID, 1);

    await press("+ Thêm hoạt động");
    expect(handlers.onAddActivity).toHaveBeenCalledWith(PLAN_V1_ID);

    await press("Sửa bài tập & đáp án ›");
    expect(handlers.onEditHomework).toHaveBeenCalledWith(PLAN_V1_ID);

    // Remove revoked citation
    await press("Bỏ nguồn 1");
    expect(await screen.findByText("Chưa có trích dẫn nguồn học liệu nào trong bản nháp này.")).toBeOnTheScreen();

    // Update overview
    await fireEvent.changeText(screen.getByLabelText("Tiêu đề giáo án"), "Hằng đẳng thức nâng cao");
    await press("Lưu nháp");
    expect(await screen.findByText("Đã lưu bản nháp giáo án.")).toBeOnTheScreen();
  });

  it("branches an APPROVED version into a new DRAFT version on edit", async () => {
    const approved = makeDraft({ state: "APPROVED", warnings: [] });
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, approved, '"5"'),
      "GET /classes/{classId}": () => json(200, CLASS),
      "POST /classes/{classId}/sessions/{sessionId}/plan-versions": async (req) => {
        const body = await req.json();
        expect(body.baseVersionId).toBe(PLAN_V1_ID);
        expect(body.title).toBe("Bản sửa từ bản đã duyệt");
        return withEtag(201, makeDraft({ id: PLAN_V2_ID, version: 2, state: "DRAFT", title: body.title }), '"1"');
      },
    });

    const onDraftBranched = jest.fn();
    await renderScreen(
      <DraftEditorScreen
        planVersionId={PLAN_V1_ID}
        onBack={jest.fn()}
        onEditActivity={jest.fn()}
        onAddActivity={jest.fn()}
        onEditHomework={jest.fn()}
        onOpenCitation={jest.fn()}
        onDraftBranched={onDraftBranched}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText(/Khi chỉnh sửa và lưu, hệ thống sẽ tạo một bản nháp mới/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Tiêu đề giáo án"), "Bản sửa từ bản đã duyệt");
    await press("Lưu nháp");
    await waitFor(() => expect(onDraftBranched).toHaveBeenCalledWith(PLAN_V2_ID));
  });

  it("INV-23 preserves typed title on 412 reload and resolves X-Operation-Id / retry with same Idempotency-Key", async () => {
    let revision = 2;
    let attempts = 0;
    const keys: (string | null)[] = [];

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, makeDraft({ revision, warnings: [] }), `"${revision}"`),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy."),
      "PATCH /plan-versions/{planVersionId}": async (req) => {
        attempts += 1;
        if (attempts === 1) {
          revision = 3;
          return problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi.");
        }
        keys.push(req.headers.get("Idempotency-Key"));
        if (attempts === 2) {
          return new Response(
            JSON.stringify({
              type: "urn:tutorbridge:problem:SERVICE_BUSY",
              title: "Hệ thống bận.",
              status: 503,
              code: "SERVICE_BUSY",
              detail: "Hệ thống bận.",
              traceId: "0123456789abcdef0123456789abcdef",
            }),
            { status: 503, headers: { "Content-Type": "application/problem+json", "X-Operation-Id": OP_ID } },
          );
        }
        const body = await req.json();
        return withEtag(200, makeDraft({ ...body, revision: 4, warnings: [] }), '"4"');
      },
    });

    await renderScreen(
      <DraftEditorScreen
        planVersionId={PLAN_V1_ID}
        onBack={jest.fn()}
        onEditActivity={jest.fn()}
        onAddActivity={jest.fn()}
        onEditHomework={jest.fn()}
        onOpenCitation={jest.fn()}
      />,
      { session: fakeSession("TUTOR") },
    );

    const titleField = await screen.findByLabelText("Tiêu đề giáo án");
    await fireEvent.changeText(titleField, "Tiêu đề đang sửa dở");
    await press("Lưu nháp");

    expect(await screen.findByText("Giáo án vừa thay đổi")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tiêu đề giáo án")).toHaveProp("value", "Tiêu đề đang sửa dở");

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Lưu nháp" })).toBeEnabled());
    expect(screen.getByLabelText("Tiêu đề giáo án")).toHaveProp("value", "Tiêu đề đang sửa dở");

    await press("Lưu nháp");
    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);

    await press("Thử lại");
    expect(await screen.findByText("Đã lưu bản nháp giáo án.")).toBeOnTheScreen();
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  it("handles 403 lost access and 200% font scale without truncation", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderScreen(
      <DraftEditorScreen
        planVersionId={PLAN_V1_ID}
        onBack={jest.fn()}
        onEditActivity={jest.fn()}
        onAddActivity={jest.fn()}
        onEditHomework={jest.fn()}
        onOpenCitation={jest.fn()}
      />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();

    server.restore();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, makeDraft({ warnings: [] }), '"2"'),
      "GET /classes/{classId}": () => json(200, CLASS),
    });
    await renderScreen(
      <DraftEditorScreen
        planVersionId={PLAN_V1_ID}
        onBack={jest.fn()}
        onEditActivity={jest.fn()}
        onAddActivity={jest.fn()}
        onEditHomework={jest.fn()}
        onOpenCitation={jest.fn()}
      />,
      { session: fakeSession("TUTOR") },
    );
    const activityBody = await screen.findByText("Nhắc lại quy tắc nhân đa thức.");
    expect(activityBody.props.numberOfLines).toBeUndefined();

    // 422 SOURCE_SEGMENT_NOT_USABLE preserves typed title and explains why save failed
    server.restore();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, makeDraft({ warnings: [] }), '"2"'),
      "GET /classes/{classId}": () => json(200, CLASS),
      "PATCH /plan-versions/{planVersionId}": () =>
        problem(422, "SOURCE_SEGMENT_NOT_USABLE", "Đoạn nguồn không còn dùng được."),
    });
    await renderScreen(
      <DraftEditorScreen
        planVersionId={PLAN_V1_ID}
        onBack={jest.fn()}
        onEditActivity={jest.fn()}
        onAddActivity={jest.fn()}
        onEditHomework={jest.fn()}
        onOpenCitation={jest.fn()}
      />,
      { session: fakeSession("TUTOR") },
    );
    await fireEvent.changeText(await screen.findByLabelText("Tiêu đề giáo án"), "Tiêu đề giữ nguyên sau 422");
    await press("Lưu nháp");
    expect(await screen.findByText("Đoạn nguồn không còn sử dụng được")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tiêu đề giáo án")).toHaveProp("value", "Tiêu đề giữ nguyên sau 422");
  });
});
