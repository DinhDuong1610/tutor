import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import { mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { PlanDraft } from "../labels";
import { HomeworkEditorScreen } from "./HomeworkEditorScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000003";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";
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
  goal: "Nắm chắc công thức.",
  activities: [{ ordinal: 1, kind: "REVIEW", content: "Ôn lại.", minutes: 15 }],
  homework: "Làm bài 1, 2.",
  privateDraftAnswer: "Bài 1 đáp số 25.",
  citations: [],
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

describe("GS09 HomeworkEditorScreen", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  it("saves homework & privateDraftAnswer with explicit privacy notice and handles 412, 5xx retry, 403, and 200%", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    let revision = 2;
    let attempts = 0;
    const keys: (string | null)[] = [];

    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, makeDraft({ revision }), `"${revision}"`),
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy."),
      "PATCH /plan-versions/{planVersionId}": async (req) => {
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
        const body = await req.json();
        expect(body.homework).toBe("Làm bài 1–6.");
        expect(body.privateDraftAnswer).toBe("Gợi ý tách nhân tử chung.");
        return withEtag(200, makeDraft({ ...body, revision: 4 }), '"4"');
      },
    });

    const onSaved = jest.fn();
    await renderScreen(
      <HomeworkEditorScreen planVersionId={PLAN_V1_ID} onBack={jest.fn()} onSaved={onSaved} />,
      { session: fakeSession("TUTOR") },
    );

    const privacy = await screen.findByText(/Đáp án và hướng dẫn chấm chỉ hiển thị cho mình bạn/);
    expect(privacy).toBeOnTheScreen();
    expect(privacy.props.numberOfLines).toBeUndefined();

    await fireEvent.changeText(screen.getByLabelText("Bài tập về nhà cho học sinh"), "Làm bài 1–6.");
    await fireEvent.changeText(
      screen.getByLabelText("Đáp án / hướng dẫn chấm riêng tư"),
      "Gợi ý tách nhân tử chung.",
    );
    await press("Lưu bài tập & đáp án");

    expect(await screen.findByText("Giáo án vừa thay đổi")).toBeOnTheScreen();
    expect(screen.getByLabelText("Bài tập về nhà cho học sinh")).toHaveProp("value", "Làm bài 1–6.");
    expect(screen.getByLabelText("Đáp án / hướng dẫn chấm riêng tư")).toHaveProp(
      "value",
      "Gợi ý tách nhân tử chung.",
    );

    await press("Tải lại");
    await waitFor(() => expect(screen.getByRole("button", { name: "Lưu bài tập & đáp án" })).toBeEnabled());
    await press("Lưu bài tập & đáp án");

    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);

    await press("Thử lại");
    await waitFor(() => expect(onSaved).toHaveBeenCalledWith(PLAN_V1_ID));
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);

    // 403 lost access
    server.restore();
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderScreen(
      <HomeworkEditorScreen planVersionId={PLAN_V1_ID} onBack={jest.fn()} onSaved={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });
});
