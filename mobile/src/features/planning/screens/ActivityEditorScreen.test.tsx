import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import type { MaterialVersion, SourceSegment } from "@/features/materials/labels";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { PlanDraft } from "../labels";
import { ActivityEditorScreen } from "./ActivityEditorScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000003";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";
const MAT_ID = "aaaaaaa0-0000-4000-8000-000000000001";
const SEG_1 = "11111111-1111-4111-8111-111111111111";
const SEG_2 = "22222222-2222-4222-8222-222222222222";
const OP_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";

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
  title: "Hằng đẳng thức",
  goal: "Nắm 3 hằng đẳng thức.",
  activities: [
    { ordinal: 1, kind: "REVIEW", content: "Ôn lại nhân đa thức.", minutes: 15 },
    { ordinal: 2, kind: "PRACTICE", content: "Giải bài tập cơ bản.", minutes: 45 },
  ],
  homework: "",
  privateDraftAnswer: "",
  citations: [
    {
      materialVersionId: MAT_ID,
      segmentId: SEG_1,
      materialTitle: "Tài liệu 1",
      locator: "Tr.1",
      excerpt: "Ghi chú 1",
      activityOrdinal: 1,
    },
    {
      materialVersionId: MAT_ID,
      segmentId: SEG_2,
      materialTitle: "Tài liệu 1",
      locator: "Tr.2",
      excerpt: "Ghi chú 2",
      activityOrdinal: 2,
    },
  ],
  warnings: [],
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

