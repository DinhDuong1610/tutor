import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import type { MaterialVersion } from "@/features/materials/labels";
import { SelectedStudentProvider } from "@/features/students/selection";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { Publication } from "../labels";
import { PublishedLessonScreen } from "./PublishedLessonScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const SESSION_ID = "00000000-0000-4000-8000-000000000003";
const PLAN_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PLAN_V1_ID = "77777777-7777-4777-8777-777777777777";
const MAT_1_ID = "aaaaaaa0-0000-4000-8000-000000000001";
const MAT_2_ID = "aaaaaaa0-0000-4000-8000-000000000002";

const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const NGOC = { id: "1c8d5a4f-3b62-4b9f-8b54-7e2a1d3c0f21", displayName: "Bảo Ngọc", grade: 6, revision: 1, shortGoal: "" };

const CLASS = {
  id: CLASS_ID,
  studentId: MINH.id,
  studentDisplayName: MINH.displayName,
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

const makeMaterial = (id: string, title: string): MaterialVersion => ({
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
});

const makePublication = (overrides: Partial<Publication> = {}): Publication => ({
  planId: PLAN_ID,
  planVersionId: PLAN_V1_ID,
  classId: CLASS_ID,
  sessionId: SESSION_ID,
  publicationRevision: 2,
  origin: "AI",
  title: "Rút gọn phân thức",
  goal: "Học sinh rút gọn được phân thức có dùng hằng đẳng thức.",
  activities: [
    { ordinal: 1, kind: "REVIEW", content: "Ôn lại 3 hằng đẳng thức đáng nhớ.", minutes: 30 },
    { ordinal: 2, kind: "PRACTICE", content: "Giải 4 bài phân tích tử và mẫu.", minutes: 60 },
  ],
  homework: "Làm bài 1, 2 SGK.",
  citations: [
    {
      materialVersionId: MAT_1_ID,
      locator: "Trang 1 · Đoạn 1",
    },
    {
      materialVersionId: MAT_2_ID,
      locator: "Trang 2 · Đoạn 3",
    },
  ],
  publishedAt: "2026-12-20T09:00:00Z",
  ...overrides,
});

const paths = (server: ReturnType<typeof mockApi>) =>
  server.requests.map((r) => new URL(r.url).pathname.replace(/^\/api\/v1/, ""));

describe("CL06 PublishedLessonScreen", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => {
    jest.restoreAllMocks();
    server?.restore();
  });

  it("renders published lesson for parent with child switcher, cited material names, and no private tutor answer", async () => {
    const onOtherChild = jest.fn();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH, NGOC], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        json(200, {
          ...makePublication(),
          privateDraftAnswer: "Ghi chú đáp án riêng không bao giờ được hiện.",
        }),
      "GET /classes/{classId}/materials": () =>
        json(200, {
          items: [
            makeMaterial(MAT_1_ID, "Đề cương chương 1"),
            makeMaterial(MAT_2_ID, "Bài tập phân thức"),
          ],
          nextCursor: null,
        }),
    });

    await renderScreen(
      <SelectedStudentProvider>
        <PublishedLessonScreen
          classId={CLASS_ID}
          sessionId={SESSION_ID}
          role="PARENT"
          onBack={jest.fn()}
          onOtherChild={onOtherChild}
        />
      </SelectedStudentProvider>,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("“Học sinh rút gọn được phân thức có dùng hằng đẳng thức.”")).toBeOnTheScreen();
    expect(screen.getByText("Rút gọn phân thức")).toBeOnTheScreen();
    expect(screen.getByText("Buổi 3 · Thứ 2, 21/12 · 90 phút")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })).toBeOnTheScreen();
    assertMobileA11y();
    expect(screen.getByText("Mục tiêu buổi · Có hỗ trợ AI")).toBeOnTheScreen();
    expect(screen.getByText("90 phút")).toBeOnTheScreen();
    expect(screen.getByText("Ôn lại")).toBeOnTheScreen();
    expect(screen.getByText("Ôn lại 3 hằng đẳng thức đáng nhớ.")).toBeOnTheScreen();
    expect(screen.getByText("30′")).toBeOnTheScreen();
    expect(screen.getByText("Luyện tập")).toBeOnTheScreen();
    expect(screen.getByText("60′")).toBeOnTheScreen();
    expect(screen.getAllByText("Nguồn: Đề cương chương 1, Bài tập phân thức").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText("1 bài")).toBeOnTheScreen();
    expect(screen.getByText("Làm bài 1, 2 SGK.")).toBeOnTheScreen();
    expect(screen.getByText("2 trích dẫn")).toBeOnTheScreen();
    expect(screen.getByText("Trang 1 · Đoạn 1")).toBeOnTheScreen();
    expect(screen.queryByText(/Đáp án riêng/)).toBeNull();
    expect(screen.queryByText(/Ghi chú đáp án riêng/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Mở bản gốc/ })).toBeNull();

    // Parent can switch child via ClassChild bar
    await act(async () =>
      fireEvent.press(screen.getByRole("button", { name: "Đổi con. Đang xem Minh An, lớp 8" })),
    );
    await act(async () => fireEvent.press(screen.getByRole("radio", { name: "Bảo Ngọc. Lớp 6." })));
    expect(onOtherChild).toHaveBeenCalledTimes(1);
  });

  it("renders manual lesson without homework or citations for tutor and never reads GET /students (OP-25)", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        json(200, makePublication({ origin: "MANUAL", homework: "", citations: [] })),
    });

    await renderScreen(
      <PublishedLessonScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Mục tiêu buổi · Gia sư tự biên soạn")).toBeOnTheScreen();
    expect(screen.getByText("Rút gọn phân thức")).toBeOnTheScreen();
    expect(screen.getAllByText("Gia sư tự biên soạn").length).toBe(2);
    expect(screen.getByText("Chưa có")).toBeOnTheScreen();
    expect(screen.getByText("Buổi học này chưa giao bài tập về nhà.")).toBeOnTheScreen();
    expect(screen.queryByText("Nguồn học liệu")).toBeNull();
    expect(screen.queryByText(/Đổi con/)).toBeNull();
    expect(screen.queryByText(/Minh An/)).toBeNull();
    expect(paths(server)).not.toContain("/students");
    expect(paths(server)).not.toContain(`/classes/${CLASS_ID}/materials`);
  });

  it("shows calm unpublished notice when publication returns 404", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        problem(404, "PUBLICATION_NOT_FOUND", "Chưa công bố."),
    });

    await renderScreen(
      <PublishedLessonScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Buổi 3")).toBeOnTheScreen();
    expect(screen.getByText("Thứ 2, 21/12 · 90 phút")).toBeOnTheScreen();
    expect(screen.getByText("Gia sư chưa công bố bài cho buổi này.")).toBeOnTheScreen();
    expect(screen.getByText("Bài soạn sẽ hiện ở đây sau khi gia sư duyệt và công bố.")).toBeOnTheScreen();
  });

  it("hides lesson content immediately and displays warning when publication returns 409 SOURCE_REVOKED", async () => {
    let revoked = false;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () =>
        json(200, { items: [makeMaterial(MAT_1_ID, "Đề cương chương 1")], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        revoked
          ? problem(409, "SOURCE_REVOKED", "Học liệu nguồn đã bị thu hồi.")
          : json(200, makePublication({ citations: [makePublication().citations[0]] })),
    });

    const view = await renderScreen(
      <PublishedLessonScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Ôn lại 3 hằng đẳng thức đáng nhớ.")).toBeOnTheScreen();
    expect(screen.getByText("Rút gọn phân thức")).toBeOnTheScreen();

    // Source becomes revoked -> invalidate query and verify no stale lesson content remains visible
    revoked = true;
    await act(async () => {
      await view.queryClient.invalidateQueries();
    });

    await waitFor(() => expect(screen.getByText("Bài soạn tạm ẩn")).toBeOnTheScreen());
    expect(
      screen.getByText("Một nguồn của bài không còn dùng được. Gia sư đang cập nhật; bài sẽ hiện lại sau khi được công bố lại."),
    ).toBeOnTheScreen();
    expect(screen.queryByText("Rút gọn phân thức")).toBeNull();
    expect(screen.queryByText("Ôn lại 3 hằng đẳng thức đáng nhớ.")).toBeNull();
    expect(screen.queryByText("Làm bài 1, 2 SGK.")).toBeNull();
  });

  it("shows 90-day archive notice on ENDED class and degrades gracefully if materials list fails", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, { ...CLASS, state: "ENDED" }),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () => problem(503, "UNAVAILABLE", "Tạm gián đoạn."),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () => json(200, makePublication()),
    });

    await renderScreen(
      <PublishedLessonScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    expect(
      await screen.findByText(
        "Lớp học đã kết thúc. Bài soạn đã công bố vẫn xem lại được trong thời hạn lưu trữ 90 ngày.",
        {},
        { timeout: 10_000 },
      ),
    ).toBeOnTheScreen();
    expect(screen.getAllByText("Học liệu của lớp").length).toBeGreaterThanOrEqual(2);
  }, 15_000);

  it("shows missing session notice, 403 access error, 503 retry, and 200% fontScale without truncation", async () => {
    jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    let fail = true;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        fail ? problem(503, "SERVICE_UNAVAILABLE", "Máy chủ bận.") : json(200, makePublication({ citations: [], homework: "" })),
    });

    await renderScreen(
      <PublishedLessonScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );

    await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 });
    fail = false;
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Thử lại" })));
    const titleNode = await screen.findByText("Rút gọn phân thức");
    expect(titleNode.props.numberOfLines).toBeUndefined();

    // Missing session fallback
    const onBack = jest.fn();
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () => problem(404, "NOT_FOUND", "Không có."),
    });
    await renderScreen(
      <PublishedLessonScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" onBack={onBack} />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Không tìm thấy buổi học này trong lớp.")).toBeOnTheScreen();
    const backButtons = screen.getAllByRole("button", { name: "Quay lại" });
    await act(async () => fireEvent.press(backButtons[backButtons.length - 1]));
    expect(onBack).toHaveBeenCalledTimes(1);

    // 403 forbidden
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/sessions/{sessionId}/publication": () =>
        problem(403, "FORBIDDEN", "Bạn không có quyền truy cập."),
    });
    await renderScreen(
      <PublishedLessonScreen classId={CLASS_ID} sessionId={SESSION_ID} role="TUTOR" onBack={jest.fn()} />,
      { session: fakeSession("TUTOR") },
    );
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
  }, 15_000);
});
