import { fireEvent, screen, waitFor } from "@testing-library/react-native";
import { PixelRatio } from "react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { PrivacyRequest } from "../labels";
import { PrivacyRequestDetailScreen } from "./PrivacyRequestDetailScreen";
import { PrivacyScreen } from "./PrivacyScreen";

const PARENT_ACCOUNT = "00000000-0000-4000-8000-0000000000a1";
const TUTOR_ACCOUNT = "00000000-0000-4000-8000-0000000000b1";
const STUDENT_ID = "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10";
const CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
const OTHER_CLASS_ID = "3e0f7c61-5d84-4dba-8d76-903c3f5e9999";
const MATERIAL_VERSION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const OTHER_MATERIAL_VERSION_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DELETED_MATERIAL_VERSION_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const REQUEST_ID = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";

const STUDENT = {
  id: STUDENT_ID,
  parentId: PARENT_ACCOUNT,
  displayName: "Minh An",
  grade: 8,
  activeClassesCount: 1,
};

const ACTIVE_CLASS_ITEM = {
  class: {
    id: CLASS_ID,
    studentId: STUDENT_ID,
    studentDisplayName: "Minh An",
    tutorId: TUTOR_ACCOUNT,
    revision: 1,
    state: "ACTIVE",
    priceVndSession: 375000,
    durationMinutes: 90,
    effectiveGoalVersionId: null,
    goal: null,
  },
  nextSession: null,
};

const ENDED_CLASS_ITEM = {
  class: {
    id: OTHER_CLASS_ID,
    studentId: STUDENT_ID,
    studentDisplayName: "Gia Bảo",
    tutorId: "00000000-0000-4000-8000-0000000000b2",
    revision: 1,
    state: "ENDED",
    priceVndSession: 300000,
    durationMinutes: 60,
    effectiveGoalVersionId: null,
    goal: null,
  },
  nextSession: null,
};

const READY_MATERIAL = {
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
  pageCount: 12,
  segmentCount: 6,
  lowTextPages: [],
};

const PARENT_NON_OWNED_MATERIAL = {
  ...READY_MATERIAL,
  id: OTHER_MATERIAL_VERSION_ID,
  classId: OTHER_CLASS_ID,
  materialId: OTHER_MATERIAL_VERSION_ID,
  title: "Tài liệu phụ huynh tải lên",
};

const DELETED_MATERIAL = {
  ...READY_MATERIAL,
  id: DELETED_MATERIAL_VERSION_ID,
  materialId: DELETED_MATERIAL_VERSION_ID,
  title: "Bản đã xóa cũ",
  state: "DELETED",
};

const CREATED_REQUEST: PrivacyRequest = {
  id: REQUEST_ID,
  scope: "STUDENT",
  subjectId: STUDENT_ID,
  requesterId: PARENT_ACCOUNT,
  state: "BLOCKED_PENDING_PURGE",
  requestedAt: "2026-11-18T10:00:00Z",
  blockedAt: "2026-11-18T10:00:00Z",
  activeDueAt: "2026-11-25T10:00:00Z",
  backupExpiryAt: null,
  revision: 1,
  stores: [
    { store: "DB_CONTENT", state: "RUNNING", lastErrorCode: null },
    { store: "OBJECTS_AND_VERSIONS", state: "PENDING", lastErrorCode: null },
    { store: "SEGMENTS", state: "PENDING", lastErrorCode: null },
    { store: "RETRIEVAL_INDEX", state: "PENDING", lastErrorCode: null },
    { store: "CACHE", state: "SUCCEEDED", lastErrorCode: null },
    { store: "DERIVATIVES", state: "PENDING", lastErrorCode: null },
  ],
  holds: [],
};

