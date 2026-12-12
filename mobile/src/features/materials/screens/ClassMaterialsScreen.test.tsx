import { act, fireEvent, screen } from "@testing-library/react-native";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { MaterialVersion } from "../labels";
import type { PickedMaterialFile } from "../pickFile";
import { ClassMaterialsScreen } from "./ClassMaterialsScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const CLASS = {
  id: CLASS_ID,
  studentId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10",
  studentDisplayName: "Minh An",
  tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
  revision: 1,
  state: "ACTIVE",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};

const material = (n: number, overrides: Partial<MaterialVersion> = {}): MaterialVersion => ({
  id: `10000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  classId: CLASS_ID,
  materialId: `20000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  version: 1,
  revision: 1,
  accessEpoch: 1,
  title: `Học liệu ${n}`,
  state: "READY",
  capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
  failureCode: null,
  mediaType: "application/pdf",
  pageCount: 12,
  segmentCount: 9,
  lowTextPages: [],
  ...overrides,
});

const fakeFile: PickedMaterialFile = {
  name: "de-cuong-chuong-1.pdf",
  mediaType: "application/pdf",
  sizeBytes: 2_202_010,
  read: async () => new Uint8Array([0x25, 0x50, 0x44, 0x46]),
};

const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));

describe("GS06 Kho học liệu của lớp", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  async function renderMaterials(picked: PickedMaterialFile | null = fakeFile) {
    const handlers = {
      onBack: jest.fn(),
      onOverview: jest.fn(),
      onStartUpload: jest.fn(),
      onOpenVersion: jest.fn(),
      pickFile: jest.fn(async () => picked),
    };
    const result = await renderScreen(<ClassMaterialsScreen classId={CLASS_ID} {...handlers} />, {
      session: fakeSession("TUTOR"),
    });
    return { ...handlers, ...result };
  }

  it("shows empty state without the top 'Tải tệp' button and launches picker from empty CTA", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
    });
    const { onStartUpload, pickFile } = await renderMaterials();

    expect(await screen.findByText("Lớp chưa có học liệu.")).toBeOnTheScreen();
    expect(screen.getByText("0/20 đang dùng")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Tải tệp" })).toBeNull();
    expect(screen.getByRole("tab", { name: "Học liệu" })).toBeSelected();

    await press("Tải tệp học liệu ›");
    expect(pickFile).toHaveBeenCalledTimes(1);
    expect(onStartUpload).toHaveBeenCalledWith(fakeFile);
  });

  it("lists REVIEW, READY, PROCESSING, FAILED and REVOKED versions, counts active ones across pages, and opens detail", async () => {
    const review = material(1, {
      title: "Bài tập phân thức",
      state: "REVIEW",
      mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      pageCount: null,
      segmentCount: 3,
    });
    const ready = material(2, { title: "Đề cương ôn tập chương 1", state: "READY", pageCount: 12 });
    const processing = material(3, { title: "Phiếu luyện tập tuần 3", state: "PROCESSING", pageCount: null, segmentCount: null });
    const failed = material(4, { title: "Ảnh chụp đề kiểm tra", state: "FAILED", failureCode: "NO_TEXT", pageCount: null, segmentCount: null });
    const revoked = material(5, { title: "Tài liệu cũ đã thu hồi", state: "REVOKED" });

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/materials": (request) => {
        const cursor = new URL(request.url).searchParams.get("cursor");
        return cursor === "p2"
          ? json(200, { items: [failed, revoked], nextCursor: null })
          : json(200, { items: [review, ready, processing], nextCursor: "p2" });
      },
    });
    const { onOpenVersion, onOverview } = await renderMaterials();

    expect(await screen.findByText("Bài tập phân thức")).toBeOnTheScreen();
    expect(screen.getByText("3/20 đang dùng")).toBeOnTheScreen();
    expect(screen.getByText("DOCX · Cần bạn xem lại văn bản trích xuất")).toBeOnTheScreen();
    expect(screen.getByText("PDF · 12 trang · Bản 1 · Đã xác nhận")).toBeOnTheScreen();
    expect(screen.getByText("PDF · Đang trích xuất văn bản")).toBeOnTheScreen();
    expect(screen.getByText("Tệp không có văn bản (ảnh hoặc bản quét)")).toBeOnTheScreen();
    expect(screen.getByText("Tải xong chưa phải là dùng được.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Tải tệp" })).toBeEnabled();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: /Bài tập phân thức/ })));
    expect(onOpenVersion).toHaveBeenCalledWith(review.id);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: /Ảnh chụp đề kiểm tra/ })));
    expect(onOpenVersion).toHaveBeenCalledWith(failed.id);

    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Tổng quan lớp" })));
    expect(onOverview).toHaveBeenCalledTimes(1);
  });

  it("shows 20/20 limit warning and disables upload button when class is at capacity", async () => {
    const twenty = Array.from({ length: 20 }, (_, i) => material(i + 1, { state: "READY" }));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/materials": () => json(200, { items: twenty, nextCursor: null }),
    });
    await renderMaterials();

    expect(await screen.findByText("20/20 đang dùng")).toBeOnTheScreen();
    expect(screen.getByText("Lớp đã có 20 học liệu đang dùng.")).toBeOnTheScreen();
    expect(screen.getByText("Thu hồi bớt học liệu không còn dùng rồi tải tệp mới.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Tải tệp" })).toBeDisabled();
  });

  it("disables uploading when the class has ended", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, { ...CLASS, state: "ENDED" }),
      "GET /classes/{classId}/materials": () => json(200, { items: [material(1)], nextCursor: null }),
    });
    await renderMaterials();

    expect(await screen.findByText("Lớp đã kết thúc. Không thể tải thêm học liệu mới.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Tải tệp" })).toBeDisabled();
  });

  it.each([
    [403, "FORBIDDEN", "Bạn không còn quyền xem nội dung này."],
    [404, "CLASS_NOT_FOUND", "Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem."],
  ])("shows %i access state without leaking materials", async (status, code, message) => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/materials": () => problem(status, code, "Không có quyền."),
    });
    await renderMaterials();

    expect(await screen.findByText(message)).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Tải tệp" })).toBeNull();
  });

  it("offers retry on network failure and keeps stale list when refresh fails", async () => {
    let calls = 0;
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/materials": () => {
        calls += 1;
        // Initial read retries twice automatically before surfacing error; 4th succeeds, 5th–7th fail on manual refresh.
        if (calls <= 3 || calls >= 5) return problem(503, "SERVICE_BUSY", "Hệ thống đang bận.");
        return json(200, { items: [material(1, { title: "Đề cương" })], nextCursor: null });
      },
    });
    const { queryClient } = await renderMaterials();

    await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 });
    await press("Thử lại");
    expect(await screen.findByText("Đề cương")).toBeOnTheScreen();

    await act(async () => queryClient.refetchQueries({ queryKey: ["materials", "list", CLASS_ID] }));
    await screen.findByText("Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó.", {}, { timeout: 10_000 });
    expect(screen.getByText("Đề cương")).toBeOnTheScreen();
  }, 20_000);
});
