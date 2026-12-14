import { act, fireEvent, screen } from "@testing-library/react-native";
import { assertMobileA11y } from "@/shared/test/a11y";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { renderScreen } from "@/shared/test/renderScreen";
import { fakeSession } from "@/shared/test/session";
import type { SupportCase, SupportGrantRequestView } from "../labels";
import { SupportListScreen } from "./SupportListScreen";

const CASE_1: SupportCase = {
  id: "11111111-1111-4111-8111-111111111111",
  reporterId: "00000000-0000-4000-8000-0000000000a1",
  relatedClassId: "3e0f7c61-5d84-4dba-8d76-903c3f5e2143",
  assigneeId: null,
  state: "NEW",
  category: "Học liệu sai nội dung",
  description: "Tài liệu buổi 2 có phần đáp án bị lệch câu.",
  revision: 1,
  createdAt: "2026-11-18T10:00:00Z",
  updatedAt: "2026-11-18T10:00:00Z",
  resolution: null,
};

const CASE_2: SupportCase = {
  ...CASE_1,
  id: "22222222-2222-4222-8222-222222222222",
  state: "IN_PROGRESS",
  category: "Tranh chấp buổi học",
  description: "Cần đối chiếu nhật ký buổi học tuần trước.",
  updatedAt: "2026-11-18T11:30:00Z",
};

const CASE_3: SupportCase = {
  ...CASE_1,
  id: "33333333-3333-4333-8333-333333333333",
  state: "WAITING_INFO",
  category: "Tài khoản và quyền dữ liệu",
  description: "Vui lòng bổ sung mã lớp gặp sự cố.",
};

const CASE_4: SupportCase = {
  ...CASE_1,
  id: "44444444-4444-4444-8444-444444444444",
  state: "RESOLVED",
  category: "Học liệu sai nội dung",
  description: "Đã cập nhật lại tài liệu.",
  resolution: "Đã yêu cầu gia sư cập nhật phiên bản học liệu mới.",
};

const CASE_5: SupportCase = {
  ...CASE_1,
  id: "55555555-5555-4555-8555-555555555555",
  state: "CLOSED",
  category: "Khác",
  description: "Vụ việc đã hoàn tất xử lý.",
  resolution: "Đã đóng theo xác nhận của hai bên.",
};

const GRANT_REQUEST_VIEW: SupportGrantRequestView = {
  request: {
    id: "99999999-9999-4999-8999-999999999999",
    caseId: CASE_1.id,
    materialVersionId: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    requesterId: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
    purpose: "Kiểm tra nội dung trang 2 theo khiếu nại của phụ huynh.",
    state: "PENDING",
    requestedUntil: "2026-11-20T10:00:00Z",
    revision: 1,
  },
  grant: null,
};

