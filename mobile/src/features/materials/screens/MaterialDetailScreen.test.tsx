import { act, fireEvent, screen, waitFor, within } from "@testing-library/react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Grant, MaterialVersion, SourceSegment } from "../labels";
import type { PreviewMaterialFile } from "../openOriginal";
import { MaterialDetailScreen } from "./MaterialDetailScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const VERSION_ID = "8a5c1d94-6e7f-4a01-9c23-4d5e6f708192";
const MATERIAL_ID = "9a5c1d94-6e7f-4a01-9c23-4d5e6f708199";
const SEG1_ID = "11111111-1111-4111-8111-111111111111";
const SEG2_ID = "22222222-2222-4222-8222-222222222222";

const makeVersion = (overrides: Partial<MaterialVersion> = {}): MaterialVersion => ({
  id: VERSION_ID,
  classId: CLASS_ID,
  materialId: MATERIAL_ID,
  version: 1,
  revision: 1,
  accessEpoch: 1,
  title: "Bài tập phân thức",
  state: "REVIEW",
  capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
  failureCode: null,
  mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pageCount: null,
  segmentCount: 2,
  lowTextPages: [],
  ...overrides,
});

const SEG1: SourceSegment = {
  id: SEG1_ID,
  materialVersionId: VERSION_ID,
  locator: "Mục 1 · Đoạn 1",
  text: "Bài 1. Rút gọn phân thức (x^2 - 4)/(x^2 + 4x + 4) với x != -2.",
  usable: true,
};

const SEG2: SourceSegment = {
  id: SEG2_ID,
  materialVersionId: VERSION_ID,
  locator: "Mục 1 · Đoạn 2",
  text: "Bài 2. Tìm điều kiện xác định rồi rút gọn A = (2x + 6)/(x^2 - 9).",
  usable: false,
};

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const sent = (server: ReturnType<typeof mockApi>, method: string, end: string) =>
  server.requests.filter((r) => r.method === method && new URL(r.url).pathname.endsWith(end));

