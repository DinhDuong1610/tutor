import { act, fireEvent, renderRouter, screen, waitFor } from "expo-router/testing-library";
import { getDocumentAsync } from "expo-document-picker";
import { API_BASE_URL } from "@/shared/api/client";
import { json, mockApi } from "@/shared/test/mockApi";
import { preloadRoutes } from "@/shared/test/preloadRoutes";
import { clearStore, fakeSession, storeSession } from "@/shared/test/session";
import type { Grant, MaterialVersion, SourceSegment } from "./labels";

const mockBytes = new TextEncoder().encode("%PDF-1.7");
jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));
jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: jest.fn().mockImplementation((...parts: string[]) => ({
    uri: parts.join("/"),
    size: mockBytes.byteLength,
    arrayBuffer: () => Promise.resolve(mockBytes.buffer.slice(0)),
    create: jest.fn(),
    write: jest.fn(async () => undefined),
    preview: jest.fn(async () => undefined),
  })),
}));
jest.mock("expo-crypto", () => ({
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
  getRandomValues: <T extends ArrayBufferView>(arr: T): T =>
    globalThis.crypto.getRandomValues(arr as unknown as Uint8Array<ArrayBuffer>) as unknown as T,
  digest: async (_algo: string, data: BufferSource) => globalThis.crypto.subtle.digest("SHA-256", data),
}));

const picker = jest.mocked(getDocumentAsync);

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const VERSION_ID = "8a5c1d94-6e7f-4a01-9c23-4d5e6f708192";
const MATERIAL_ID = "9a5c1d94-6e7f-4a01-9c23-4d5e6f708199";
const SEG1_ID = "11111111-1111-4111-8111-111111111111";

const MINH = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 1, shortGoal: "" };
const CLASS = {
  id: CLASS_ID,
  studentId: MINH.id,
  studentDisplayName: MINH.displayName,
  tutorId: "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032",
  revision: 1,
  state: "ACTIVE",
  priceVndSession: 375000,
  durationMinutes: 90,
  effectiveGoalVersionId: "4f108d72-6e95-4ecb-9e87-a14d406f3254",
  goal: "Củng cố hằng đẳng thức.",
};
const SESSION = {
  id: "00000000-0000-4000-8000-000000000001",
  classId: CLASS_ID,
  ordinal: 1,
  revision: 1,
  state: "SCHEDULED",
  resultState: "UPCOMING",
  makeupForId: null,
  during: { start: "2030-11-20T11:00:00Z", end: "2030-11-20T12:30:00Z" },
};

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

beforeAll(preloadRoutes, 120_000);

let server: ReturnType<typeof mockApi>;
beforeEach(() => clearStore());
afterEach(() => server.restore());

