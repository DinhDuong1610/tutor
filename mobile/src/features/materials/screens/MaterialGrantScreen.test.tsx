import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Grant, MaterialVersion } from "../labels";
import { MaterialGrantScreen } from "./MaterialGrantScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const VERSION_ID = "8a5c1d94-6e7f-4a01-9c23-4d5e6f708192";

const makeVersion = (overrides: Partial<MaterialVersion> = {}): MaterialVersion => ({
  id: VERSION_ID,
  classId: CLASS_ID,
  materialId: "9a5c1d94-6e7f-4a01-9c23-4d5e6f708199",
  version: 1,
  revision: 3,
  accessEpoch: 1,
  title: "Đề cương chương 1",
  state: "READY",
  capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
  failureCode: null,
  mediaType: "application/pdf",
  pageCount: 12,
  segmentCount: 9,
  lowTextPages: [],
  ...overrides,
});

function withEtag(status: number, body: unknown, etag = '"3"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const sent = (server: ReturnType<typeof mockApi>, method: string, end: string) =>
  server.requests.filter((r) => r.method === method && new URL(r.url).pathname.endsWith(end));

describe("GS07 Cấp quyền học liệu", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  async function renderGrant() {
    const handlers = { onBack: jest.fn(), onDone: jest.fn() };
    await renderScreen(
      <MaterialGrantScreen classId={CLASS_ID} materialVersionId={VERSION_ID} {...handlers} />,
      { session: fakeSession("TUTOR") },
    );
    return handlers;
  }

  it("allows READ_DERIVATIVE for CLASS_MEMBERS and USE_AI for OWNER or CLASS_TUTOR, disabling already-granted capabilities", async () => {
    let revision = 3;
    const grants: Grant[] = [];

    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, makeVersion({ revision }), `"${revision}"`),
      "GET /material-versions/{materialVersionId}/grants": () => json(200, { items: grants, nextCursor: null }),
      "POST /material-versions/{materialVersionId}/grants": async (req) => {
        expect(req.headers.get("If-Match")).toBe(`"${revision}"`);
        const body = (await req.json()) as { audience: string; capability: string; basis: string };
        revision += 1;
        const created: Grant = {
          id: `g-${revision}`,
          materialVersionId: VERSION_ID,
          audience: body.audience as Grant["audience"],
          capability: body.capability as Grant["capability"],
          accessEpoch: 2,
          accountId: null,
          expiresAt: null,
        };
        grants.push(created);
        return withEtag(201, created, `"${revision}"`);
      },
    });

    const { onDone } = await renderGrant();

    expect(await screen.findByRole("checkbox", { name: /Đọc bài soạn công bố/ })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: /Dùng cho AI \(người tải nguồn\)/ })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: /Dùng cho AI \(gia sư của lớp\)/ })).toBeEnabled();
    expect(screen.queryByRole("checkbox", { name: /Xem tệp gốc/ })).toBeNull();
    expect(screen.queryByRole("checkbox", { name: /Tải tệp gốc/ })).toBeNull();
    expect(screen.getByRole("button", { name: "Cấp quyền ›" })).toBeDisabled();

    await act(async () => fireEvent.press(screen.getByRole("checkbox", { name: /Đọc bài soạn công bố/ })));
    await act(async () => fireEvent.press(screen.getByRole("checkbox", { name: /Dùng cho AI \(người tải nguồn\)/ })));
    await fireEvent.changeText(screen.getByLabelText("Căn cứ cấp quyền"), "Phụ huynh đồng ý sử dụng trong lớp.");

    await press("Cấp quyền ›");

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const posts = sent(server, "POST", "/grants");
    expect(posts).toHaveLength(2);
    expect(await posts[0].json()).toEqual({
      audience: "CLASS_MEMBERS",
      capability: "READ_DERIVATIVE",
      basis: "Phụ huynh đồng ý sử dụng trong lớp.",
    });
    expect(posts[0].headers.get("If-Match")).toBe('"3"');
    expect(await posts[1].json()).toEqual({
      audience: "OWNER",
      capability: "USE_AI",
      basis: "Phụ huynh đồng ý sử dụng trong lớp.",
    });
    expect(posts[1].headers.get("If-Match")).toBe('"4"');
    expect(await screen.findByRole("checkbox", { name: /Đọc bài soạn công bố \(đã cấp\)/ })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /Dùng cho AI \(người tải nguồn\) \(đã cấp\)/ })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /Dùng cho AI \(gia sư của lớp\)/ })).toBeEnabled();
  });

  it("enables USE_AI for CLASS_TUTOR when parent uploaded the source", async () => {
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, makeVersion(), '"3"'),
      "GET /material-versions/{materialVersionId}/grants": () => json(200, { items: [], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/grants": async (req) => {
        const body = (await req.json()) as { audience: Grant["audience"]; capability: Grant["capability"]; basis: string };
        return withEtag(
          201,
          {
            id: "g-tutor-ai",
            materialVersionId: VERSION_ID,
            audience: body.audience,
            capability: body.capability,
            accessEpoch: 2,
            accountId: null,
            expiresAt: null,
          },
          '"4"',
        );
      },
    });

    const { onDone } = await renderGrant();
    await act(async () => fireEvent.press(await screen.findByRole("checkbox", { name: /Dùng cho AI \(gia sư của lớp\)/ })));
    await fireEvent.changeText(screen.getByLabelText("Căn cứ cấp quyền"), "Phụ huynh cho phép gia sư dùng AI.");
    await press("Cấp quyền ›");

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const [post] = sent(server, "POST", "/grants");
    expect(await post.json()).toEqual({
      audience: "CLASS_TUTOR",
      capability: "USE_AI",
      basis: "Phụ huynh cho phép gia sư dùng AI.",
    });
  });

  it("looks up X-Operation-Id on unknown outcome and retries grantMaterial with same Idempotency-Key and If-Match", async () => {
    const OP_ID = "7b6a5c4d-3e2f-4a1b-9c8d-0e1f2a3b4c5d";
    let attempts = 0;
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, makeVersion(), '"3"'),
      "GET /material-versions/{materialVersionId}/grants": () => json(200, { items: [], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/grants": () => {
        attempts += 1;
        if (attempts === 1) {
          return new Response(
            JSON.stringify({
              type: "urn:tutorbridge:problem:SERVICE_BUSY",
              title: "Hệ thống đang bận.",
              status: 503,
              code: "SERVICE_BUSY",
              detail: "Hệ thống đang bận.",
              traceId: "0123456789abcdef0123456789abcdef",
            }),
            { status: 503, headers: { "Content-Type": "application/problem+json", "X-Operation-Id": OP_ID } },
          );
        }
        return withEtag(
          201,
          {
            id: "g-4",
            materialVersionId: VERSION_ID,
            audience: "CLASS_MEMBERS",
            capability: "READ_DERIVATIVE",
            accessEpoch: 2,
            accountId: null,
            expiresAt: null,
          },
          '"4"',
        );
      },
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy."),
    });

    const { onDone } = await renderGrant();
    await screen.findByText("Quyền cho phụ huynh của lớp");

    await act(async () => fireEvent.press(screen.getByRole("checkbox", { name: /Đọc bài soạn công bố/ })));
    await fireEvent.changeText(screen.getByLabelText("Căn cứ cấp quyền"), "Tự soạn");
    await press("Cấp quyền ›");

    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);
    await press("Thử lại");

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const posts = sent(server, "POST", "/grants");
    expect(posts).toHaveLength(2);
    expect(posts[1].headers.get("Idempotency-Key")).toBe(posts[0].headers.get("Idempotency-Key"));
    expect(posts[1].headers.get("If-Match")).toBe('"3"');
  });

  it("blocks granting when material is not READY", async () => {
    server = mockApi({
      "GET /material-versions/{materialVersionId}": () => withEtag(200, makeVersion({ state: "REVOKED" }), '"4"'),
    });
    const { onBack } = await renderGrant();

    expect(await screen.findByText("Chỉ cấp quyền được cho học liệu ở trạng thái Sẵn sàng.")).toBeOnTheScreen();
    const backButtons = screen.getAllByRole("button", { name: "Quay lại" });
    await act(async () => fireEvent.press(backButtons[1]));
    expect(onBack).toHaveBeenCalledTimes(1);
  });
});