const PARTIAL_FAILURE_WITH_HOLD: PrivacyRequest = {
  id: REQUEST_ID,
  scope: "ACCOUNT",
  subjectId: PARENT_ACCOUNT,
  requesterId: PARENT_ACCOUNT,
  state: "PARTIAL_FAILURE",
  requestedAt: "2026-11-18T10:00:00Z",
  blockedAt: "2026-11-18T10:00:00Z",
  activeDueAt: "2026-11-25T10:00:00Z",
  backupExpiryAt: "2026-12-18T10:00:00Z",
  revision: 2,
  stores: [
    { store: "DB_CONTENT", state: "HELD_MINIMAL", lastErrorCode: null },
    { store: "OBJECTS_AND_VERSIONS", state: "FAILED", lastErrorCode: "S3_TIMEOUT" },
    { store: "SEGMENTS", state: "SUCCEEDED", lastErrorCode: null },
    { store: "RETRIEVAL_INDEX", state: "SUCCEEDED", lastErrorCode: null },
    { store: "CACHE", state: "SUCCEEDED", lastErrorCode: null },
    { store: "DERIVATIVES", state: "SUCCEEDED", lastErrorCode: null },
  ],
  holds: [
    {
      id: "hhhhhhhh-hhhh-4hhh-8hhh-hhhhhhhhhhhh",
      requestId: REQUEST_ID,
      minimalScope: "Biên bản buổi học và bằng chứng tranh chấp thanh toán",
      reason: "Vụ việc tranh chấp buổi học đang chờ giải quyết",
      reviewAt: "2026-12-01T10:00:00Z",
      notifiedAt: "2026-11-18T10:05:00Z",
    },
  ],
};

