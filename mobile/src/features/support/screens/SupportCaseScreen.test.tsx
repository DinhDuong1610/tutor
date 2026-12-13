import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type {
  SupportAccessGrant,
  SupportCase,
  SupportGrantRequest,
  SupportMessage,
} from "../labels";
import { CreateSupportCaseScreen } from "./CreateSupportCaseScreen";
import { SupportCaseDetailScreen } from "./SupportCaseDetailScreen";
import { SupportGrantRequestScreen } from "./SupportGrantRequestScreen";

const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const CASE_ID = "11111111-1111-4111-8111-111111111111";
const GRANT_REQUEST_ID = "99999999-9999-4999-8999-999999999999";
const GRANT_ID = "88888888-8888-4888-8888-888888888888";
const MATERIAL_VERSION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PARENT_ACCOUNT = "00000000-0000-4000-8000-0000000000a1";
const SUPPORT_ACCOUNT = "00000000-0000-4000-8000-0000000000f1";

const CLASS_ITEM = {
  class: {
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
  },
  nextSession: null,
};

const BASE_CASE: SupportCase = {
  id: CASE_ID,
  reporterId: PARENT_ACCOUNT,
  relatedClassId: CLASS_ID,
  assigneeId: SUPPORT_ACCOUNT,
  state: "WAITING_INFO",
  category: "Học liệu sai nội dung",
  description: "Nội dung trang 2 có chỗ chưa khớp công thức.",
  revision: 2,
  createdAt: "2026-11-18T10:00:00Z",
  updatedAt: "2026-11-18T11:00:00Z",
  resolution: null,
};

const MSG_REPORTER: SupportMessage = {
  id: "m1111111-1111-4111-8111-111111111111",
  caseId: CASE_ID,
  authorId: PARENT_ACCOUNT,
  audience: "REPORTER_AND_SUPPORT",
  text: "Mình đã đối chiếu lại sách giáo khoa.",
  createdAt: "2026-11-18T10:05:00Z",
};

const MSG_SUPPORT: SupportMessage = {
  id: "m2222222-2222-4222-8222-222222222222",
  caseId: CASE_ID,
  authorId: SUPPORT_ACCOUNT,
  audience: "REPORTER_AND_SUPPORT",
  text: "Vui lòng xác nhận thêm số thứ tự buổi học.",
  createdAt: "2026-11-18T10:30:00Z",
};

const MSG_INTERNAL: SupportMessage = {
  id: "m3333333-3333-4333-8333-333333333333",
  caseId: CASE_ID,
  authorId: SUPPORT_ACCOUNT,
  audience: "INTERNAL_SUPPORT",
  text: "Ghi chú nội bộ: không được hiển thị cho người báo.",
  createdAt: "2026-11-18T10:35:00Z",
};

const PENDING_REQUEST: SupportGrantRequest = {
  id: GRANT_REQUEST_ID,
  caseId: CASE_ID,
  materialVersionId: MATERIAL_VERSION_ID,
  requesterId: SUPPORT_ACCOUNT,
  purpose: "Kiểm tra trang 2 học liệu theo vụ việc phụ huynh báo cáo.",
  state: "PENDING",
  requestedUntil: "2026-11-19T10:00:00Z",
  revision: 1,
};

const APPROVED_GRANT: SupportAccessGrant = {
  id: GRANT_ID,
  requestId: GRANT_REQUEST_ID,
  granteeId: SUPPORT_ACCOUNT,
  approvedBy: "00000000-0000-4000-8000-0000000000b1",
  capability: "VIEW_ORIGINAL",
  expiresAt: "2026-11-18T14:00:00Z",
  revokedAt: null,
  revision: 1,
};

function withEtag(status: number, body: unknown, etag = '"1"') {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ETag: etag },
  });
}

