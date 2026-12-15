import { act, fireEvent, screen } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import type { SourceSegment } from "@/features/materials/labels";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { PlanDraft } from "../labels";
import { SourceSegmentDetailScreen } from "./SourceSegmentDetailScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000003";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";
const MAT_ID = "aaaaaaa0-0000-4000-8000-000000000001";
const SEG_ID = "11111111-1111-4111-8111-111111111111";

const DRAFT: PlanDraft = {
  id: PLAN_V1_ID,
  planId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  classId: CLASS_ID,
  sessionId: SESSION_ID,
  contextId: null,
  revision: 1,
  planRevision: 1,
  version: 1,
  state: "DRAFT",
  origin: "AI",
  title: "Hằng đẳng thức",
  goal: "Nắm vững công thức.",
  activities: [{ ordinal: 1, kind: "REVIEW", content: "Ôn lại.", minutes: 20 }],
  homework: "",
  privateDraftAnswer: "",
  citations: [
    {
      materialVersionId: MAT_ID,
      segmentId: SEG_ID,
      materialTitle: "Đề cương đại số 8",
      locator: "Trang 3 · Mục 2",
      excerpt: "(a - b)^2 = a^2 - 2ab + b^2",
      activityOrdinal: 1,
    },
  ],
  warnings: [],
};

const SEGMENT: SourceSegment = {
  id: SEG_ID,
  materialVersionId: MAT_ID,
  locator: "Trang 3 · Mục 2",
  text: "Định lý: (a - b)^2 = a^2 - 2ab + b^2 với mọi số thực a, b.",
  usable: true,
};

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

describe("GS09 SourceSegmentDetailScreen", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  it("displays full source segment text alongside citation materialTitle and scales at 200%", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, DRAFT),
      "GET /source-segments/{segmentId}": () => json(200, SEGMENT),
    });

    const onBack = jest.fn();
    await renderScreen(
      <SourceSegmentDetailScreen planVersionId={PLAN_V1_ID} segmentId={SEG_ID} onBack={onBack} />,
      { session: fakeSession("TUTOR") },
    );

    const body = await screen.findByText(SEGMENT.text);
    expect(body).toBeOnTheScreen();
    expect(body.props.numberOfLines).toBeUndefined();
    expect(screen.getAllByText("Đề cương đại số 8")).toHaveLength(2);
    expect(screen.getByText("Đoạn đang dùng")).toBeOnTheScreen();
    expect(screen.getByText(/Hoạt động 1 · Ôn tập · 20 phút · dẫn đoạn này/)).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Quay lại bài soạn" })));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it("shows fallback warning with saved citation excerpt when source segment is 403/404 after revocation", async () => {
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => withEtag(200, DRAFT),
      "GET /source-segments/{segmentId}": () => problem(404, "SOURCE_REVOKED", "Đã thu hồi."),
    });

    await renderScreen(
      <SourceSegmentDetailScreen planVersionId={PLAN_V1_ID} segmentId={SEG_ID} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Không còn đọc được đoạn nguồn")).toBeOnTheScreen();
    expect(screen.getByText("(a - b)^2 = a^2 - 2ab + b^2")).toBeOnTheScreen();
  });

  it("handles draft 404/403 lost access", async () => {
    server = mockApi({
      "GET /plan-versions/{planVersionId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
      "GET /source-segments/{segmentId}": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });

    await renderScreen(
      <SourceSegmentDetailScreen planVersionId={PLAN_V1_ID} segmentId={SEG_ID} onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  });
});