describe("COM04 PrivacyScreen (PARENT)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("U5 shows one student deletion notice and support actions without offering STUDENT deletion", async () => {
    const onSupport = jest.fn();
    server = mockApi({
      "GET /students": () => json(200, { items: [STUDENT, { ...STUDENT, id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", displayName: "Lan Chi" }], nextCursor: null }),
      "GET /me/classes": () => json(200, { items: [ACTIVE_CLASS_ITEM], nextCursor: null }),
      "GET /privacy/requests": () => json(200, { items: [], nextCursor: null }),
    });
    await renderScreen(<PrivacyScreen role="PARENT" onBack={jest.fn()} onSupport={onSupport} />, { session: fakeSession("PARENT") });
    expect(await screen.findByText("Minh An, lớp 8")).toBeOnTheScreen();
    expect(screen.getAllByText("Để xóa hồ sơ con, vui lòng gửi yêu cầu hỗ trợ.")).toHaveLength(1);
    expect(screen.queryByRole("button", { name: "Yêu cầu xóa hồ sơ con ›" })).toBeNull();
    const supportButtons = screen.getAllByRole("button", { name: "Gửi yêu cầu hỗ trợ" });
    expect(supportButtons).toHaveLength(2);
    await fireEvent.press(supportButtons[1]);
    expect(onSupport).toHaveBeenCalledTimes(1);
    expect(server.requests.some((r) => r.method === "POST")).toBe(false);
  });

  it("shows active class warning, preserves password on 422 reauth error, and reuses token & Idempotency-Key across 503 retry", async () => {
    const onOpenRequest = jest.fn();
    let reauthCount = 0;
    let createCount = 0;
    server = mockApi({
      "GET /students": () => json(200, { items: [STUDENT], nextCursor: null }),
      "GET /me/classes": () => json(200, { items: [ACTIVE_CLASS_ITEM], nextCursor: null }),
      "GET /privacy/requests": () => json(200, { items: [CREATED_REQUEST], nextCursor: null }),
      "POST /auth/reauth": () => {
        reauthCount += 1;
        if (reauthCount === 1) {
          return problem(422, "INVALID_CREDENTIALS", "Mật khẩu chưa đúng.", [
            { path: "password", message: "Mật khẩu hiện tại không đúng." },
          ]);
        }
        return json(200, {
          reauthToken: "reauth-token-1",
          expiresAt: "2030-11-18T12:00:00Z",
        });
      },
      "POST /privacy/requests": () => {
        createCount += 1;
        if (createCount === 1) {
          return problem(503, "SERVICE_UNAVAILABLE", "Hệ thống đang bận.");
        }
        return json(202, {
          ...CREATED_REQUEST,
          scope: "ACCOUNT",
          subjectId: PARENT_ACCOUNT,
          id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee",
        });
      },
    });

    await renderScreen(
      <PrivacyScreen role="PARENT" onBack={() => undefined} onOpenRequest={onOpenRequest} />,
      { session: fakeSession("PARENT", { accountId: PARENT_ACCOUNT }) },
    );

    expect(await screen.findByText("Minh An, lớp 8")).toBeOnTheScreen();
    expect(screen.getByText("Có 1 lớp đang hoạt động")).toBeOnTheScreen();
    expect(screen.queryByRole("button", { name: "Yêu cầu xóa hồ sơ con ›" })).toBeNull();
    expect(screen.getByText("Để xóa hồ sơ con, vui lòng gửi yêu cầu hỗ trợ.")).toBeOnTheScreen();
    expect(screen.getByText("Khi xác nhận xóa tài khoản, hệ thống sẽ kết thúc các lớp đang hoạt động, hủy lịch tương lai và thông báo cho phía còn lại.")).toBeOnTheScreen();
    expect(server.requests.some((r) => r.method === "POST")).toBe(false);
    expect(screen.getByText("Tiến độ kho: 1/6 kho đã xóa")).toBeOnTheScreen();

    await fireEvent.press(screen.getByRole("button", { name: "Yêu cầu xóa tài khoản của tôi ›" }));

    expect(
      await screen.findByText(
        "Tài khoản đang có 1 lớp học hoạt động. Khi xác nhận xóa tài khoản, hệ thống sẽ kết thúc các lớp này, hủy lịch tương lai và thông báo cho phía còn lại.",
      ),
    ).toBeOnTheScreen();

    // Local validation blocks empty submit without calling /auth/reauth
    await fireEvent.press(screen.getByRole("button", { name: "Xác nhận yêu cầu xóa" }));
    expect(await screen.findByText(/Nhập mật khẩu hiện tại để xác thực lại\./)).toBeOnTheScreen();
    expect(reauthCount).toBe(0);

    // Wrong password returns 422 field error on password input
    const passwordInput = screen.getByLabelText("Mật khẩu hiện tại để xác thực lại");
    await fireEvent.changeText(passwordInput, "wrongpass");
    await fireEvent.press(screen.getByRole("button", { name: "Xác nhận yêu cầu xóa" }));
    expect(await screen.findByRole("header", { name: "Xác nhận gửi yêu cầu xóa?" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Gửi yêu cầu xóa" }));
    expect(await screen.findByText(/Mật khẩu hiện tại không đúng\./)).toBeOnTheScreen();
    expect(passwordInput).toHaveDisplayValue("wrongpass");

    // Correct password hits 503 on /privacy/requests, then retries reusing reauthToken & Idempotency-Key
    await fireEvent.changeText(passwordInput, "correct-password");
    await fireEvent.press(screen.getByRole("button", { name: "Xác nhận yêu cầu xóa" }));
    expect(await screen.findByRole("button", { name: "Gửi yêu cầu xóa" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Gửi yêu cầu xóa" }));

    expect(await screen.findByText(/Chưa rõ kết quả/)).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));

    await waitFor(() =>
      expect(onOpenRequest).toHaveBeenCalledWith("eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee"),
    );

    const reauthReqs = server.requests.filter((r) => r.url.includes("/auth/reauth"));
    expect(reauthReqs).toHaveLength(2);
    expect(reauthReqs[1].headers.get("Idempotency-Key")).toBeNull();
    expect(await reauthReqs[1].json()).toEqual({
      password: "correct-password",
      purpose: "PRIVACY",
    });

    const privacyPosts = server.requests.filter(
      (r) => r.method === "POST" && r.url.endsWith("/privacy/requests"),
    );
    expect(privacyPosts).toHaveLength(2);
    expect(privacyPosts[1].headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
    expect(privacyPosts[1].headers.get("Idempotency-Key")).toBe(
      privacyPosts[0].headers.get("Idempotency-Key"),
    );
    expect(await privacyPosts[1].json()).toEqual({
      scope: "ACCOUNT",
      subjectId: PARENT_ACCOUNT,
      reauthToken: "reauth-token-1",
    });
  });

  it("shows empty states, handles 403, scales cleanly at 200%, and passes AT14 including modal controls", async () => {
    const scaleSpy = jest.spyOn(PixelRatio, "getFontScale").mockReturnValue(2);
    try {
      server = mockApi({
        "GET /students": () => json(200, { items: [STUDENT], nextCursor: null }),
        "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
        "GET /privacy/requests": () => json(200, { items: [], nextCursor: null }),
      });

      await renderScreen(
        <PrivacyScreen role="PARENT" onBack={() => undefined} onOpenRequest={() => undefined} />,
        { session: fakeSession("PARENT") },
      );

      expect(await screen.findByText("Chưa có lớp đang hoạt động")).toBeOnTheScreen();
      expect(screen.getByText("Bạn chưa gửi yêu cầu xóa dữ liệu nào.")).toBeOnTheScreen();
      assertMobileA11y();

      await fireEvent.press(screen.getByRole("button", { name: "Yêu cầu xóa tài khoản của tôi ›" }));
      expect(await screen.findByLabelText("Mật khẩu hiện tại để xác thực lại")).toBeOnTheScreen();
      assertMobileA11y();
      await fireEvent.press(screen.getByRole("button", { name: "Hiện mật khẩu hiện tại để xác thực lại" }));
      expect(screen.getByRole("button", { name: "Ẩn mật khẩu hiện tại để xác thực lại" })).toBeOnTheScreen();

      server.restore();
      server = mockApi({
        "GET /students": () => json(200, { items: [], nextCursor: null }),
        "GET /me/classes": () => json(200, { items: [], nextCursor: null }),
        "GET /privacy/requests": () => json(200, { items: [], nextCursor: null }),
      });

      await renderScreen(
        <PrivacyScreen role="PARENT" onBack={() => undefined} onOpenRequest={() => undefined} />,
        { session: fakeSession("PARENT") },
      );
      expect(await screen.findByText("Chưa có hồ sơ con nào.")).toBeOnTheScreen();

      server.restore();
      server = mockApi({
        "GET /students": () => problem(403, "FORBIDDEN", "Không có quyền."),
        "GET /me/classes": () => problem(403, "FORBIDDEN", "Không có quyền."),
        "GET /privacy/requests": () => problem(403, "FORBIDDEN", "Không có quyền."),
      });
      await renderScreen(
        <PrivacyScreen role="PARENT" onBack={() => undefined} onOpenRequest={() => undefined} />,
        { session: fakeSession("PARENT") },
      );
      expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    } finally {
      scaleSpy.mockRestore();
    }
  });
});

describe("COM04 PrivacyScreen (TUTOR)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("shows READY materials & grants (ignoring DELETED and 403 non-owned grants), opens material, and warns on derived publications when deleting", async () => {
    const onOpenMaterial = jest.fn();
    const onOpenRequest = jest.fn();
    server = mockApi({
      "GET /me/classes": () =>
        json(200, { items: [ACTIVE_CLASS_ITEM, ENDED_CLASS_ITEM], nextCursor: null }),
      "GET /classes/{classId}/materials": (req) => {
        if (req.url.includes(OTHER_CLASS_ID)) {
          return json(200, { items: [PARENT_NON_OWNED_MATERIAL], nextCursor: null });
        }
        return json(200, { items: [READY_MATERIAL, DELETED_MATERIAL], nextCursor: null });
      },
      "GET /material-versions/{materialVersionId}/grants": (req) => {
        if (req.url.includes(OTHER_MATERIAL_VERSION_ID)) {
          return problem(403, "FORBIDDEN", "Chỉ chủ sở hữu học liệu mới xem được quyền.");
        }
        return json(200, {
          items: [
            {
              id: "g1111111-1111-4111-8111-111111111111",
              materialVersionId: MATERIAL_VERSION_ID,
              audience: "CLASS_MEMBERS",
              accountId: null,
              capability: "READ_DERIVATIVE",
            },
          ],
          nextCursor: null,
        });
      },
      "GET /privacy/requests": () => json(200, { items: [], nextCursor: null }),
      "POST /auth/reauth": () =>
        json(200, { reauthToken: "tutor-reauth", expiresAt: "2030-11-18T12:00:00Z" }),
      "POST /privacy/requests": () =>
        json(202, {
          ...CREATED_REQUEST,
          scope: "MATERIAL_VERSION",
          subjectId: MATERIAL_VERSION_ID,
          requesterId: TUTOR_ACCOUNT,
        }),
    });

    await renderScreen(
      <PrivacyScreen
        role="TUTOR"
        onBack={() => undefined}
        onOpenMaterial={onOpenMaterial}
        onOpenRequest={onOpenRequest}
      />,
      { session: fakeSession("TUTOR", { accountId: TUTOR_ACCOUNT }) },
    );

    expect(await screen.findByText("Đề cương Toán 8 Chương 1")).toBeOnTheScreen();
    expect(screen.queryByText("Bản đã xóa cũ")).toBeNull();
    expect(
      screen.getByText("• Phụ huynh của lớp: Đọc bài soạn công bố · Không tải về"),
    ).toBeOnTheScreen();

    const openButtons = screen.getAllByRole("button", { name: "Mở học liệu ›" });
    await fireEvent.press(openButtons[0]);
    expect(onOpenMaterial).toHaveBeenCalledWith(CLASS_ID, MATERIAL_VERSION_ID);

    const deleteButtons = screen.getAllByRole("button", { name: "Yêu cầu xóa học liệu ›" });
    await fireEvent.press(deleteButtons[0]);

    expect(
      await screen.findByText(
        "Mọi bản soạn đã công bố có dùng nguồn này sẽ bị tạm ẩn ngay với phụ huynh cho tới khi gia sư bỏ nguồn và công bố lại. Bản đã tải về thiết bị bên ngoài trước khi thu hồi hoặc xóa không thể bị máy chủ xóa cưỡng chế.",
      ),
    ).toBeOnTheScreen();

    const tutorPasswordInput = await screen.findByLabelText("Mật khẩu hiện tại để xác thực lại");
    await fireEvent.changeText(tutorPasswordInput, "tutor-secret");
    expect(tutorPasswordInput).toHaveDisplayValue("tutor-secret");
    await fireEvent.press(screen.getByRole("button", { name: "Xác nhận yêu cầu xóa" }));
    expect(await screen.findByRole("button", { name: "Gửi yêu cầu xóa" })).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Gửi yêu cầu xóa" }));

    await waitFor(() => expect(onOpenRequest).toHaveBeenCalledWith(REQUEST_ID));
  });
});

describe("COM04 PrivacyRequestDetailScreen (6 stores, PARTIAL_FAILURE & HELD_MINIMAL)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("displays all 6 store states, failure error code, and dispute PrivacyHold without claiming complete purge (INV-62)", async () => {
    server = mockApi({
      "GET /privacy/requests/{requestId}": () => json(200, PARTIAL_FAILURE_WITH_HOLD),
    });

    await renderScreen(<PrivacyRequestDetailScreen requestId={REQUEST_ID} onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });

    expect(await screen.findByText("Lỗi ở một số kho")).toBeOnTheScreen();
    expect(screen.getByText("6 kho")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Theo dõi yêu cầu xóa" })).toBeOnTheScreen();
    expect(screen.queryByText(REQUEST_ID)).toBeNull();
    expect(screen.queryByText(STUDENT_ID)).toBeNull();
    expect(screen.getByText("Cơ sở dữ liệu nội dung")).toBeOnTheScreen();
    expect(screen.getByText("Kho tệp gốc và phiên bản")).toBeOnTheScreen();
    expect(screen.getByText("Đoạn văn bản đã trích xuất")).toBeOnTheScreen();
    expect(screen.getByText("Chỉ mục tìm kiếm AI")).toBeOnTheScreen();
    expect(screen.getByRole("header", { name: "Theo dõi yêu cầu xóa" })).not.toHaveProp("numberOfLines", 1);
    expect(screen.getByText("Bộ nhớ đệm")).toBeOnTheScreen();
    expect(screen.getByText("Nội dung dẫn xuất và bài soạn")).toBeOnTheScreen();
    expect(screen.getByText("Mã lỗi: S3_TIMEOUT")).toBeOnTheScreen();

    // Dispute hold card
    expect(screen.getByText("Vụ việc tranh chấp buổi học đang chờ giải quyết")).toBeOnTheScreen();
    expect(
      screen.getByText("Biên bản buổi học và bằng chứng tranh chấp thanh toán"),
    ).toBeOnTheScreen();

    // INV-62: must never say deletion completed while partial failure / hold remains
    expect(screen.queryByText(/đã hoàn tất trên mọi kho/)).toBeNull();
    expect(screen.queryByText("Đã đóng hoàn tất")).toBeNull();
  });

  it("blocks non-owner with 403 without leaking request details", async () => {
    server = mockApi({
      "GET /privacy/requests/{requestId}": () =>
        problem(403, "FORBIDDEN", "Bạn không có quyền xem yêu cầu này."),
    });

    await renderScreen(<PrivacyRequestDetailScreen requestId={REQUEST_ID} onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });

    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();
    expect(screen.queryByText("S3_TIMEOUT")).toBeNull();
  });

  it("shows ACTIVE_STORES_PURGED with backupExpiryAt and CLOSED completion state", async () => {
    const purgedRequest: PrivacyRequest = {
      ...CREATED_REQUEST,
      state: "ACTIVE_STORES_PURGED",
      backupExpiryAt: "2026-12-18T10:00:00Z",
      stores: CREATED_REQUEST.stores.map((s) => ({ ...s, state: "SUCCEEDED" })),
    };
    server = mockApi({
      "GET /privacy/requests/{requestId}": () => json(200, purgedRequest),
    });

    await renderScreen(<PrivacyRequestDetailScreen requestId={REQUEST_ID} onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });

    expect(await screen.findByText("Đã xóa kho hoạt động")).toBeOnTheScreen();
    expect(screen.getByText(/Bản sao lưu mã hóa hết hạn lúc/)).toBeOnTheScreen();
    expect(
      screen.getByText(
        "Bản đã tải về thiết bị bên ngoài trước khi thu hồi hoặc xóa không thể bị máy chủ xóa cưỡng chế.",
      ),
    ).toBeOnTheScreen();
    assertMobileA11y();

    const closedRequest: PrivacyRequest = {
      ...purgedRequest,
      state: "CLOSED",
    };
    server.restore();
    let detailCalls = 0;
    server = mockApi({
      "GET /privacy/requests/{requestId}": () => {
        detailCalls += 1;
        if (detailCalls <= 3) return problem(503, "UNAVAILABLE", "Hệ thống đang bận.");
        return json(200, closedRequest);
      },
    });
    await renderScreen(<PrivacyRequestDetailScreen requestId={REQUEST_ID} onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });
    await screen.findByRole("button", { name: "Thử lại" }, { timeout: 10_000 });
    await fireEvent.press(screen.getByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Đã đóng hoàn tất")).toBeOnTheScreen();
    expect(screen.getByText("Yêu cầu xóa dữ liệu đã hoàn tất trên mọi kho và đã đóng.")).toBeOnTheScreen();
    assertMobileA11y();
  }, 20_000);
});
