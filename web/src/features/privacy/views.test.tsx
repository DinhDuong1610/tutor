// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { Children, isValidElement, Suspense, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAccessibleControls, assertHeadingOrder } from "@/shared/test/a11y";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "tb_session" ? { name, value: "t".repeat(43) } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

const { default: PrivacyRequestsPage } = await import("@/app/admin/(console)/privacy/page");
const { default: PrivacyRequestDetailPage } = await import("@/app/admin/(console)/privacy/[requestId]/page");
const { PrivacyQueueView, PrivacyRequestDetailView } = await import("./views");

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const REQUEST_ID = "22222222-2222-2222-2222-222222222222";
const REQUESTER_ID = "33333333-3333-3333-3333-333333333333";
const SUBJECT_ID = "44444444-4444-4444-4444-444444444444";
const HOLD_ID = "55555555-5555-5555-5555-555555555555";
const HOLD_ID_OVERDUE = "66666666-6666-6666-6666-666666666666";
const HOLD_ID_RELEASED = "77777777-7777-7777-7777-777777777777";

function stubPrivacyApi(handler: (url: URL) => Response, capabilities: string[] = ["PRIVACY", "AUDIT"]) {
  const fetch = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/admin/session")) {
      return new Response(
        JSON.stringify({
          sessionId: ADMIN_ID,
          accountId: ADMIN_ID,
          capabilities,
          role: "ADMIN",
          mfaVerifiedAt: "2026-12-13T01:00:00Z",
          idleExpiresAt: "2026-12-13T01:30:00Z",
          absoluteExpiresAt: "2026-12-13T13:00:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return handler(url);
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const json = (status: number, body: unknown, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status < 400 ? "application/json" : "application/problem+json", ...headers },
  });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

function findSuspenseFallback(node: ReactNode): ReactNode | null {
  if (!isValidElement(node)) return null;
  if (node.type === Suspense) {
    return (node.props as { fallback?: ReactNode }).fallback ?? null;
  }
  const children = (node.props as { children?: ReactNode }).children;
  for (const child of Children.toArray(children)) {
    const found = findSuspenseFallback(child);
    if (found) return found;
  }
  return null;
}

const SAMPLE_REQUEST = {
  id: REQUEST_ID,
  requesterId: REQUESTER_ID,
  scope: "MATERIAL_VERSION",
  subjectId: SUBJECT_ID,
  holds: [
    {
      id: HOLD_ID,
      requestId: REQUEST_ID,
      minimalScope: "Chỉ giữ biên bản đối soát",
      reason: "Đang xử lý tranh chấp lớp L1",
      reviewAt: "2026-12-27T05:00:00Z",
      notifiedAt: "2026-12-13T05:00:00Z",
    },
  ],
  state: "PARTIAL_FAILURE",
  requestedAt: "2026-12-13T04:00:00Z",
  blockedAt: "2026-12-13T04:00:05Z",
  activeDueAt: "2026-12-20T04:00:00Z",
  backupExpiryAt: null,
  stores: [
    { store: "DB_CONTENT", state: "SUCCEEDED", lastErrorCode: null },
    { store: "OBJECTS_AND_VERSIONS", state: "SUCCEEDED", lastErrorCode: null },
    { store: "SEGMENTS", state: "SUCCEEDED", lastErrorCode: null },
    { store: "RETRIEVAL_INDEX", state: "FAILED", lastErrorCode: "VECTOR_TIMEOUT" },
    { store: "CACHE", state: "HELD_MINIMAL", lastErrorCode: null },
    { store: "DERIVATIVES", state: "PENDING", lastErrorCode: null },
  ],
  revision: 3,
};

describe("AD09 PrivacyQueueView & PrivacyRequestDetailView", () => {
  it("renders loading fallbacks in AD09 page wrappers", () => {
    const queueFallback = findSuspenseFallback(
      PrivacyRequestsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }),
    );
    expect(queueFallback).toBeTruthy();
    const r1 = render(queueFallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
    r1.unmount();

    const detailFallback = findSuspenseFallback(
      PrivacyRequestDetailPage({ params: Promise.resolve({ requestId: REQUEST_ID }), searchParams: Promise.resolve({}) }),
    );
    expect(detailFallback).toBeTruthy();
    render(detailFallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });

  it("forwards state and scope filters to listPrivacyRequests without 'assigned' wording", async () => {
    const fetch = stubPrivacyApi(() => json(200, { items: [SAMPLE_REQUEST], nextCursor: "priv-cur-2" }));

    render(await PrivacyQueueView({ stateParam: "PARTIAL_FAILURE", scopeParam: "MATERIAL_VERSION" }));

    const url = new URL(fetch.mock.calls[1][0].url);
    expect(url.pathname).toBe("/api/v1/privacy/requests");
    expect(url.searchParams.get("state")).toBe("PARTIAL_FAILURE");
    expect(url.searchParams.get("scope")).toBe("MATERIAL_VERSION");
    expect(url.searchParams.get("limit")).toBe("50");

    expect(screen.getByText("22222222")).toBeTruthy();
    expect(screen.getByText("3/6 kho đã xóa")).toBeTruthy();
    expect(screen.getByText("1 kho lỗi")).toBeTruthy();
    expect(screen.getByText("1 giữ tối thiểu")).toBeTruthy();
    expect(screen.getByText("Chưa ấn định")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở yêu cầu xóa 22222222" }).getAttribute("href")).toBe(
      `/admin/privacy/${REQUEST_ID}`,
    );
    expect(screen.getByRole("link", { name: "Xem thêm" }).getAttribute("href")).toBe(
      "/admin/privacy?state=PARTIAL_FAILURE&scope=MATERIAL_VERSION&cursor=priv-cur-2",
    );
    expect(screen.queryByText(/được giao/)).toBeNull();
  });

  it("renders all 6 stores, holds, retry form, and hold form in PrivacyRequestDetailView", async () => {
    stubPrivacyApi(() => json(200, SAMPLE_REQUEST, { ETag: '"3"' }));

    render(await PrivacyRequestDetailView({ requestId: REQUEST_ID }));

    expect(screen.getByRole("heading", { name: "Xử lý yêu cầu xóa 22222222" })).toBeTruthy();
    expect(screen.getByText("Cơ sở dữ liệu nội dung")).toBeTruthy();
    expect(screen.getByText("Kho tệp và phiên bản")).toBeTruthy();
    expect(screen.getByText("Đoạn nguồn trích xuất")).toBeTruthy();
    expect(screen.getByText("Chỉ mục truy xuất và embedding")).toBeTruthy();
    expect(screen.getByText("Bộ nhớ đệm")).toBeTruthy();
    expect(screen.getByText("Dẫn xuất và bài soạn")).toBeTruthy();
    expect(screen.getByText("VECTOR_TIMEOUT")).toBeTruthy();
    expect(screen.getByText(/Chỉ giữ biên bản đối soát/)).toBeTruthy();
    expect(screen.getByRole("button", { name: "Thử lại các kho đang lỗi" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Đặt giữ tối thiểu và thông báo" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem nhật ký kiểm toán yêu cầu" }).getAttribute("href")).toBe(
      `/admin/audit?objectId=${REQUEST_ID}`,
    );
    cleanup();

    stubPrivacyApi(() => json(200, { ...SAMPLE_REQUEST, stores: [] }, { ETag: '"4"' }));
    render(await PrivacyRequestDetailView({ requestId: REQUEST_ID }));
    expect(screen.getByText("Chưa có thông tin tiến độ kho lưu trữ.")).toBeTruthy();
  });

  it("handles empty, 403, 404, 429, missing ETag, invalid UUID, and 401 redirect", async () => {
    stubPrivacyApi(() => json(200, { items: [], nextCursor: null }));
    const emptyUnfiltered = render(await PrivacyQueueView({}));
    expect(screen.getByText("Chưa có yêu cầu thu hồi hoặc xóa dữ liệu nào.")).toBeTruthy();
    emptyUnfiltered.unmount();

    const emptyFiltered = render(await PrivacyQueueView({ stateParam: "CLOSED" }));
    expect(screen.getByText("Không có yêu cầu thu hồi hoặc xóa dữ liệu nào khớp bộ lọc hiện tại.")).toBeTruthy();
    emptyFiltered.unmount();

    stubPrivacyApi(
      () =>
        json(403, {
          type: "urn:tutorbridge:problem:ACCESS_DENIED",
          title: "Cấm.",
          status: 403,
          code: "ACCESS_DENIED",
          detail: "Thiếu PRIVACY.",
          traceId: "0".repeat(32),
        }),
      ["SUPPORT"],
    );
    const forbidden = render(await PrivacyQueueView({}));
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
    forbidden.unmount();

    stubPrivacyApi(() =>
      json(404, {
        type: "urn:tutorbridge:problem:NOT_FOUND",
        title: "Không thấy.",
        status: 404,
        code: "NOT_FOUND",
        detail: "Không thấy.",
        traceId: "0".repeat(32),
      }),
    );
    const notFound = render(await PrivacyRequestDetailView({ requestId: REQUEST_ID }));
    expect(screen.getByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeTruthy();
    notFound.unmount();

    // Missing ETag must fail cleanly
    stubPrivacyApi(() => json(200, SAMPLE_REQUEST));
    const noEtag = render(await PrivacyRequestDetailView({ requestId: REQUEST_ID }));
    expect(screen.getByText("Không tải được dữ liệu. Kiểm tra kết nối rồi tải lại trang.")).toBeTruthy();
    noEtag.unmount();

    const fetchInvalid = stubPrivacyApi(() => json(200, SAMPLE_REQUEST));
    const invalidId = render(await PrivacyRequestDetailView({ requestId: "bad-uuid" }));
    expect(screen.getByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeTruthy();
    expect(fetchInvalid).toHaveBeenCalledTimes(1);
    invalidId.unmount();

    stubPrivacyApi(() =>
      json(401, {
        type: "urn:tutorbridge:problem:AUTHENTICATION_REQUIRED",
        title: "Hết phiên.",
        status: 401,
        code: "AUTHENTICATION_REQUIRED",
        detail: "Hết phiên.",
        traceId: "0".repeat(32),
      }),
    );
    await expect(PrivacyQueueView({})).rejects.toThrow("REDIRECT /admin/session-expired");
  });

  it("displays review dates, 'Quá hạn rà lại', releasedAt without button, and gates 'Giải phóng' to PRIVACY", async () => {
    const futureReview = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000).toISOString();
    const pastReview = "2026-12-10T03:00:00Z";
    const releasedAt = "2026-12-14T02:15:00Z";

    const overdueRequest = {
      ...SAMPLE_REQUEST,
      holds: [
        {
          id: HOLD_ID,
          requestId: REQUEST_ID,
          minimalScope: "Giữ hạn còn hiệu lực",
          reason: "Đang xử lý.",
          reviewAt: futureReview,
          notifiedAt: "2026-12-13T05:00:00Z",
          releasedAt: null,
        },
        {
          id: HOLD_ID_OVERDUE,
          requestId: REQUEST_ID,
          minimalScope: "Giữ đã quá hạn rà lại",
          reason: "Cần rà soát lại ngay.",
          reviewAt: pastReview,
          notifiedAt: "2026-12-01T05:00:00Z",
          releasedAt: null,
        },
        {
          id: HOLD_ID_RELEASED,
          requestId: REQUEST_ID,
          minimalScope: "Giữ đã giải phóng",
          reason: "Đã xong.",
          reviewAt: pastReview,
          notifiedAt: "2026-12-01T05:00:00Z",
          releasedAt,
        },
      ],
    };

    stubPrivacyApi(() => json(200, { items: [overdueRequest], nextCursor: null }), ["PRIVACY"]);
    const queueView = render(await PrivacyQueueView({}));
    expect(screen.getByText("Quá hạn rà lại")).toBeTruthy();
    queueView.unmount();

    stubPrivacyApi(() => json(200, overdueRequest, { ETag: '"5"' }), ["PRIVACY"]);
    const detailPrivacy = render(await PrivacyRequestDetailView({ requestId: REQUEST_ID }));
    assertHeadingOrder(detailPrivacy.container);
    assertAccessibleControls(detailPrivacy.container);

    expect(screen.getByText("Đang giữ tối thiểu")).toBeTruthy();
    expect(screen.getByText("Quá hạn rà lại")).toBeTruthy();
    expect(screen.getByText("Đã giải phóng")).toBeTruthy();
    expect(
      screen.getByText(
        "Có quyết định giữ tối thiểu đã quá hạn rà lại. Dữ liệu vẫn được giữ nguyên cho tới khi nhân sự phụ trách quyền riêng tư giải phóng hoặc đặt quyết định giữ tối thiểu mới.",
      ),
    ).toBeTruthy();
    expect(screen.getAllByText("Ngày rà lại")).toHaveLength(3);
    expect(screen.getByText("Thời điểm giải phóng")).toBeTruthy();
    expect(screen.getByText("09:15 14/12/2026")).toBeTruthy();
    // Only the two unreleased holds have "Giải phóng" button; the released hold has none.
    expect(screen.getAllByRole("button", { name: "Giải phóng" })).toHaveLength(2);
    expect(screen.queryByText(/DB_CONTENT|RETRIEVAL_INDEX|\(CLOSED\)|\(PRIVACY\)|\(FAILED\)|Mã kho/)).toBeNull();
    detailPrivacy.unmount();

    // Non-PRIVACY admin (e.g. requester viewing detail without PRIVACY capability) cannot see interactive privacy forms.
    stubPrivacyApi(() => json(200, overdueRequest, { ETag: '"5"' }), ["AUDIT"]);
    render(await PrivacyRequestDetailView({ requestId: REQUEST_ID }));
    expect(screen.getByText("Quá hạn rà lại")).toBeTruthy();
    expect(screen.getByText("09:15 14/12/2026")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Giải phóng" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thử lại các kho đang lỗi" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Đặt giữ tối thiểu và thông báo" })).toBeNull();
    expect(
      screen.getByText(/Chỉ nhân sự phụ trách quyền riêng tư mới có quyền thử lại kho lỗi/),
    ).toBeTruthy();
  });
});
