import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import type { MaterialVersion } from "@/features/materials/labels";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { PlanDraft, Publication } from "../labels";
import { PlanReviewScreen } from "./PlanReviewScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000003";
const PLAN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";
const PLAN_V2_ID = "77777777-7777-4777-8777-777777777778";
const MAT_1_ID = "aaaaaaa0-0000-4000-8000-000000000001";
const MAT_2_ID = "aaaaaaa0-0000-4000-8000-000000000002";
const SEG_1_ID = "11111111-1111-4111-8111-111111111111";
const SEG_2_ID = "22222222-2222-4222-8222-222222222222";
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

// Mon 21/12/2026 18:00-19:30 Vietnam time
const SESSION = {
  id: SESSION_ID,
  classId: CLASS_ID,
  ordinal: 3,
  revision: 1,
  state: "SCHEDULED" as const,
  resultState: "UPCOMING" as const,
  makeupForId: null,
  during: { start: "2026-12-21T11:00:00Z", end: "2026-12-21T12:30:00Z" },
};

const makeMaterial = (
  id: string,
  title: string,
  overrides: Partial<MaterialVersion> = {},
): MaterialVersion => ({
  id,
  classId: CLASS_ID,
  materialId: id,
  version: 1,
  revision: 1,
  accessEpoch: 1,
  title,
  state: "READY",
  capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
  failureCode: null,
  mediaType: "application/pdf",
  pageCount: 10,
  segmentCount: 5,
  lowTextPages: [],
  ...overrides,
});

const makeDraft = (overrides: Partial<PlanDraft> = {}): PlanDraft => ({
  id: PLAN_V1_ID,
  planId: PLAN_ID,
  classId: CLASS_ID,
  sessionId: SESSION_ID,
  contextId: null,
  revision: 2,
  planRevision: 5,
  version: 1,
  state: "DRAFT",
  origin: "AI",
  title: "Rút gọn phân thức",
  goal: "Học sinh rút gọn được phân thức có dùng hằng đẳng thức.",
  activities: [
    { ordinal: 1, kind: "REVIEW", content: "Ôn tập hằng đẳng thức.", minutes: 30 },
    { ordinal: 2, kind: "PRACTICE", content: "Rút gọn phân thức có hướng dẫn.", minutes: 60 },
  ],
  homework: "Làm bài 1, 2 SGK.",
  privateDraftAnswer: "Chú ý điều kiện mẫu thức khác 0.",
  citations: [
    {
      materialVersionId: MAT_1_ID,
      segmentId: SEG_1_ID,
      materialTitle: "Đề cương chương 1",
      locator: "Trang 1 · Đoạn 1",
      excerpt: "(a + b)^2 = a^2 + 2ab + b^2",
      activityOrdinal: 1,
    },
    {
      materialVersionId: MAT_2_ID,
      segmentId: SEG_2_ID,
      materialTitle: "Bài tập phân thức",
      locator: "Trang 2 · Đoạn 3",
      excerpt: "Rút gọn phân thức",
      activityOrdinal: 2,
    },
  ],
  warnings: [],
  ...overrides,
});

