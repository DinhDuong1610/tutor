import { act, fireEvent, screen, waitFor } from "@testing-library/react-native";
import { API_BASE_URL } from "@/shared/api/client";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { PickedMaterialFile } from "../pickFile";
import { MaterialUploadScreen } from "./MaterialUploadScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const VERSION_ID = "8a5c1d94-6e7f-4a01-9c23-4d5e6f708192";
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

const BYTES = new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37]);
const nodeSha = async (bytes: Uint8Array<ArrayBuffer>) =>
  Array.from(new Uint8Array(await globalThis.crypto.subtle.digest("SHA-256", bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
const SHA = "86edbaa24831badfa0a8b04bb410141e2ee4182b6d0014493fe262a7a331c20b";

const pdfFile = (overrides: Partial<PickedMaterialFile> = {}): PickedMaterialFile => ({
  name: "de-cuong-chuong-1.pdf",
  mediaType: "application/pdf",
  sizeBytes: 2_202_010,
  read: async () => BYTES,
  ...overrides,
});

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

const versionBody = (state = "UPLOADING") => ({
  id: VERSION_ID,
  classId: CLASS_ID,
  materialId: "9a5c1d94-6e7f-4a01-9c23-4d5e6f708199",
  version: 1,
  revision: 1,
  accessEpoch: 1,
  title: "Đề cương ôn tập chương 1",
  state,
  capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
  failureCode: null,
  mediaType: "application/pdf",
  pageCount: null,
  segmentCount: null,
  lowTextPages: [],
});

const uploadRoutes = (uploadUrl = `${API_BASE_URL}/material-versions/${VERSION_ID}/content`) => ({
  "GET /classes/{classId}": () => json(200, CLASS),
  "POST /classes/{classId}/material-uploads": () =>
    withEtag(
      201,
      {
        materialVersionId: VERSION_ID,
        uploadUrl,
        expiresAt: "2026-12-13T10:00:00Z",
        method: "PUT",
        requiredHeaders: { "Content-Type": "application/pdf", "Content-Length": String(BYTES.byteLength), "x-content-sha256": SHA },
      },
      '"1"',
    ),
  "PUT /material-versions/{materialVersionId}/content": () => withEtag(200, versionBody("UPLOADING"), '"1"'),
  "POST /material-versions/{materialVersionId}/complete-upload": () => withEtag(202, versionBody("PROCESSING"), '"2"'),
});

const press = (name: string | RegExp) => act(async () => fireEvent.press(screen.getByRole("button", { name })));
const sent = (server: ReturnType<typeof mockApi>, method: string, end: string) =>
  server.requests.filter((r) => r.method === method && new URL(r.url).pathname.endsWith(end));

async function fillForm() {
  await fireEvent.changeText(screen.getByLabelText("Tên hiển thị"), "Đề cương ôn tập chương 1");
  await fireEvent.changeText(screen.getByLabelText("Căn cứ được dùng tệp"), "Tài liệu tôi tự soạn cho lớp này.");
  await act(async () => fireEvent.press(screen.getByRole("checkbox")));
}

describe("GS06 Tải học liệu", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  async function renderUpload(initialFile: PickedMaterialFile | null = pdfFile(), pickedNext: PickedMaterialFile | null = pdfFile()) {
    const handlers = {
      onBack: jest.fn(),
      onDone: jest.fn(),
      pickFile: jest.fn(async () => pickedNext),
    };
    await renderScreen(
      <MaterialUploadScreen classId={CLASS_ID} initialFile={initialFile} {...handlers} hash={nodeSha} />,
      { session: fakeSession("TUTOR") },
    );
    await screen.findByText("Tên hiển thị");
    return handlers;
  }

  it("rejects unsupported file type or oversized file immediately in the form without calling the API, and allows 'Đổi ›'", async () => {
    server = mockApi({ "GET /classes/{classId}": () => json(200, CLASS) });
    const bad = pdfFile({ name: "anh.jpg", mediaType: "image/jpeg", sizeBytes: 500_000 });
    const good = pdfFile();
    await renderUpload(bad, good);

    expect(screen.getByText("Chỉ nhận tệp PDF có văn bản hoặc DOCX, dung lượng tối đa 10 MiB.")).toBeOnTheScreen();
    await fillForm();
    expect(screen.getByRole("button", { name: "Tải lên ›" })).toBeDisabled();
    expect(server.requests.filter((r) => r.method !== "GET")).toEqual([]);

    await press("Đổi tệp");
    expect(await screen.findByText("de-cuong-chuong-1.pdf")).toBeOnTheScreen();
    expect(screen.queryByText(/Chỉ nhận tệp PDF/)).toBeNull();
    expect(screen.getByRole("button", { name: "Tải lên ›" })).toBeEnabled();
  });

  it("keeps 'Tải lên ›' disabled until title, permission basis and rights confirmation are provided", async () => {
    server = mockApi({ "GET /classes/{classId}": () => json(200, CLASS) });
    await renderUpload();

    expect(screen.getByRole("button", { name: "Tải lên ›" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Tên hiển thị"), "Đề cương");
    expect(screen.getByRole("button", { name: "Tải lên ›" })).toBeDisabled();
    await fireEvent.changeText(screen.getByLabelText("Căn cứ được dùng tệp"), "Tự soạn");
    expect(screen.getByRole("button", { name: "Tải lên ›" })).toBeDisabled();
    await act(async () => fireEvent.press(screen.getByRole("checkbox")));
    expect(screen.getByRole("button", { name: "Tải lên ›" })).toBeEnabled();
  });

  it("runs createMaterialUpload -> uploadMaterialContent -> completeMaterialUpload with distinct keys and If-Match", async () => {
    server = mockApi(uploadRoutes());
    const { onDone } = await renderUpload();
    await fillForm();

    await press("Tải lên ›");

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const [create] = sent(server, "POST", "/material-uploads");
    const [put] = sent(server, "PUT", "/content");
    const [complete] = sent(server, "POST", "/complete-upload");

    expect(await create.json()).toEqual({
      filename: "de-cuong-chuong-1.pdf",
      mediaType: "application/pdf",
      sizeBytes: BYTES.byteLength,
      sha256: SHA,
      title: "Đề cương ôn tập chương 1",
      permissionBasis: "Tài liệu tôi tự soạn cho lớp này.",
    });
    expect(put.headers.get("Content-Type")).toBe("application/pdf");
    expect(put.headers.get("x-content-sha256")).toBe(SHA);
    expect(new Uint8Array(await put.arrayBuffer())).toEqual(BYTES);
    expect(complete.headers.get("If-Match")).toBe('"1"');
    expect(await complete.json()).toEqual({ sha256: SHA });

    const keys = [create, put, complete].map((r) => r.headers.get("Idempotency-Key"));
    keys.forEach((k) => expect(k).toMatch(/^[0-9a-f]{32}$/));
    expect(new Set(keys).size).toBe(3);
  });

  it("never sends bytes or session credentials to an uploadUrl on another origin", async () => {
    server = mockApi(uploadRoutes(`https://evil.example/material-versions/${VERSION_ID}/content`));
    const { onDone } = await renderUpload();
    await fillForm();

    await press("Tải lên ›");

    expect(await screen.findByText("Liên kết tải tệp không hợp lệ.")).toBeOnTheScreen();
    expect(sent(server, "PUT", "/content")).toEqual([]);
    expect(onDone).not.toHaveBeenCalled();
  });

  it("INV-20 unknown outcome on PUT looks up GET /operations/{operationId} via X-Operation-Id and retries PUT with the same key without creating a new ticket", async () => {
    const OP_ID = "6f1e2d3c-4b5a-4987-9654-3210fedcba98";
    let puts = 0;
    server = mockApi({
      ...uploadRoutes(),
      "PUT /material-versions/{materialVersionId}/content": () => {
        puts += 1;
        if (puts === 1) {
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
        return withEtag(200, versionBody("UPLOADING"), '"1"');
      },
      "GET /operations/{operationId}": () => problem(404, "OPERATION_NOT_FOUND", "Chưa thấy kết quả."),
    });
    const { onDone } = await renderUpload();
    await fillForm();

    await press("Tải lên ›");

    expect(await screen.findByText("Chưa rõ kết quả.")).toBeOnTheScreen();
    expect(sent(server, "POST", "/material-uploads")).toHaveLength(1);
    expect(sent(server, "GET", `/operations/${OP_ID}`)).toHaveLength(1);

    await press("Thử lại ›");

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(sent(server, "POST", "/material-uploads")).toHaveLength(1);
    const putReqs = sent(server, "PUT", "/content");
    expect(putReqs).toHaveLength(2);
    expect(putReqs[1].headers.get("Idempotency-Key")).toBe(putReqs[0].headers.get("Idempotency-Key"));
  });

  it("handles MATERIAL_UPLOAD_EXPIRED by requesting a new ticket on 'Thử lại ›'", async () => {
    let creates = 0;
    let puts = 0;
    server = mockApi({
      ...uploadRoutes(),
      "POST /classes/{classId}/material-uploads": () => {
        creates += 1;
        return withEtag(
          201,
          {
            materialVersionId: VERSION_ID,
            uploadUrl: `${API_BASE_URL}/material-versions/${VERSION_ID}/content`,
            expiresAt: "2026-12-13T10:00:00Z",
            method: "PUT",
            requiredHeaders: { "Content-Type": "application/pdf", "Content-Length": String(BYTES.byteLength), "x-content-sha256": SHA },
          },
          '"1"',
        );
      },
      "PUT /material-versions/{materialVersionId}/content": () => {
        puts += 1;
        return puts === 1
          ? problem(409, "MATERIAL_UPLOAD_EXPIRED", "Ticket tải tệp đã hết hạn.")
          : withEtag(200, versionBody("UPLOADING"), '"1"');
      },
    });
    const { onDone } = await renderUpload();
    await fillForm();

    await press("Tải lên ›");

    expect(await screen.findByText("Hết thời gian gửi tệp.")).toBeOnTheScreen();
    expect(screen.getByText("Tệp không gửi kịp trong thời gian cho phép. Bấm thử lại để gửi lại cùng tệp.")).toBeOnTheScreen();

    await press("Thử lại ›");

    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(creates).toBe(2);
    const createReqs = sent(server, "POST", "/material-uploads");
    expect(createReqs[1].headers.get("Idempotency-Key")).not.toBe(createReqs[0].headers.get("Idempotency-Key"));
  });

  it("shows 20-version limit notice and keeps typed values when createMaterialUpload rejects", async () => {
    server = mockApi({
      "GET /classes/{classId}": () => json(200, CLASS),
      "POST /classes/{classId}/material-uploads": () =>
        problem(409, "MATERIAL_LIMIT_REACHED", "Lớp đã đạt giới hạn."),
    });
    await renderUpload();
    await fillForm();

    await press("Tải lên ›");

    expect(await screen.findByText("Lớp đã có 20 học liệu đang dùng.")).toBeOnTheScreen();
    expect(screen.getByLabelText("Tên hiển thị")).toHaveDisplayValue("Đề cương ôn tập chương 1");
  });
});