describe("COM03 CreateSupportCaseScreen", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("validates >2000 chars preserving input, selects class, and sends createSupportCase with Idempotency-Key", async () => {
    const onCreated = jest.fn();
    server = mockApi({
      "GET /me/classes": () => json(200, { items: [CLASS_ITEM], nextCursor: null }),
      "POST /support/cases": () => json(201, BASE_CASE),
    });

    await renderScreen(
      <CreateSupportCaseScreen role="PARENT" onBack={() => undefined} onCreated={onCreated} />,
      { session: fakeSession("PARENT") },
    );

    await screen.findByText(/Lớp Toán 8 · Minh An/);

    const tooLong = "a".repeat(2001);
    const input = screen.getByLabelText("Mô tả sự cố (1–2.000 ký tự)");
    await fireEvent.changeText(input, tooLong);
    await fireEvent.press(screen.getByRole("button", { name: "Gửi yêu cầu hỗ trợ" }));

    expect(await screen.findByText("Lỗi: Mô tả tối đa 2.000 ký tự.")).toBeOnTheScreen();
    expect(input).toHaveDisplayValue(tooLong);
    expect(server.requests.filter((r) => r.method === "POST")).toHaveLength(0);

    await fireEvent.press(screen.getByRole("radio", { name: /Lớp Toán 8 · Minh An/ }));
    await fireEvent.changeText(input, "Trang 2 công thức bị thiếu dấu ngoặc.");
    await fireEvent.press(screen.getByRole("button", { name: "Gửi yêu cầu hỗ trợ" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(CASE_ID));
    const post = server.requests.find((r) => r.method === "POST")!;
    expect(post.headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
    expect(await post.json()).toEqual({
      category: "Học liệu sai nội dung",
      relatedClassId: CLASS_ID,
      description: "Trang 2 công thức bị thiếu dấu ngoặc.",
    });
    expect(server.unexpected).toEqual([]);
  });

  it("retries 5xx unknown outcome with the exact same Idempotency-Key", async () => {
    const onCreated = jest.fn();
    let attempts = 0;
    server = mockApi({
      "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
      "POST /support/cases": () => {
        attempts += 1;
        if (attempts === 1) return problem(503, "UNAVAILABLE", "Hệ thống đang bận.");
        return json(201, BASE_CASE);
      },
    });

    await renderScreen(
      <CreateSupportCaseScreen role="TUTOR" onBack={() => undefined} onCreated={onCreated} />,
      { session: fakeSession("TUTOR") },
    );

    await fireEvent.changeText(
      screen.getByLabelText("Mô tả sự cố (1–2.000 ký tự)"),
      "Không mở được lịch tuần tới.",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Gửi yêu cầu hỗ trợ" }));

    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(CASE_ID));
    const posts = server.requests.filter((r) => r.method === "POST");
    expect(posts).toHaveLength(2);
    expect(posts[1].headers.get("Idempotency-Key")).toBe(posts[0].headers.get("Idempotency-Key"));
  });

  it("shows loading, error retry, empty classes notice, custom OTHER category, and passes AT14", async () => {
    const onCreated = jest.fn();
    let resolveClasses: (res: Response) => void = () => undefined;
    let classCalls = 0;
    server = mockApi({
      "GET /me/classes": () => {
        classCalls += 1;
        if (classCalls === 1) {
          return new Promise((resolve) => (resolveClasses = resolve));
        }
        if (classCalls <= 3) {
          return problem(503, "UNAVAILABLE", "Hệ thống đang bận.");
        }
        return json(200, { items: [], nextCursor: null });
      },
      "POST /support/cases": () => json(201, { ...BASE_CASE, category: "Khác: Lỗi thông báo" }),
    });

    await renderScreen(
      <CreateSupportCaseScreen role="PARENT" onBack={() => undefined} onCreated={onCreated} />,
      { session: fakeSession("PARENT") },
    );

    expect(screen.getByLabelText("Đang tải danh sách lớp")).toBeOnTheScreen();
    expect(screen.getByText("Đang tải danh sách lớp…")).toBeOnTheScreen();
    assertMobileA11y();

    resolveClasses(problem(503, "UNAVAILABLE", "Hệ thống đang bận."));
    expect(await screen.findByText("Không tải được danh sách lớp liên quan.", {}, { timeout: 10_000 })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Bạn chưa có lớp học nào.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("radio", { name: "Khác" }));
    await fireEvent.changeText(
      screen.getByLabelText("Nhập phân loại (1–100 ký tự)"),
      "Khác: Lỗi thông báo",
    );
    await fireEvent.changeText(
      screen.getByLabelText("Mô tả sự cố (1–2.000 ký tự)"),
      "Không nhận được thông báo đổi lịch.",
    );
    assertMobileA11y();

    await fireEvent.press(screen.getByRole("button", { name: "Gửi yêu cầu hỗ trợ" }));
    await waitFor(() => expect(onCreated).toHaveBeenCalledWith(CASE_ID));
    const post = server.requests.find((r) => r.method === "POST")!;
    expect(await post.json()).toEqual({
      category: "Khác: Lỗi thông báo",
      description: "Không nhận được thông báo đổi lịch.",
    });
  }, 20_000);
});

describe("COM03 SupportCaseDetailScreen", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("shows messages distinguishing own vs support, hides INTERNAL_SUPPORT, handles 412 preserving text, and sends If-Match", async () => {
    let caseEtag = '"2"';
    let postCount = 0;
    server = mockApi({
      "GET /support/cases/{caseId}": () => withEtag(200, BASE_CASE, caseEtag),
      "GET /support/cases/{caseId}/messages": () =>
        json(200, { items: [MSG_REPORTER, MSG_SUPPORT, MSG_INTERNAL], nextCursor: null }),
      "GET /support/cases/{caseId}/grant-requests": () => json(200, { items: [], nextCursor: null }),
      "POST /support/cases/{caseId}/messages": () => {
        postCount += 1;
        if (postCount === 1) {
          caseEtag = '"3"';
          return problem(412, "PRECONDITION_FAILED", "Dữ liệu đã thay đổi.");
        }
        return json(201, {
          ...MSG_REPORTER,
          id: "m4444444-4444-4444-8444-444444444444",
          text: "Buổi học thứ 3 ngày 18/11.",
        });
      },
    });

    await renderScreen(<SupportCaseDetailScreen caseId={CASE_ID} onBack={() => undefined} />, {
      session: fakeSession("PARENT", { accountId: PARENT_ACCOUNT }),
    });

    expect(await screen.findByText("Chờ bạn bổ sung")).toBeOnTheScreen();
    expect(screen.getByText("Bạn")).toBeOnTheScreen();
    expect(screen.getByText("Bộ phận hỗ trợ")).toBeOnTheScreen();
    expect(screen.queryByText(MSG_INTERNAL.text)).toBeNull();

    const replyBox = screen.getByLabelText("Thêm phản hồi (1–2.000 ký tự)");
    await fireEvent.changeText(replyBox, "Buổi học thứ 3 ngày 18/11.");
    await fireEvent.press(screen.getByRole("button", { name: "Gửi phản hồi" }));

    expect(await screen.findByText(/Vụ việc hoặc yêu cầu quyền tạm đã thay đổi/)).toBeOnTheScreen();
    expect(replyBox).toHaveDisplayValue("Buổi học thứ 3 ngày 18/11.");

    await fireEvent.press(screen.getByRole("button", { name: "Tải lại" }));
    await waitFor(() =>
      expect(screen.queryByText(/Vụ việc hoặc yêu cầu quyền tạm đã thay đổi/)).toBeNull(),
    );
    await fireEvent.press(screen.getByRole("button", { name: "Gửi phản hồi" }));

    expect(await screen.findByText("Đã gửi phản hồi.")).toBeOnTheScreen();
    const posts = server.requests.filter((r) => r.method === "POST");
    expect(posts[0].headers.get("If-Match")).toBe('"2"');
    expect(posts[1].headers.get("If-Match")).toBe('"3"');
    expect(posts[1].headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
  });

  it("rejects unauthorized caller with 404 without leaking case contents", async () => {
    server = mockApi({
      "GET /support/cases/{caseId}": () => problem(404, "CASE_NOT_FOUND", "Không tìm thấy vụ việc."),
      "GET /support/cases/{caseId}/messages": () => problem(404, "CASE_NOT_FOUND", "Không tìm thấy."),
      "GET /support/cases/{caseId}/grant-requests": () => problem(404, "CASE_NOT_FOUND", "Không tìm thấy."),
    });

    await renderScreen(<SupportCaseDetailScreen caseId={CASE_ID} onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });

    expect(
      await screen.findByText(
        "Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.",
      ),
    ).toBeOnTheScreen();
    expect(screen.queryByText(BASE_CASE.description)).toBeNull();
  });

  it("shows empty messages, surfaces grant-requests 5xx warning with retry, and passes AT14", async () => {
    let grantCalls = 0;
    server = mockApi({
      "GET /support/cases/{caseId}": () => withEtag(200, BASE_CASE, '"2"'),
      "GET /support/cases/{caseId}/messages": () => json(200, { items: [], nextCursor: null }),
      "GET /support/cases/{caseId}/grant-requests": () => {
        grantCalls += 1;
        if (grantCalls <= 3) return problem(503, "UNAVAILABLE", "Hệ thống đang bận.");
        return json(200, { items: [{ request: PENDING_REQUEST, grant: null }], nextCursor: null });
      },
    });

    const onOpenGrantRequest = jest.fn();
    await renderScreen(
      <SupportCaseDetailScreen
        caseId={CASE_ID}
        onBack={() => undefined}
        onOpenGrantRequest={onOpenGrantRequest}
      />,
      { session: fakeSession("PARENT", { accountId: PARENT_ACCOUNT }) },
    );

    expect(await screen.findByText("Chưa có phản hồi nào trong vụ việc này.")).toBeOnTheScreen();
    expect(
      await screen.findByText("Không tải được danh sách yêu cầu quyền tạm.", {}, { timeout: 10_000 }),
    ).toBeOnTheScreen();
    assertMobileA11y();

    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Chờ bạn duyệt")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Xem quyền tạm ›" }));
    expect(onOpenGrantRequest).toHaveBeenCalledWith(GRANT_REQUEST_ID);
  }, 20_000);
});