const makePublication = (overrides: Partial<Publication> = {}): Publication => ({
  planId: PLAN_ID,
  planVersionId: PLAN_V1_ID,
  classId: CLASS_ID,
  sessionId: SESSION_ID,
  publicationRevision: 6,
  origin: "AI",
  title: "Rút gọn phân thức",
  goal: "Học sinh rút gọn được phân thức có dùng hằng đẳng thức.",
  activities: makeDraft().activities,
  homework: "Làm bài 1, 2 SGK.",
  citations: [
    { materialVersionId: MAT_1_ID, locator: "Trang 1 · Đoạn 1" },
    { materialVersionId: MAT_2_ID, locator: "Trang 2 · Đoạn 3" },
  ],
  // 20:15, 18/12 Vietnam time
  publishedAt: "2026-12-18T13:15:00Z",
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

describe("GS10 Duyệt và công bố bài soạn", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  async function renderReview() {
    const handlers = {
      onBack: jest.fn(),
      onEditDraft: jest.fn(),
      onEditActivity: jest.fn(),
      onOpenDraft: jest.fn(),
      onOpenPublication: jest.fn(),
    };
    await renderScreen(<PlanReviewScreen planVersionId={PLAN_V1_ID} {...handlers} />, {
      session: fakeSession("TUTOR"),
    });
    return handlers;
  }

  it("renders Ready state (4/4), approves (draft ETag) then publishes (planRevision If-Match), and moves to Published", async () => {
    let draft = makeDraft();
    let pub: Publication | null = null;

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, `"${draft.revision}"`),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () =>
        json(200, {
          items: [
            makeMaterial(MAT_1_ID, "Đề cương chương 1"),
            makeMaterial(MAT_2_ID, "Bài tập phân thức"),
          ],
          nextCursor: null,
        }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        pub ? withEtag(200, pub, '"6"') : problem(404, "PUBLICATION_NOT_FOUND", "Chưa công bố."),
      "POST /plan-versions/{planVersionId}/approve": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"2"');
        expect(await req.json()).toEqual({
          checkedMath: true,
          checkedSources: true,
          checkedDuration: true,
          resolvedWarnings: true,
        });
        draft = { ...draft, state: "APPROVED", revision: 3, planRevision: 6 };
        return withEtag(200, draft, '"3"');
      },
      "POST /classes/{classId}/sessions/{sessionId}/publication": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"6"');
        expect(await req.json()).toEqual({ planVersionId: PLAN_V1_ID });
        pub = makePublication();
        return withEtag(200, pub, '"6"');
      },
    });

    const { onOpenPublication } = await renderReview();

    expect(await screen.findByText("Đạt 4/4")).toBeOnTheScreen();
    expect(screen.getByText("Do AI tạo nháp, cần rà soát và đối chiếu nguồn")).toBeOnTheScreen();
    expect(sent(server, "POST", "/approve")).toHaveLength(0);
    expect(sent(server, "POST", "/publication")).toHaveLength(0);
    expect(screen.getByText("Duyệt bài: Rút gọn phân thức")).toBeOnTheScreen();
    expect(screen.getByText("Buổi 3 · Thứ 2, 21/12 · Bản 1")).toBeOnTheScreen();
    assertMobileA11y();
    expect(screen.getByText("Tổng thời gian 90/90 phút")).toBeOnTheScreen();
    expect(screen.getByText("2 nguồn còn quyền")).toBeOnTheScreen();
    expect(screen.getByText("Đề cương chương 1 · Bài tập phân thức")).toBeOnTheScreen();
    expect(screen.getByText("Đáp án dự kiến để riêng")).toBeOnTheScreen();
    expect(screen.getByText("Phụ huynh thấy gì")).toBeOnTheScreen();

    await press("Duyệt và công bố ›");

    expect(await screen.findByText("Đã công bố cho buổi 3.")).toBeOnTheScreen();
    expect(screen.getByText("Công bố lúc 20:15, 18/12")).toBeOnTheScreen();
    expect(screen.getByText("Bởi bạn · Bản 1 · 2 nguồn")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Sửa thành nháp mới ›" })).toBeEnabled();

    await press("Xem bài soạn đã công bố ›");
    expect(onOpenPublication).toHaveBeenCalledWith(CLASS_ID, SESSION_ID);
  });

  it("renders Warning state when duration mismatches or warnings remain and hides Approve button", async () => {
    const draft = makeDraft({
      activities: [{ ordinal: 1, kind: "REVIEW", content: "Ôn lại.", minutes: 80 }],
      citations: [],
      warnings: ["Hoạt động 3 chưa có nội dung"],
    });
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, '"2"'),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
    });

    const { onEditDraft } = await renderReview();

    expect(await screen.findByText("Chưa duyệt được.")).toBeOnTheScreen();
    expect(screen.getByText("Đạt 2/4")).toBeOnTheScreen();
    expect(screen.getByText("Tổng thời gian 80/90 phút")).toBeOnTheScreen();
    expect(screen.getByText("Thiếu 10 phút so với buổi học")).toBeOnTheScreen();
    expect(screen.getByText("1 cảnh báo chưa xử lý")).toBeOnTheScreen();
    expect(screen.getByText("Hoạt động 3 chưa có nội dung")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Duyệt và công bố ›" })).toBeNull();
    expect(screen.queryByText("Phụ huynh thấy gì")).toBeNull();

    await press("Sửa tổng thời gian");
    expect(onEditDraft).toHaveBeenCalledWith(PLAN_V1_ID);
  });

  it("renders Source Revoked state when a cited material was revoked or server returns SOURCE_REVOKED", async () => {
    let mat1State: MaterialVersion["state"] = "REVOKED";
    const draft = makeDraft();

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, '"2"'),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () =>
        json(200, {
          items: [
            makeMaterial(MAT_1_ID, "Đề cương chương 1", { state: mat1State }),
            makeMaterial(MAT_2_ID, "Bài tập phân thức"),
          ],
          nextCursor: null,
        }),
    });

    const { onEditActivity } = await renderReview();

    expect(await screen.findByText("Một nguồn đã bị thu hồi.")).toBeOnTheScreen();
    expect(screen.getByText("Đạt 3/4")).toBeOnTheScreen();
    expect(screen.getByText("1 nguồn đã bị thu hồi")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Duyệt và công bố ›" })).toBeNull();

    await press("Sửa hoạt động 1 ›");
    expect(onEditActivity).toHaveBeenCalledWith(PLAN_V1_ID, 1);

    // Also test server-side SOURCE_REVOKED when material was READY initially and revoked mid-approve
    mat1State = "READY";
    server.restore();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, '"2"'),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () =>
        json(200, {
          items: [
            makeMaterial(MAT_1_ID, "Đề cương chương 1", { state: mat1State }),
            makeMaterial(MAT_2_ID, "Bài tập phân thức"),
          ],
          nextCursor: null,
        }),
      "POST /plan-versions/{planVersionId}/approve": () => {
        mat1State = "REVOKED";
        return problem(409, "SOURCE_REVOKED", "Nguồn đã bị thu hồi.");
      },
    });

    await renderReview();
    await screen.findByRole("button", { name: "Duyệt và công bố ›" });
    await press("Duyệt và công bố ›");
    expect(await screen.findByText("Một nguồn đã bị thu hồi.")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Duyệt và công bố ›" })).toBeNull();
  });

  it("handles APPROVED-not-published state (only calls publishPlanVersion) and recovers 5xx via X-Operation-Id", async () => {
    let draft = makeDraft({ state: "APPROVED", revision: 3, planRevision: 7 });
    let pubAttempts = 0;
    const pubKeys: (string | null)[] = [];
    let published = false;

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, draft, `"${draft.revision}"`),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () =>
        json(200, {
          items: [
            makeMaterial(MAT_1_ID, "Đề cương chương 1"),
            makeMaterial(MAT_2_ID, "Bài tập phân thức"),
          ],
          nextCursor: null,
        }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        published ? withEtag(200, makePublication(), '"8"') : problem(404, "PUBLICATION_NOT_FOUND", "Chưa công bố."),
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy."),
      "POST /classes/{classId}/sessions/{sessionId}/publication": (req) => {
        pubAttempts += 1;
        pubKeys.push(req.headers.get("Idempotency-Key"));
        expect(req.headers.get("If-Match")).toBe('"7"');
        if (pubAttempts === 1) {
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
        published = true;
        return withEtag(200, makePublication(), '"8"');
      },
    });

    await renderReview();

    expect(await screen.findByText("Đã duyệt, chưa công bố.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Công bố ›" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Duyệt và công bố ›" })).toBeNull();

    await press("Công bố ›");

    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);
    expect(sent(server, "POST", "/approve")).toHaveLength(0);

    await press("Thử lại");
    expect(await screen.findByText("Đã công bố cho buổi 3.")).toBeOnTheScreen();
    expect(sent(server, "POST", "/approve")).toHaveLength(0);
    expect(pubKeys).toHaveLength(2);
    expect(pubKeys[1]).toBe(pubKeys[0]);
  });

  it("branches a published plan into a new DRAFT via createPlanVersion and hides action bar on ENDED class", async () => {
    const approved = makeDraft({ state: "APPROVED", origin: "MANUAL", citations: [] });
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, approved, '"3"'),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        withEtag(200, makePublication({ origin: "MANUAL", citations: [] }), '"6"'),
      "POST /classes/{classId}/sessions/{sessionId}/plan-versions": async (req) => {
        const body = await req.json();
        expect(body.baseVersionId).toBe(PLAN_V1_ID);
        return withEtag(201, makeDraft({ id: PLAN_V2_ID, version: 2, state: "DRAFT" }), '"1"');
      },
    });

    const { onOpenDraft } = await renderReview();
    expect(await screen.findByText("Bởi bạn · Bản 1 · Gia sư tự biên soạn")).toBeOnTheScreen();

    await press("Sửa thành nháp mới ›");
    await waitFor(() => expect(onOpenDraft).toHaveBeenCalledWith(PLAN_V2_ID));

    // ENDED class hides edit/branch buttons
    server.restore();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, approved, '"3"'),
      "GET /classes/{classId}": () => json(200, { ...CLASS, state: "ENDED" }),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        withEtag(200, makePublication({ origin: "MANUAL", citations: [] }), '"6"'),
    });
    await renderReview();
    expect(await screen.findByText(/Lớp học đã kết thúc/)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Sửa thành nháp mới ›" })).toBeNull();
  });

  it("handles 412 stale reload, 403 lost access, and 200% font scale without truncation", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    let revision = 2;
    let state: PlanDraft["state"] = "DRAFT";
    const draft = makeDraft({ citations: [] });

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () =>
        withEtag(200, { ...draft, state, revision }, `"${revision}"`),
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        state === "APPROVED"
          ? withEtag(200, makePublication({ citations: [] }), '"6"')
          : problem(404, "PUBLICATION_NOT_FOUND", "Chưa công bố."),
      "POST /plan-versions/{planVersionId}/approve": (req) => {
        if (req.headers.get("If-Match") !== '"3"') {
          revision = 3;
          return problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi.");
        }
        state = "APPROVED";
        revision = 4;
        return withEtag(200, { ...draft, state, revision, planRevision: 6 }, '"4"');
      },
      "POST /classes/{classId}/sessions/{sessionId}/publication": () =>
        withEtag(200, makePublication({ citations: [] }), '"6"'),
    });

    await renderReview();
    const checkText = await screen.findByText("Tổng thời gian 90/90 phút");
    expect(checkText.props.numberOfLines).toBeUndefined();

    await press("Duyệt và công bố ›");
    expect(await screen.findByText("Bài soạn vừa thay đổi")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Duyệt và công bố ›" })).toBeDisabled();

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Duyệt và công bố ›" })).toBeEnabled());
    await press("Duyệt và công bố ›");
    expect(await screen.findByText("Đã công bố cho buổi 3.")).toBeOnTheScreen();

    // 403 lost access
    server.restore();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderReview();
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });
});