describe("GS09 ActivityEditorScreen", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  it("edits activity, enforces 0..120 minutes, adds new activity, and deletes non-last activity reindexing citations", async () => {
    let draft = makeDraft();
    let revision = 2;

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, `"${revision}"`),
      "PATCH /plan-versions/{planVersionId}": async (req) => {
        const body = await req.json();
        revision += 1;
        draft = { ...draft, ...body, revision };
        return withEtag(200, draft, `"${revision}"`);
      },
    });

    const onSaved = jest.fn();
    await renderScreen(
      <ActivityEditorScreen planVersionId={PLAN_V1_ID} ordinal={1} onBack={jest.fn()} onSaved={onSaved} />,
      { session: fakeSession("TUTOR") },
    );

    await screen.findByLabelText("Thời lượng (phút)");
    assertMobileA11y();
    await fireEvent.changeText(screen.getByLabelText("Thời lượng (phút)"), "150");
    await press("Lưu hoạt động");
    expect(await screen.findByText("Lỗi: Thời lượng hoạt động từ 0 đến 120 phút.")).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Vận dụng" })));
    await fireEvent.changeText(screen.getByLabelText("Thời lượng (phút)"), "30");
    await fireEvent.changeText(screen.getByLabelText("Nội dung hoạt động"), "Vận dụng thực tế tính diện tích.");
    await press("Lưu hoạt động");
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PLAN_V1_ID));
    expect(draft.activities[0]).toEqual({
      ordinal: 1,
      kind: "APPLICATION",
      minutes: 30,
      content: "Vận dụng thực tế tính diện tích.",
    });

    // Delete activity 1 -> activity 2 becomes ordinal 1 and its citation activityOrdinal shifts 2 -> 1
    await press("Xóa hoạt động");
    const sheet = screen.getByRole("header", { name: "Xóa hoạt động này?" }).parent!;
    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Xác nhận xóa" })));
    await waitFor(() => expect(onSaved).toHaveBeenCalledTimes(2));
    expect(draft.activities).toEqual([
      { ordinal: 1, kind: "PRACTICE", content: "Giải bài tập cơ bản.", minutes: 45 },
    ]);
    expect(draft.citations).toEqual([
      expect.objectContaining({ segmentId: SEG_2, activityOrdinal: 1 }),
    ]);

    // Add mode appends new activity at ordinal 2
    onSaved.mockClear();
    await renderScreen(
      <ActivityEditorScreen planVersionId={PLAN_V1_ID} ordinal={null} onBack={jest.fn()} onSaved={onSaved} />,
      { session: fakeSession("TUTOR") },
    );
    await fireEvent.changeText(await screen.findByLabelText("Nội dung hoạt động"), "Tổng kết cuối buổi.");
    await fireEvent.changeText(screen.getByLabelText("Thời lượng (phút)"), "10");
    await press("Thêm hoạt động");
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PLAN_V1_ID));
    expect(draft.activities).toHaveLength(2);
    expect(draft.activities[1]).toEqual({
      ordinal: 2,
      kind: "PRACTICE",
      minutes: 10,
      content: "Tổng kết cuối buổi.",
    });
  });

  it("blocks deleting the last remaining activity and handles 412, unknown 5xx retry, 404 lost access, and 200% font", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    let revision = 2;
    let attempts = 0;
    const keys: (string | null)[] = [];
    const singleDraft = makeDraft({
      activities: [{ ordinal: 1, kind: "REVIEW", content: "Hoạt động duy nhất.", minutes: 60 }],
      citations: [],
    });

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, { ...singleDraft, revision }, `"${revision}"`),
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy."),
      "PATCH /plan-versions/{planVersionId}": (req) => {
        attempts += 1;
        if (attempts === 1) {
          revision = 3;
          return problem(412, "PRECONDITION_FAILED", "Đã đổi.");
        }
        keys.push(req.headers.get("Idempotency-Key"));
        if (attempts === 2) {
          return new Response(
            JSON.stringify({
              type: "urn:tutorbridge:problem:SERVICE_BUSY",
              title: "Bận.",
              status: 503,
              code: "SERVICE_BUSY",
              detail: "Bận.",
              traceId: "0123456789abcdef0123456789abcdef",
            }),
            { status: 503, headers: { "Content-Type": "application/problem+json", "X-Operation-Id": OP_ID } },
          );
        }
        return withEtag(200, { ...singleDraft, revision: 4 }, '"4"');
      },
    });

    const onSaved = jest.fn();
    await renderScreen(
      <ActivityEditorScreen planVersionId={PLAN_V1_ID} ordinal={1} onBack={jest.fn()} onSaved={onSaved} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText(/Giáo án cần có ít nhất 1 hoạt động/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Xóa hoạt động" })).toBeNull();

    await fireEvent.changeText(screen.getByLabelText("Nội dung hoạt động"), "Nội dung mới đang nhập");
    await press("Lưu hoạt động");

    expect(await screen.findByText("Giáo án vừa thay đổi")).toBeOnTheScreen();
    expect(screen.getByLabelText("Nội dung hoạt động")).toHaveProp("value", "Nội dung mới đang nhập");

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Lưu hoạt động" })).toBeEnabled());
    await press("Lưu hoạt động");

    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);

    await press("Thử lại");
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PLAN_V1_ID));
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);

    // 404 lost access
    server.restore();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => problem(404, "PLAN_VERSION_NOT_FOUND", "Không thấy."),
    });
    await renderScreen(
      <ActivityEditorScreen planVersionId={PLAN_V1_ID} ordinal={1} onBack={jest.fn()} onSaved={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText(/Không tìm thấy nội dung này/)).toBeOnTheScreen();
  });

  it("attaches usable SourceSegment citations (filtering usable=false), opens citation, detaches, and surfaces 422 SOURCE_SEGMENT_NOT_USABLE", async () => {
    const SEG_NEW = "33333333-3333-4333-8333-333333333333";
    const SEG_UNUSABLE = "44444444-4444-4444-8444-444444444444";
    const MATERIAL: MaterialVersion = {
      id: MAT_ID,
      classId: CLASS_ID,
      materialId: "bbbbbbb0-0000-4000-8000-000000000001",
      version: 1,
      revision: 2,
      accessEpoch: 2,
      title: "Đề cương đại số 8",
      state: "READY",
      capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
      failureCode: null,
      mediaType: "application/pdf",
      pageCount: 5,
      segmentCount: 2,
      lowTextPages: [],
    };
    const USABLE_SEG: SourceSegment = {
      id: SEG_NEW,
      materialVersionId: MAT_ID,
      locator: "Trang 4 · Ví dụ 2",
      text: "Áp dụng (a - b)^2 = a^2 - 2ab + b^2.",
      usable: true,
    };
    const UNUSABLE_SEG: SourceSegment = {
      id: SEG_UNUSABLE,
      materialVersionId: MAT_ID,
      locator: "Trang 4 · Lỗi OCR",
      text: "Đoạn công thức bị mờ.",
      usable: false,
    };

    let patchCalls = 0;
    const savedBodies: { citations: unknown[] }[] = [];
    const draft = makeDraft();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, '"2"'),
      "GET /classes/{classId}/materials": () => json(200, { items: [MATERIAL], nextCursor: null }),
      "GET /material-versions/{materialVersionId}/segments": () =>
        json(200, { items: [USABLE_SEG, UNUSABLE_SEG], nextCursor: null }),
      "PATCH /plan-versions/{planVersionId}": async (req) => {
        patchCalls += 1;
        if (patchCalls === 1) {
          return problem(422, "SOURCE_SEGMENT_NOT_USABLE", "Đoạn nguồn đã tắt.");
        }
        const body = (await req.json()) as { citations: unknown[] };
        savedBodies.push(body);
        return withEtag(200, { ...draft, ...body, revision: 3 }, '"3"');
      },
    });

    const onOpenCitation = jest.fn();
    const onSaved = jest.fn();
    await renderScreen(
      <ActivityEditorScreen
        planVersionId={PLAN_V1_ID}
        ordinal={1}
        onBack={jest.fn()}
        onSaved={onSaved}
        onOpenCitation={onOpenCitation}
      />,
      { session: fakeSession("TUTOR") },
    );

    await screen.findByText("Tài liệu 1");
    expect(screen.getByText("Tr.1")).toBeOnTheScreen();

    await press("Xem nguồn Tr.1 ›");
    expect(onOpenCitation).toHaveBeenCalledWith(PLAN_V1_ID, SEG_1);

    await press("Gắn đoạn nguồn từ học liệu ›");
    await act(async () => fireEvent.press(await screen.findByRole("button", { name: "Chọn học liệu Đề cương đại số 8" })));
    expect(await screen.findByText("Trang 4 · Ví dụ 2")).toBeOnTheScreen();
    expect(screen.queryByText("Trang 4 · Lỗi OCR")).toBeNull();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Gắn đoạn Trang 4 · Ví dụ 2" })));
    expect(await screen.findByText("2 trích dẫn")).toBeOnTheScreen();

    await press("Bỏ trích dẫn Tr.1");
    expect(screen.queryByText("Ghi chú 1")).toBeNull();

    // First save hits 422 SOURCE_SEGMENT_NOT_USABLE
    await press("Lưu hoạt động");
    expect(await screen.findByText("Đoạn nguồn không còn sử dụng được")).toBeOnTheScreen();

    // Remove and save cleanly
    await press("Bỏ trích dẫn Trang 4 · Ví dụ 2");
    await press("Lưu hoạt động");
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PLAN_V1_ID));
    expect(savedBodies[0].citations).toEqual([
      expect.objectContaining({ segmentId: SEG_2, activityOrdinal: 2 }),
    ]);
  });
});