describe("COM03 SupportGrantRequestScreen (D09 temporary access 24h & revoke)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  const FIXED_NOW = () => new Date("2026-11-18T10:00:00Z");

  it("allows source owner to approve <=24h grant via ConfirmSheet and immediately revoke with ETag", async () => {
    let requestState: SupportGrantRequest = PENDING_REQUEST;
    let grantState: SupportAccessGrant = APPROVED_GRANT;
    server = mockApi({
      "GET /support/grant-requests/{grantRequestId}": () => withEtag(200, requestState, '"1"'),
      "GET /material-versions/{materialVersionId}": () =>
        json(200, {
          id: MATERIAL_VERSION_ID,
          classId: CLASS_ID,
          materialId: MATERIAL_VERSION_ID,
          version: 1,
          revision: 1,
          accessEpoch: 1,
          title: "Đề cương Toán 8 Chương 1",
          state: "READY",
          capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
          failureCode: null,
          mediaType: "application/pdf",
          pageCount: 10,
          segmentCount: 5,
          lowTextPages: [],
        }),
      "GET /support/cases/{caseId}/grant-requests": () =>
        json(200, { items: [{ request: requestState, grant: grantState }], nextCursor: null }),
      "GET /support/grants/{grantId}": () => withEtag(200, grantState, '"1"'),
      "POST /support/grant-requests/{grantRequestId}/approve": () => {
        requestState = { ...PENDING_REQUEST, state: "APPROVED", revision: 2 };
        return withEtag(201, APPROVED_GRANT, '"1"');
      },
      "DELETE /support/grants/{grantId}": () => {
        grantState = { ...APPROVED_GRANT, revokedAt: "2026-11-18T10:05:00Z", revision: 2 };
        return json(200, { operationId: GRANT_ID, state: "SUCCEEDED", traceId: "trace-1" });
      },
    });

    await renderScreen(
      <SupportGrantRequestScreen
        grantRequestId={GRANT_REQUEST_ID}
        onBack={() => undefined}
        now={FIXED_NOW}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(await screen.findByText("Đề cương Toán 8 Chương 1")).toBeOnTheScreen();
    expect(screen.getByText("VIEW_ORIGINAL (chỉ xem tại chỗ bản gốc)")).toBeOnTheScreen();

    // Select +4 hours duration
    await fireEvent.press(screen.getByRole("radio", { name: "+4 giờ" }));
    await fireEvent.press(screen.getByRole("button", { name: "Cấp quyền tạm ›" }));
    expect(screen.getByRole("header", { name: "Cấp quyền tạm đọc học liệu?" })).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Cấp quyền tạm" }));
    expect(await screen.findByText(/Đã cấp quyền tạm đến/)).toBeOnTheScreen();

    const approveReq = server.requests.find(
      (r) => r.method === "POST" && r.url.includes("/approve"),
    )!;
    expect(approveReq.headers.get("If-Match")).toBe('"1"');
    expect(approveReq.headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
    expect(await approveReq.json()).toEqual({
      expiresAt: "2026-11-18T14:00:00Z",
      capability: "VIEW_ORIGINAL",
    });

    // Now revoke immediately using the returned 201 ETag
    await fireEvent.changeText(
      screen.getByLabelText("Lý do thu hồi (1–500 ký tự)"),
      "Đã hoàn tất kiểm tra.",
    );
    await fireEvent.press(screen.getByRole("button", { name: "Thu hồi quyền tạm" }));
    expect(screen.getByRole("header", { name: "Thu hồi quyền tạm ngay?" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Thu hồi quyền" }));

    expect(await screen.findByText("Đã thu hồi quyền tạm.")).toBeOnTheScreen();
    const revokeReq = server.requests.find((r) => r.method === "DELETE")!;
    expect(revokeReq.headers.get("If-Match")).toBe('"1"');
    expect(await revokeReq.json()).toEqual({ reason: "Đã hoàn tất kiểm tra." });
  });

  it("blocks non-owner with 403 without exposing request details (CR-006)", async () => {
    server = mockApi({
      "GET /support/grant-requests/{grantRequestId}": () =>
        problem(403, "FORBIDDEN", "Chỉ chủ sở hữu nguồn mới có quyền."),
    });

    await renderScreen(
      <SupportGrantRequestScreen grantRequestId={GRANT_REQUEST_ID} onBack={() => undefined} />,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    expect(screen.queryByText(PENDING_REQUEST.purpose)).toBeNull();
  });

  it("allows rejecting pending request with If-Match, shows expired warning, and passes AT14", async () => {
    let requestState: SupportGrantRequest = PENDING_REQUEST;
    server = mockApi({
      "GET /support/grant-requests/{grantRequestId}": () => withEtag(200, requestState, '"1"'),
      "GET /support/cases/{caseId}/grant-requests": () =>
        json(200, { items: [{ request: requestState, grant: null }], nextCursor: null }),
      "GET /material-versions/{materialVersionId}": () =>
        json(200, {
          id: MATERIAL_VERSION_ID,
          classId: CLASS_ID,
          materialId: MATERIAL_VERSION_ID,
          version: 1,
          revision: 1,
          accessEpoch: 1,
          title: "Đề cương Toán 8 Chương 1",
          state: "READY",
          capabilities: { viewOriginal: true, downloadOriginal: true, useAi: true, readDerivative: true },
          failureCode: null,
          mediaType: "application/pdf",
          pageCount: 10,
          segmentCount: 5,
          lowTextPages: [],
        }),
      "POST /support/grant-requests/{grantRequestId}/reject": () => {
        requestState = { ...PENDING_REQUEST, state: "REJECTED", revision: 2 };
        return withEtag(200, requestState, '"2"');
      },
    });

    await renderScreen(
      <SupportGrantRequestScreen
        grantRequestId={GRANT_REQUEST_ID}
        onBack={() => undefined}
        now={() => new Date("2026-11-20T10:00:00Z")}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(
      await screen.findByText("Thời hạn đề nghị đã qua. Không thể cấp quyền cho yêu cầu này."),
    ).toBeOnTheScreen();
    assertMobileA11y();

    await fireEvent.press(screen.getByRole("button", { name: "Từ chối yêu cầu" }));
    await fireEvent.changeText(
      screen.getByLabelText("Lý do từ chối (1–500 ký tự)"),
      "Không phù hợp lúc này.",
    );
    assertMobileA11y();
    await fireEvent.press(screen.getByRole("button", { name: "Xác nhận từ chối" }));

    expect(await screen.findByText("Đã từ chối yêu cầu quyền tạm.")).toBeOnTheScreen();
    const rejectReq = server.requests.find(
      (r) => r.method === "POST" && r.url.includes("/reject"),
    )!;
    expect(rejectReq.headers.get("If-Match")).toBe('"1"');
    expect(await rejectReq.json()).toEqual({ reason: "Không phù hợp lúc này." });
  });
});