describe("SupportListScreen (COM02)", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("renders all 5 case states, navigates to detail/create, filters states, and never promises SLA", async () => {
    const onCreateCase = jest.fn();
    const onOpenCase = jest.fn();
    server = mockApi({
      "GET /support/cases": () =>
        json(200, { items: [CASE_1, CASE_2, CASE_3, CASE_4, CASE_5], nextCursor: null }),
    });

    await renderScreen(
      <SupportListScreen
        role="PARENT"
        onBack={() => undefined}
        onCreateCase={onCreateCase}
        onOpenCase={onOpenCase}
      />,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("Mới")).toBeOnTheScreen();
    expect(screen.getByText("Đang xử lý")).toBeOnTheScreen();
    expect(screen.getByText("Chờ bạn bổ sung")).toBeOnTheScreen();
    expect(screen.getByText("Đã giải quyết")).toBeOnTheScreen();
    expect(screen.getByText("Đã đóng")).toBeOnTheScreen();
    expect(screen.getByText(/Kết quả: Đã yêu cầu gia sư cập nhật phiên bản học liệu mới\./)).toBeOnTheScreen();
    expect(screen.queryByText(/Phản hồi trong/i)).toBeNull();

    // Filter to "Đã xong" (RESOLVED + CLOSED only)
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Đã xong" })));
    expect(screen.queryByText("Mới")).toBeNull();
    expect(screen.getByText("Đã giải quyết")).toBeOnTheScreen();
    expect(screen.getByText("Đã đóng")).toBeOnTheScreen();

    // Filter to "Đang mở" (NEW + IN_PROGRESS + WAITING_INFO)
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Đang mở" })));
    expect(screen.getByText("Mới")).toBeOnTheScreen();
    expect(screen.queryByText(CASE_1.id)).toBeNull();
    expect(screen.queryByText(`Mã #${CASE_1.id.slice(0, 8)}`)).toBeNull();
    expect(screen.queryByText("Đã đóng")).toBeNull();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: /^Học liệu sai nội dung, Mới,/ })));
    expect(onOpenCase).toHaveBeenCalledWith(CASE_1.id);

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Tạo yêu cầu hỗ trợ ›" })));
    expect(onCreateCase).toHaveBeenCalledTimes(1);
    expect(server.unexpected).toEqual([]);
  });

  it("paginates with cursor ('Xem thêm') even when the current filter has no match on page 1", async () => {
    let pageCalls = 0;
    server = mockApi({
      "GET /support/cases": (req) => {
        pageCalls += 1;
        const cursor = new URL(req.url).searchParams.get("cursor");
        if (!cursor) {
          return json(200, { items: [CASE_4], nextCursor: "cursor-page-2" });
        }
        return json(200, { items: [CASE_3], nextCursor: null });
      },
    });

    await renderScreen(
      <SupportListScreen role="PARENT" onBack={() => undefined} onCreateCase={() => undefined} />,
      { session: fakeSession("PARENT") },
    );

    expect(await screen.findByText("Đã giải quyết")).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Đang mở" })));
    expect(screen.getByText("Không có yêu cầu nào ở trạng thái đang chọn.")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Xem thêm" })).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem thêm" })));
    expect(await screen.findByText("Chờ bạn bổ sung")).toBeOnTheScreen();
    expect(pageCalls).toBe(2);
    expect(screen.queryByRole("button", { name: "Xem thêm" })).toBeNull();
  });

  it("shows empty notice while keeping 'Tạo yêu cầu hỗ trợ ›' button accessible", async () => {
    const onCreateCase = jest.fn();
    server = mockApi({
      "GET /support/cases": () => json(200, { items: [], nextCursor: null }),
    });

    await renderScreen(
      <SupportListScreen role="PARENT" onBack={() => undefined} onCreateCase={onCreateCase} />,
      { session: fakeSession("PARENT") },
    );

    expect(
      await screen.findByText(
        "Bạn chưa có yêu cầu hỗ trợ nào. Nếu gặp sự cố về lớp học, lịch học hoặc quyền dữ liệu, hãy tạo yêu cầu để đội ngũ hỗ trợ tiếp nhận.",
      ),
    ).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Tạo yêu cầu hỗ trợ ›" })));
    expect(onCreateCase).toHaveBeenCalledTimes(1);
  });

  it("shows pending grant requests tab for tutor and navigates to grant request approval", async () => {
    const onOpenGrantRequest = jest.fn();
    server = mockApi({
      "GET /support/cases": () => json(200, { items: [], nextCursor: null }),
      "GET /support/grant-requests": () => json(200, { items: [GRANT_REQUEST_VIEW], nextCursor: null }),
    });

    await renderScreen(
      <SupportListScreen
        role="TUTOR"
        onBack={() => undefined}
        onOpenGrantRequest={onOpenGrantRequest}
      />,
      { session: fakeSession("TUTOR") },
    );

    expect(
      await screen.findByText("Bạn có 1 yêu cầu quyền tạm xem học liệu đang chờ duyệt."),
    ).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Xem yêu cầu ›" })));
    expect(await screen.findByText("Chỉ xem bản gốc")).toBeOnTheScreen();
    expect(screen.getByText(GRANT_REQUEST_VIEW.request.purpose)).toBeOnTheScreen();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: /Yêu cầu quyền tạm,/ })));
    expect(onOpenGrantRequest).toHaveBeenCalledWith(GRANT_REQUEST_VIEW.request.id);
    expect(server.unexpected).toEqual([]);
  });

  it("handles loading, 5xx retry, 403, 429, and stale data on refresh", async () => {
    let attempts = 0;
    server = mockApi({
      "GET /support/cases": () => {
        attempts += 1;
        // Initial read retries twice automatically before surfacing error; 4th succeeds; 5th+ fail on refresh.
        if (attempts <= 3 || attempts >= 5) return problem(503, "SERVICE_BUSY", "Hệ thống đang bận.");
        return json(200, { items: [CASE_1], nextCursor: null });
      },
    });

    const { queryClient } = await renderScreen(
      <SupportListScreen role="PARENT" onBack={() => undefined} />,
      { session: fakeSession("PARENT") },
    );

    expect(
      await screen.findByText(
        "Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.",
        {},
        { timeout: 10_000 },
      ),
    ).toBeOnTheScreen();
    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Thử lại" })));
    expect(await screen.findByText("Mới")).toBeOnTheScreen();

    await act(async () => queryClient.refetchQueries({ queryKey: ["support", "cases"] }));
    expect(
      await screen.findByText(
        "Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó.",
        {},
        { timeout: 10_000 },
      ),
    ).toBeOnTheScreen();
    expect(screen.getByText("Mới")).toBeOnTheScreen();
  }, 20_000);

  it("shows 403 and 429 states without leaking data", async () => {
    server = mockApi({
      "GET /support/cases": () => problem(403, "FORBIDDEN", "Không có quyền."),
    });
    await renderScreen(<SupportListScreen role="PARENT" onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });
    expect(await screen.findByText("Bạn không còn quyền xem nội dung này.")).toBeOnTheScreen();

    server.restore();
    server = mockApi({
      "GET /support/cases": () => problem(429, "RATE_LIMITED", "Quá nhanh."),
    });
    await renderScreen(<SupportListScreen role="PARENT" onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });
    expect(
      await screen.findByText("Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại."),
    ).toBeOnTheScreen();
  });

  it("wraps 2000-char worst-case text and 100-char categories cleanly", async () => {
    const longCategory = "PhanLoaiKhongKhoangTrang".repeat(4);
    const longDescription = "Nội dung sự cố chi tiết. ".repeat(80);
    server = mockApi({
      "GET /support/cases": () =>
        json(200, {
          items: [{ ...CASE_1, category: longCategory, description: longDescription }],
          nextCursor: null,
        }),
    });

    await renderScreen(<SupportListScreen role="PARENT" onBack={() => undefined} />, {
      session: fakeSession("PARENT"),
    });

    expect(await screen.findByText(longCategory)).toBeOnTheScreen();
    const desc = screen.getByText(longDescription);
    expect(desc.props.numberOfLines).toBe(3);
    expect(screen.getByRole("button", { name: "Tạo yêu cầu hỗ trợ ›" })).toBeOnTheScreen();
    assertMobileA11y();
  });

  it("shows empty notice and 5xx retry on grants tab while passing AT14", async () => {
    let grantAttempts = 0;
    server = mockApi({
      "GET /support/cases": () => json(200, { items: [], nextCursor: null }),
      "GET /support/grant-requests": () => {
        grantAttempts += 1;
        if (grantAttempts <= 3) {
          return problem(503, "UNAVAILABLE", "Hệ thống đang bận.");
        }
        return json(200, { items: [], nextCursor: null });
      },
    });

    await renderScreen(<SupportListScreen role="TUTOR" onBack={() => undefined} />, {
      session: fakeSession("TUTOR"),
    });

    await act(async () => fireEvent.press(screen.getByRole("tab", { name: "Yêu cầu quyền học liệu" })));
    expect(
      await screen.findByText("Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại.", {}, { timeout: 10_000 }),
    ).toBeOnTheScreen();
    assertMobileA11y();

    await act(async () => fireEvent.press(screen.getByRole("button", { name: "Thử lại" })));
    expect(
      await screen.findByText("Chưa có yêu cầu quyền tạm xem học liệu nào đang chờ bạn duyệt."),
    ).toBeOnTheScreen();
    assertMobileA11y();
  }, 20_000);
});