describe("GS07 Nguồn và quyền học liệu", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  async function renderDetail(
    previewFile = jest.fn<Promise<void>, [Parameters<PreviewMaterialFile>[0]]>(async () => undefined),
  ) {
    const handlers = { onBack: jest.fn(), onOpenGrant: jest.fn(), onOpenPlan: jest.fn(), previewFile };
    await renderScreen(
      <MaterialDetailScreen classId={CLASS_ID} materialVersionId={VERSION_ID} {...handlers} />,
      { session: fakeSession("TUTOR") },
    );
    return handlers;
  }

  it("renders REVIEW state for DOCX, opens segment detail via getSourceSegment, toggles usability with fresh ETag, and opens original file", async () => {
    let revision = 1;
    let segments = [SEG1, SEG2];
    let state: MaterialVersion["state"] = "REVIEW";
    const rawPdf = new Uint8Array([0x25, 0x50, 0x44, 0x46]);

    server = mockApi({
      "GET /material-versions/{materialVersionId}": () =>
        withEtag(200, makeVersion({ state, revision }), `"${revision}"`),
      "GET /material-versions/{materialVersionId}/segments": () =>
        json(200, { items: segments, nextCursor: null }),
      "GET /source-segments/{segmentId}": () => json(200, SEG1),
      "PUT /source-segments/{segmentId}/usability": async (req) => {
        const body = (await req.json()) as { usable: boolean };
        expect(req.headers.get("If-Match")).toBe(`"${revision}"`);
        revision += 1;
        const updated = { ...SEG1, usable: body.usable };
        segments = [updated, SEG2];
        return withEtag(200, updated, `"${revision}"`);
      },
      "POST /material-versions/{materialVersionId}/ready": async (req) => {
        expect(req.headers.get("If-Match")).toBe(`"${revision}"`);
        expect(await req.json()).toEqual({ reviewedTextAndMath: true, rightsConfirmed: true });
        revision += 1;
        state = "READY";
        return withEtag(200, makeVersion({ state, revision }), `"${revision}"`);
      },
      "GET /material-versions/{materialVersionId}/grants": () => json(200, { items: [], nextCursor: null }),
      "GET /material-versions/{materialVersionId}/original": () =>
        new Response(rawPdf, { status: 200, headers: { "Content-Type": "application/octet-stream" } }),
    });

    const { previewFile } = await renderDetail();

    expect(await screen.findByText("Cần xem lại")).toBeOnTheScreen();
    expect(await screen.findByText("Mục 1 · Đoạn 1")).toBeOnTheScreen();
    expect(screen.getByText("DOCX · Bản 1 · 2 đoạn")).toBeOnTheScreen();
    expect(screen.getByText(/Đọc từng đoạn, so với tệp gốc/)).toBeOnTheScreen();
    expect(screen.queryByText(/trang gần như không có chữ/)).toBeNull();

    // Open segment detail via getSourceSegment
    await press("Xem chi tiết Mục 1 · Đoạn 1");
    expect(await screen.findByRole("header", { name: "Chi tiết đoạn nguồn" })).toBeOnTheScreen();
    expect(sent(server, "GET", `/source-segments/${SEG1_ID}`)).toHaveLength(1);
    await press("Đóng");

    // Open original file via proxy
    await press(/Mở tệp gốc/);
    await waitFor(() => expect(previewFile).toHaveBeenCalledTimes(1));
    expect(previewFile.mock.calls[0][0].materialVersionId).toBe(VERSION_ID);
    const [origReq] = sent(server, "GET", "/original");
    expect(new URL(origReq.url).searchParams.get("disposition")).toBe("inline");
    expect(origReq.headers.get("Authorization")).toBe("Bearer test-access-token-not-a-secret");

    // Toggle segment 1 usability -> increments ETag to "2", then markMaterialReady immediately uses If-Match "2"
    await press("Không dùng Mục 1 · Đoạn 1");
    expect(await screen.findByRole("button", { name: "Dùng lại Mục 1 · Đoạn 1" })).toBeOnTheScreen();

    await press("Xác nhận dùng nguồn ›");
    expect(await screen.findByText("Sẵn sàng")).toBeOnTheScreen();
    expect(await screen.findByText("Chưa bật dùng cho AI")).toBeOnTheScreen();
    expect(screen.queryByText(/gia sư của lớp/i)).toBeNull();
  });

  it("shows lowTextPages warning on PDF REVIEW above 'ĐOẠN NGUỒN' and moves 'Mở tệp gốc' up without blocking confirmation", async () => {
    const pdfVersion = makeVersion({
      title: "Đề kiểm tra chương 1",
      mediaType: "application/pdf",
      pageCount: 12,
      segmentCount: 9,
      lowTextPages: [3, 7, 9],
    });
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, pdfVersion, '"1"'),
      "GET /material-versions/{materialVersionId}/segments": () => json(200, { items: [SEG1], nextCursor: null }),
    });

    await renderDetail();

    expect(await screen.findByText("3 trang gần như không có chữ")).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Trang 3, 7 và 9 có thể là ảnh scan nên không có trong đoạn nguồn dưới đây. Mở tệp gốc xem các trang này trước khi xác nhận; nội dung trên đó sẽ không dùng để soạn bài.",
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Xem bản PDF đúng phiên bản này, nhất là trang 3, 7 và 9")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Xác nhận dùng nguồn ›" })).toBeEnabled();
    assertMobileA11y();
  });

  it("shows NO_USABLE_SEGMENT error when markMaterialReady rejects because all segments were excluded", async () => {
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, makeVersion(), '"1"'),
      "GET /material-versions/{materialVersionId}/segments": () => json(200, { items: [SEG2], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/ready": () =>
        problem(422, "NO_USABLE_SEGMENT", "Không còn đoạn nào dùng được."),
    });
    await renderDetail();
    await screen.findByRole("button", { name: "Xác nhận dùng nguồn ›" });

    await press("Xác nhận dùng nguồn ›");

    expect(
      await screen.findByText("Không còn đoạn nguồn nào dùng được. Bật lại ít nhất một đoạn hoặc quay lại tải bản khác."),
    ).toBeOnTheScreen();
  });

  it("renders READY state with grouped grants, confirms revocation with ConfirmSheet, and transitions to REVOKED", async () => {
    let state: MaterialVersion["state"] = "READY";
    const grants: Grant[] = [
      {
        id: "g1",
        materialVersionId: VERSION_ID,
        audience: "OWNER",
        capability: "VIEW_ORIGINAL",
        accessEpoch: 1,
        accountId: null,
        expiresAt: null,
      },
      {
        id: "g2",
        materialVersionId: VERSION_ID,
        audience: "CLASS_MEMBERS",
        capability: "VIEW_ORIGINAL",
        accessEpoch: 1,
        accountId: null,
        expiresAt: null,
      },
    ];

    const AFFECTED_PLAN_ID = "77777777-7777-4777-8777-777777777777";
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () =>
        withEtag(200, makeVersion({ state, mediaType: "application/pdf", pageCount: 12 }), '"3"'),
      "GET /material-versions/{materialVersionId}/grants": () =>
        json(200, { items: state === "READY" ? grants : [], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/revoke": async (req) => {
        expect(req.headers.get("If-Match")).toBe('"3"');
        expect(await req.json()).toEqual({ reasonCode: "NOT_AVAILABLE" });
        state = "REVOKED";
        return withEtag(
          200,
          {
            materialVersionId: VERSION_ID,
            newAccessEpoch: 2,
            derivativesBlocked: true,
            affectedPlanVersionIds: [AFFECTED_PLAN_ID],
          },
          '"4"',
        );
      },
    });

    const { onOpenGrant, onOpenPlan } = await renderDetail();

    expect(await screen.findByText("Sẵn sàng")).toBeOnTheScreen();
    expect(await screen.findByText("2 người")).toBeOnTheScreen();
    expect(screen.getByText("Bạn (gia sư)")).toBeOnTheScreen();
    expect(screen.getByText("Phụ huynh của lớp")).toBeOnTheScreen();
    expect(screen.getByText("Xem tệp gốc · Không tải về")).toBeOnTheScreen();
    expect(screen.getByText("Thu hồi là thu hồi cả phiên bản.")).toBeOnTheScreen();

    await press("Cấp quyền ›");
    expect(onOpenGrant).toHaveBeenCalledTimes(1);

    await press("Thu hồi phiên bản");
    const sheet = screen.getByRole("header", { name: "Thu hồi phiên bản này?" }).parent!;
    expect(within(sheet).getByRole("radio", { name: "Lý do khác" })).toBeChecked();
    await act(async () => fireEvent.press(within(sheet).getByRole("radio", { name: "Không còn phù hợp" })));
    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Thu hồi phiên bản" })));

    expect(await screen.findByText("Đã thu hồi phiên bản này.")).toBeOnTheScreen();
    expect(screen.getByText("Bài soạn bị ảnh hưởng")).toBeOnTheScreen();
    expect(screen.getByText("1 bài")).toBeOnTheScreen();
    await press("Mở bài soạn bị ảnh hưởng 1");
    expect(onOpenPlan).toHaveBeenCalledWith(AFFECTED_PLAN_ID);
    expect(screen.getByText("Tệp đã tải trước đó")).toBeOnTheScreen();
    expect(screen.getByText("Bản phụ huynh đã tải về máy trước khi thu hồi không xóa được")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Cấp quyền ›" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thu hồi phiên bản" })).toBeNull();
  });

  it("handles FAILED material opened from GS06 with reason and back button", async () => {
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () =>
        withEtag(200, makeVersion({ state: "FAILED", failureCode: "ENCRYPTED", segmentCount: null }), '"1"'),
    });
    const { onBack } = await renderDetail();

    expect(await screen.findByText("Không đọc được tệp này.")).toBeOnTheScreen();
    expect(screen.getByText("Tệp có mật khẩu, không mở được")).toBeOnTheScreen();
    await press("Quay lại kho học liệu");
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("INV-23 shows stale warning on 412 and unlocks actions after 'Tải lại'", async () => {
    let revision = 1;
    let state: MaterialVersion["state"] = "REVIEW";
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, makeVersion({ state, revision }), `"${revision}"`),
      "GET /material-versions/{materialVersionId}/segments": () => json(200, { items: [SEG1], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/ready": (req) => {
        if (req.headers.get("If-Match") !== '"2"') {
          revision = 2;
          return problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi.");
        }
        revision = 3;
        state = "READY";
        return withEtag(200, makeVersion({ state, revision }), '"3"');
      },
      "GET /material-versions/{materialVersionId}/grants": () => json(200, { items: [], nextCursor: null }),
    });
    await renderDetail();
    await screen.findByRole("button", { name: "Xác nhận dùng nguồn ›" });

    await press("Xác nhận dùng nguồn ›");
    expect(await screen.findByText("Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Xác nhận dùng nguồn ›" })).toBeDisabled();

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Xác nhận dùng nguồn ›" })).toBeEnabled());
    await press("Xác nhận dùng nguồn ›");
    expect(await screen.findByText("Sẵn sàng")).toBeOnTheScreen();
  });

  it("shows enabled AI grant summary when OWNER has USE_AI, and shows 'và các bài khác' at 200 affected plans", async () => {
    let state: MaterialVersion["state"] = "READY";
    const ownerAiGrant: Grant = {
      id: "g-ai-owner",
      materialVersionId: VERSION_ID,
      audience: "OWNER",
      capability: "USE_AI",
      accessEpoch: 1,
      accountId: null,
      expiresAt: null,
    };
    const twoHundredIds = Array.from({ length: 200 }, (_, i) => `77777777-7777-4777-8777-${String(i).padStart(12, "0")}`);

    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, makeVersion({ state }), '"3"'),
      "GET /material-versions/{materialVersionId}/grants": () =>
        json(200, { items: state === "READY" ? [ownerAiGrant] : [], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/revoke": () => {
        state = "REVOKED";
        return withEtag(
          200,
          {
            materialVersionId: VERSION_ID,
            newAccessEpoch: 2,
            derivativesBlocked: true,
            affectedPlanVersionIds: twoHundredIds,
          },
          '"4"',
        );
      },
    });

    await renderDetail();

    expect(await screen.findByText("Đã bật dùng cho AI")).toBeOnTheScreen();
    expect(screen.getByText("Bạn (người tải) có thể dùng nguồn này để tạo nháp bằng AI.")).toBeOnTheScreen();
    expect(screen.getByText("Người tải · xem, tải về, dùng để soạn bài · Dùng cho AI")).toBeOnTheScreen();

    await press("Thu hồi phiên bản");
    const sheet = screen.getByRole("header", { name: "Thu hồi phiên bản này?" }).parent!;
    await act(async () => fireEvent.press(within(sheet).getByRole("button", { name: "Thu hồi phiên bản" })));

    expect(await screen.findByText("200+ bài")).toBeOnTheScreen();
    expect(screen.getByText("Đang hiển thị 200 bài đầu tiên và các bài khác bị ảnh hưởng.")).toBeOnTheScreen();
  });
});