describe("GS06 and GS07 routes and tutor class Học liệu tab", () => {
  it("switches between Tổng quan lớp and Học liệu tabs on the tutor class, while keeping Học liệu off parent CL01", async () => {
    storeSession(fakeSession("TUTOR"));
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /classes/{classId}/materials": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}` });

    expect(await screen.findByText("Minh An · Lớp 8")).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Tiến độ" })).toBeSelected();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Học liệu ›" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/materials`);
    expect(await screen.findByText("Lớp chưa có học liệu.")).toBeOnTheScreen();
    expect(screen.getByRole("tab", { name: "Học liệu" })).toBeSelected();

    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Tổng quan lớp" })));
    expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}`);
    await screen.findByRole("button", { name: "Xem thỏa thuận ›" });
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem thỏa thuận ›" })));
    expect(await screen.findByText("Củng cố hằng đẳng thức.")).toBeOnTheScreen();

    // Parent CL01 has no Học liệu tab and cannot enter tutor materials route.
    clearStore();
    storeSession(fakeSession("PARENT"));
    server.restore();
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/sessions": () => json(200, { items: [SESSION], nextCursor: null }),
      "GET /students": () => json(200, { items: [MINH], nextCursor: null }),
      "GET /tutors/{tutorId}/public-profile": () => json(404, {}),
      "GET /students/{studentId}/needs": () => json(200, { items: [], nextCursor: null }),
      "GET /students/{studentId}/calendar": () => json(404, {}),
      "GET /me/offers": () => json(200, { items: [], nextCursor: null }),
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
      "GET /me/notifications": () => json(200, { items: [], nextCursor: null }),
    });
    await renderRouter("./src/app", { initialUrl: `/parent/classes/${CLASS_ID}` });
    await screen.findByRole("button", { name: "Xem thỏa thuận ›" });
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem thỏa thuận ›" })));
    expect(await screen.findByText("Củng cố hằng đẳng thức.")).toBeOnTheScreen();
    expect(screen.queryByRole("tab", { name: "Học liệu" })).toBeNull();
  });

  it("walks end-to-end: GS06 empty -> upload form -> REVIEW in GS07 -> READY -> grant READ_DERIVATIVE", async () => {
    storeSession(fakeSession("TUTOR"));
    let version: MaterialVersion | null = null;
    let grants: Grant[] = [];
    const seg: SourceSegment = {
      id: SEG1_ID,
      materialVersionId: VERSION_ID,
      locator: "Trang 1 · Đoạn 1",
      text: "Bài 1. Giải phương trình bậc nhất.",
      usable: true,
    };

    picker.mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///cache/de-cuong.pdf",
          name: "de-cuong.pdf",
          mimeType: "application/pdf",
          size: mockBytes.byteLength,
          lastModified: 0,
        },
      ],
    });

    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "GET /classes/{classId}/materials": () =>
        json(200, { items: version ? [version] : [], nextCursor: null }),
      "POST /classes/{classId}/material-uploads": () => {
        version = {
          id: VERSION_ID,
          classId: CLASS_ID,
          materialId: MATERIAL_ID,
          version: 1,
          revision: 1,
          accessEpoch: 1,
          title: "Đề cương chương 1",
          state: "UPLOADING",
          capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
          failureCode: null,
          mediaType: "application/pdf",
          pageCount: null,
          segmentCount: null,
          lowTextPages: [],
        };
        return withEtag(
          201,
          {
            materialVersionId: VERSION_ID,
            uploadUrl: `${API_BASE_URL}/material-versions/${VERSION_ID}/content`,
            expiresAt: "2026-12-13T10:00:00Z",
            method: "PUT",
            requiredHeaders: {
              "Content-Type": "application/pdf",
              "Content-Length": String(mockBytes.byteLength),
              "x-content-sha256": "0".repeat(64),
            },
          },
          '"1"',
        );
      },
      "PUT /material-versions/{materialVersionId}/content": () => withEtag(200, version, '"1"'),
      "POST /material-versions/{materialVersionId}/complete-upload": () => {
        version = {
          ...version!,
          state: "REVIEW",
          revision: 2,
          pageCount: 1,
          segmentCount: 1,
          lowTextPages: [],
        };
        return withEtag(202, version, '"2"');
      },
      "GET /material-versions/{materialVersionId}": () => withEtag(200, version, `"${version!.revision}"`),
      "GET /material-versions/{materialVersionId}/segments": () => json(200, { items: [seg], nextCursor: null }),
      "POST /material-versions/{materialVersionId}/ready": () => {
        version = { ...version!, state: "READY", revision: 3 };
        return withEtag(200, version, '"3"');
      },
      "GET /material-versions/{materialVersionId}/grants": () => json(200, { items: grants, nextCursor: null }),
      "POST /material-versions/{materialVersionId}/grants": async (req) => {
        const body = (await req.json()) as { audience: Grant["audience"]; capability: Grant["capability"] };
        const created: Grant = {
          id: `g-${grants.length + 1}`,
          materialVersionId: VERSION_ID,
          audience: body.audience,
          capability: body.capability,
          accessEpoch: grants.length + 2,
          accountId: null,
          expiresAt: null,
        };
        grants = [...grants, created];
        version = { ...version!, revision: version!.revision + 1 };
        return withEtag(201, created, `"${version.revision}"`);
      },
    });

    await renderRouter("./src/app", { initialUrl: `/tutor/classes/${CLASS_ID}/materials` });
    expect(await screen.findByText("Lớp chưa có học liệu.")).toBeOnTheScreen();

    // Pick file -> opens upload form
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Tải tệp học liệu ›" })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/materials/upload`));
    expect(await screen.findByText("de-cuong.pdf")).toBeOnTheScreen();

    await fireEvent.changeText(screen.getByLabelText("Tên hiển thị"), "Đề cương chương 1");
    await fireEvent.changeText(screen.getByLabelText("Căn cứ được dùng tệp"), "Tự soạn");
    await act(async () => fireEvent.press(screen.getByRole("checkbox")));
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Tải lên ›" })));

    // Returns to GS06 and sees extracted REVIEW version
    await waitFor(() => expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/materials`));
    expect(await screen.findByText("Đề cương chương 1")).toBeOnTheScreen();
    expect(screen.getByText("1/20 đang dùng")).toBeOnTheScreen();

    // Open GS07
    await act(async () => fireEvent.press(screen.getByRole("button", { name: /Đề cương chương 1/ })));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/materials/${VERSION_ID}`));
    expect(await screen.findByText("Cần xem lại")).toBeOnTheScreen();
    expect(await screen.findByText(/Bài 1\. Giải phương trình bậc nhất\./)).toBeOnTheScreen();

    // Mark ready -> transitions to READY
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xác nhận dùng nguồn ›" })));
    expect(await screen.findByText("Sẵn sàng")).toBeOnTheScreen();

    // Open grant -> grant READ_DERIVATIVE -> returns to GS07 with parent grant displayed
    const grantBtn = await screen.findByRole("button", { name: "Cấp quyền ›" });
    await act(async () => fireEvent.press(grantBtn));
    await waitFor(() => expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/materials/${VERSION_ID}/grant`));

    await act(async () => fireEvent.press(await screen.findByRole("checkbox", { name: /Đọc bài soạn công bố/ })));
    await act(async () => fireEvent.press(screen.getByRole("checkbox", { name: /Dùng cho AI \(người tải nguồn\)/ })));
    await fireEvent.changeText(screen.getByLabelText("Căn cứ cấp quyền"), "Phụ huynh đã đồng ý.");
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Cấp quyền ›" })));

    await waitFor(() => expect(screen).toHavePathname(`/tutor/classes/${CLASS_ID}/materials/${VERSION_ID}`));
    expect(await screen.findByText("Phụ huynh của lớp")).toBeOnTheScreen();
    expect(screen.getByText("Đọc bài soạn công bố · Không tải về")).toBeOnTheScreen();
    expect(screen.getByText("Đã bật dùng cho AI")).toBeOnTheScreen();
  });
});
