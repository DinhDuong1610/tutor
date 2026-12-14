// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { Children, isValidElement, Suspense, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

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

const { AdminConsoleNav, defaultAdminHomePath } = await import("@/shared/session/console-nav");
const { default: CasesPage } = await import("@/app/admin/(console)/cases/page");
const { default: CaseDetailPage } = await import("@/app/admin/(console)/cases/[caseId]/page");
const { CasesQueueView, CaseDetailView, GrantRequestDetailView, SupportGrantView } = await import("./views");

const CASE_ID = "11111111-1111-1111-1111-111111111111";
const REPORTER_ID = "22222222-2222-2222-2222-222222222222";
const MATERIAL_VERSION_ID = "33333333-3333-3333-3333-333333333333";
const REQUEST_ID = "44444444-4444-4444-4444-444444444444";
const GRANT_ID = "55555555-5555-5555-5555-555555555555";
const MANAGER_ID = "66666666-6666-6666-6666-666666666666";
const STAFF_ID = "77777777-7777-7777-7777-777777777777";
const OWNER_ID = "88888888-8888-8888-8888-888888888888";
const CLASS_ID = "99999999-9999-9999-9999-999999999999";

function stubApi(
  handler: (url: URL) => Response,
  capabilities: string[] = ["VERIFY", "SUPPORT", "MANAGE_SUPPORT", "AUDIT"],
  accountId: string = MANAGER_ID,
) {
  const fetch = vi.fn(async (request: Request) => {
    const url = new URL(request.url);
    if (url.pathname.endsWith("/admin/session")) {
      return new Response(
        JSON.stringify({
          sessionId: CASE_ID,
          accountId,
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

describe("Admin console navigation and loading shells", () => {
  it("shows navigation links gated by AdminSessionView.capabilities", async () => {
    stubApi(() => json(200, {}), ["VERIFY", "SUPPORT", "CONFIGURE_AI", "PRIVACY", "AUDIT"]);
    const allNav = render(await AdminConsoleNav());
    expect(screen.getByRole("link", { name: "Tổng quan đánh giá" }).getAttribute("href")).toBe("/admin/overview");
    expect(screen.getByRole("link", { name: "Xác minh gia sư" }).getAttribute("href")).toBe("/admin/verifications");
    expect(screen.getByRole("link", { name: "Vụ việc hỗ trợ" }).getAttribute("href")).toBe("/admin/cases");
    expect(screen.getByRole("link", { name: "Hạn chế tài khoản" }).getAttribute("href")).toBe("/admin/accounts");
    expect(screen.getByRole("link", { name: "Cấu hình AI" }).getAttribute("href")).toBe("/admin/ai-policy");
    expect(screen.getByRole("link", { name: "Thu hồi và xóa dữ liệu" }).getAttribute("href")).toBe("/admin/privacy");
    expect(screen.getByRole("link", { name: "Nhật ký kiểm toán" }).getAttribute("href")).toBe("/admin/audit");
    allNav.unmount();

    stubApi(() => json(200, {}), ["SUPPORT"]);
    const supportNav = render(await AdminConsoleNav());
    expect(screen.queryByRole("link", { name: "Xác minh gia sư" })).toBeNull();
    expect(screen.getByRole("link", { name: "Vụ việc hỗ trợ" }).getAttribute("href")).toBe("/admin/cases");
    expect(screen.getByRole("link", { name: "Hạn chế tài khoản" }).getAttribute("href")).toBe("/admin/accounts");
    expect(screen.queryByRole("link", { name: "Cấu hình AI" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Thu hồi và xóa dữ liệu" })).toBeNull();
    expect(screen.queryByRole("link", { name: "Nhật ký kiểm toán" })).toBeNull();
    supportNav.unmount();

    stubApi(() => json(200, {}), ["CONFIGURE_AI"]);
    const aiNav = render(await AdminConsoleNav());
    expect(screen.getByRole("link", { name: "Cấu hình AI" }).getAttribute("href")).toBe("/admin/ai-policy");
    expect(screen.queryByRole("link", { name: "Vụ việc hỗ trợ" })).toBeNull();
    aiNav.unmount();

    stubApi(() => json(200, {}), ["PRIVACY"]);
    const privacyNav = render(await AdminConsoleNav());
    expect(screen.getByRole("link", { name: "Thu hồi và xóa dữ liệu" }).getAttribute("href")).toBe("/admin/privacy");
    expect(screen.queryByRole("link", { name: "Cấu hình AI" })).toBeNull();
    privacyNav.unmount();

    stubApi(() => json(200, {}), ["AUDIT"]);
    render(await AdminConsoleNav());
    expect(screen.getByRole("link", { name: "Tổng quan đánh giá" }).getAttribute("href")).toBe("/admin/overview");
    expect(screen.queryByRole("link", { name: "Vụ việc hỗ trợ" })).toBeNull();
    expect(screen.getByRole("link", { name: "Nhật ký kiểm toán" }).getAttribute("href")).toBe("/admin/audit");
  });

  it("picks defaultAdminHomePath based on the session capabilities", () => {
    expect(defaultAdminHomePath({ capabilities: ["AUDIT"] })).toBe("/admin/audit");
    expect(defaultAdminHomePath({ capabilities: ["CONFIGURE_AI"] })).toBe("/admin/ai-policy");
    expect(defaultAdminHomePath({ capabilities: ["PRIVACY"] })).toBe("/admin/privacy");
    expect(defaultAdminHomePath({ capabilities: ["SUPPORT"] })).toBe("/admin/cases");
    expect(defaultAdminHomePath({ capabilities: ["MANAGE_SUPPORT"] })).toBe("/admin/cases");
    expect(defaultAdminHomePath({ capabilities: ["VERIFY", "SUPPORT", "AUDIT"] })).toBe("/admin/verifications");
  });

  it("renders loading fallbacks in AD06 and AD07 page wrappers", () => {
    const casesTree = CasesPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
    const casesFallback = findSuspenseFallback(casesTree);
    expect(casesFallback).toBeTruthy();
    const r1 = render(casesFallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
    r1.unmount();

    const detailTree = CaseDetailPage({ params: Promise.resolve({ caseId: CASE_ID }), searchParams: Promise.resolve({}) });
    const detailFallback = findSuspenseFallback(detailTree);
    expect(detailFallback).toBeTruthy();
    render(detailFallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });
});

describe("AD06 CasesQueueView", () => {
  it("passes queue, state, and assigneeId to listOwnOrAssignedCases and renders listSupportStaff names", async () => {
    const fetch = stubApi((url) => {
      if (url.pathname === "/api/v1/admin/support-staff") {
        return json(200, {
          items: [
            { accountId: MANAGER_ID, displayName: "Lê Minh Điều Phối" },
            { accountId: STAFF_ID, displayName: "Trần Thị Hỗ Trợ" },
          ],
          nextCursor: null,
        });
      }
      return json(200, {
        items: [
          {
            id: CASE_ID,
            reporterId: REPORTER_ID,
            relatedClassId: CLASS_ID,
            assigneeId: STAFF_ID,
            state: "NEW",
            category: "CLASS",
            description: "Buổi học chưa hiển thị đúng giờ.",
            revision: 1,
            createdAt: "2026-12-13T04:00:00Z",
            updatedAt: "2026-12-13T04:10:00Z",
            resolution: null,
          },
        ],
        nextCursor: "cursor-next",
      });
    });

    render(await CasesQueueView({ queueParam: "ALL", stateParam: "NEW", assigneeIdParam: STAFF_ID }));

    const casesCall = fetch.mock.calls.find(([req]) => new URL(req.url).pathname === "/api/v1/support/cases");
    expect(casesCall).toBeTruthy();
    const casesUrl = new URL(casesCall![0].url);
    expect(casesUrl.searchParams.get("queue")).toBe("ALL");
    expect(casesUrl.searchParams.get("state")).toBe("NEW");
    expect(casesUrl.searchParams.get("assigneeId")).toBe(STAFF_ID);

    expect(screen.getByText("11111111")).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Trần Thị Hỗ Trợ (77777777)" })).toBeTruthy();
    expect(screen.getByLabelText("Lọc theo người xử lý")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở vụ việc 11111111" }).getAttribute("href")).toBe(`/admin/cases/${CASE_ID}`);
    expect(screen.getByRole("link", { name: "Xem thêm" }).getAttribute("href")).toBe(
      `/admin/cases?queue=ALL&state=NEW&assigneeId=${STAFF_ID}&cursor=cursor-next`,
    );
  });

  it("defaults queue to ASSIGNED_TO_ME for SUPPORT without MANAGE_SUPPORT and skips listSupportStaff", async () => {
    const fetch = stubApi(
      () => json(200, { items: [], nextCursor: null }),
      ["SUPPORT"],
      STAFF_ID,
    );

    render(await CasesQueueView({}));

    const paths = fetch.mock.calls.map(([req]) => new URL(req.url).pathname);
    expect(paths).not.toContain("/api/v1/admin/support-staff");
    const casesCall = fetch.mock.calls.find(([req]) => new URL(req.url).pathname === "/api/v1/support/cases");
    expect(new URL(casesCall![0].url).searchParams.get("queue")).toBe("ASSIGNED_TO_ME");
    expect(screen.queryByRole("link", { name: "Chưa phân công" })).toBeNull();
    expect(screen.getByText("Chưa có vụ việc hỗ trợ nào được giao cho bạn.")).toBeTruthy();
  });

  it("renders error, rate-limited, and forbidden states cleanly", async () => {
    stubApi(
      () =>
        json(403, {
          type: "urn:tutorbridge:problem:ACCESS_DENIED",
          title: "Cấm",
          status: 403,
          code: "ACCESS_DENIED",
          detail: "Cấm",
          traceId: "0".repeat(32),
        }),
      ["SUPPORT"],
    );
    const forbidden = render(await CasesQueueView({}));
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
    forbidden.unmount();

    stubApi(
      () =>
        json(500, {
          type: "urn:tutorbridge:problem:INTERNAL_ERROR",
          title: "Lỗi",
          status: 500,
          code: "INTERNAL_ERROR",
          detail: "Lỗi",
          traceId: "0".repeat(32),
        }),
      ["SUPPORT"],
    );
    render(await CasesQueueView({}));
    expect(screen.getByText("Không tải được dữ liệu. Kiểm tra kết nối rồi tải lại trang.")).toBeTruthy();
  });

  it("translates uppercase category codes and rejects invalid assignee query without raw field names", async () => {
    stubApi((url) => {
      if (url.pathname === "/api/v1/admin/support-staff") {
        return json(200, {
          items: [{ accountId: STAFF_ID, displayName: "Trần Thị Hỗ Trợ" }],
          nextCursor: null,
        });
      }
      return json(200, {
        items: [
          {
            id: CASE_ID,
            reporterId: REPORTER_ID,
            category: "CLASS",
            state: "IN_PROGRESS",
            assigneeId: null,
            relatedClassId: null,
            description: "Cần hỗ trợ điều phối lịch lớp.",
            createdAt: "2026-12-13T04:00:00Z",
            revision: 1,
          },
        ],
        nextCursor: null,
      });
    });

    render(await CasesQueueView({ assigneeIdParam: "invalid-uuid" }));
    expect(screen.getByText("Mã người xử lý trên đường dẫn chưa đúng định dạng UUID.")).toBeTruthy();
    expect(screen.queryByText(/\(assigneeId\)/)).toBeNull();
    expect(screen.getByRole("cell", { name: "Lớp học" })).toBeTruthy();
    expect(screen.queryByRole("cell", { name: "CLASS" })).toBeNull();
  });
});

describe("AD07 CaseDetailView and Grant views", () => {
  it("renders case details, staff selector, messages, listCaseGrantRequests, AD05 and AD10 links", async () => {
    const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    stubApi((url) => {
      if (url.pathname === `/api/v1/support/cases/${CASE_ID}`) {
        return json(
          200,
          {
            id: CASE_ID,
            reporterId: REPORTER_ID,
            relatedClassId: CLASS_ID,
            assigneeId: STAFF_ID,
            state: "IN_PROGRESS",
            category: "MATERIAL",
            description: "Cần đối chiếu tệp gốc bài giảng Toán 8.",
            revision: 2,
            createdAt: "2026-12-13T04:00:00Z",
            updatedAt: "2026-12-13T04:20:00Z",
            resolution: null,
          },
          { ETag: '"2"' },
        );
      }
      if (url.pathname === `/api/v1/support/cases/${CASE_ID}/grant-requests`) {
        return json(200, {
          items: [
            {
              request: {
                id: REQUEST_ID,
                caseId: CASE_ID,
                materialVersionId: MATERIAL_VERSION_ID,
                requesterId: STAFF_ID,
                purpose: "Kiểm tra công thức trang 3.",
                state: "APPROVED",
                requestedUntil: futureIso,
                revision: 2,
              },
              grant: {
                id: GRANT_ID,
                requestId: REQUEST_ID,
                granteeId: STAFF_ID,
                approvedBy: OWNER_ID,
                capability: "VIEW_ORIGINAL",
                expiresAt: futureIso,
                revokedAt: null,
                revision: 1,
              },
            },
          ],
          nextCursor: null,
        });
      }
      if (url.pathname === "/api/v1/admin/support-staff") {
        return json(200, {
          items: [
            { accountId: MANAGER_ID, displayName: "Lê Minh Điều Phối" },
            { accountId: STAFF_ID, displayName: "Trần Thị Hỗ Trợ" },
          ],
          nextCursor: null,
        });
      }
      return json(200, { items: [], nextCursor: null });
    });

    render(await CaseDetailView({ caseId: CASE_ID }));

    expect(screen.getByRole("heading", { name: "Xử lý vụ việc 11111111" })).toBeTruthy();
    expect(screen.getByText("Cần đối chiếu tệp gốc bài giảng Toán 8.")).toBeTruthy();
    expect(screen.getByText(CLASS_ID)).toBeTruthy();
    expect(screen.getAllByText("Trần Thị Hỗ Trợ (77777777)")[0].tagName).toBe("DD");
    expect(screen.getByRole("link", { name: "Xem nhật ký kiểm toán vụ việc" }).getAttribute("href")).toBe(
      `/admin/audit?objectId=${CASE_ID}`,
    );
    expect(screen.getByRole("link", { name: /Xem \/ hạn chế tài khoản người báo/ }).getAttribute("href")).toBe(
      `/admin/accounts/${REPORTER_ID}?caseId=${CASE_ID}`,
    );
    expect(screen.getByRole("link", { name: /Xem \/ hạn chế chủ nguồn/ }).getAttribute("href")).toBe(
      `/admin/accounts/${OWNER_ID}?caseId=${CASE_ID}`,
    );
    expect(screen.getByRole("link", { name: "Tra cứu thành viên lớp để xem hạn chế" }).getAttribute("href")).toBe(
      `/admin/accounts?caseId=${CASE_ID}`,
    );

    // Grant list backed by listCaseGrantRequests
    expect(screen.getByText("Yêu cầu 44444444")).toBeTruthy();
    expect(screen.getByText("Quyền tạm 55555555")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem tài liệu gốc" }).getAttribute("href")).toBe(
      `/admin/support-grants/${GRANT_ID}/original`,
    );
    expect(screen.queryByText(/VIEW_ORIGINAL|\(AD05\)|\(MANAGE_SUPPORT\)/)).toBeNull();
    expect(screen.getByText(/được giao cho người xử lý khác/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Quản lý / thu hồi quyền tạm" }).getAttribute("href")).toBe(
      `/admin/support-grants/${GRANT_ID}`,
    );

    expect(screen.getByLabelText("Người xử lý hỗ trợ")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Phân công vụ việc" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Cập nhật trạng thái" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gửi phản hồi" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Gửi yêu cầu quyền tạm" })).toBeTruthy();
  });

  it("renders not-found and forbidden states on AD07", async () => {
    stubApi(() =>
      json(404, {
        type: "urn:tutorbridge:problem:NOT_FOUND",
        title: "Không thấy",
        status: 404,
        code: "NOT_FOUND",
        detail: "Không thấy",
        traceId: "0".repeat(32),
      }),
    );
    const notFound = render(await CaseDetailView({ caseId: CASE_ID }));
    expect(screen.getByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeTruthy();
    notFound.unmount();

    stubApi(() =>
      json(403, {
        type: "urn:tutorbridge:problem:ACCESS_DENIED",
        title: "Cấm",
        status: 403,
        code: "ACCESS_DENIED",
        detail: "Cấm",
        traceId: "0".repeat(32),
      }),
    );
    render(await CaseDetailView({ caseId: CASE_ID }));
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
  });

  it("renders GrantRequestDetailView and SupportGrantView using getSupportGrant with ETag", async () => {
    const until = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    stubApi((url) => {
      if (url.pathname === `/api/v1/support/grants/${GRANT_ID}`) {
        return json(
          200,
          {
            id: GRANT_ID,
            requestId: REQUEST_ID,
            granteeId: STAFF_ID,
            approvedBy: OWNER_ID,
            capability: "VIEW_ORIGINAL",
            expiresAt: until,
            revokedAt: null,
            revision: 1,
          },
          { ETag: '"1"' },
        );
      }
      return json(
        200,
        {
          id: REQUEST_ID,
          caseId: CASE_ID,
          materialVersionId: MATERIAL_VERSION_ID,
          requesterId: REPORTER_ID,
          purpose: "Kiểm tra công thức.",
          state: "PENDING",
          requestedUntil: until,
          revision: 1,
        },
        { ETag: '"1"' },
      );
    });

    const reqView = render(await GrantRequestDetailView({ grantRequestId: REQUEST_ID }));
    expect(screen.getByRole("heading", { name: "Yêu cầu quyền tạm 44444444" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Chấp thuận quyền tạm" })).toBeTruthy();
    reqView.unmount();

    const grantView = render(await SupportGrantView({ grantId: GRANT_ID }));
    expect(screen.getByRole("heading", { name: "Quyền tạm 55555555" })).toBeTruthy();
    expect(screen.getByText("Đang hiệu lực")).toBeTruthy();
    expect(screen.getByText("Xem tài liệu gốc (tối đa 24 giờ, chỉ xem tại chỗ)")).toBeTruthy();
    expect(screen.getByText(/Chỉ người được cấp quyền tạm mới mở xem trực tiếp/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem tài liệu gốc" }).getAttribute("href")).toBe(
      `/admin/support-grants/${GRANT_ID}/original`,
    );
    expect(screen.queryByText(/VIEW_ORIGINAL/)).toBeNull();
    // ETag comes from GET /support/grants/{grantId}, so no manual ETag input is shown.
    expect(screen.queryByLabelText("ETag phiên bản quyền tạm (If-Match)")).toBeNull();
    expect(screen.getByRole("button", { name: "Thu hồi quyền tạm" })).toBeTruthy();
    grantView.unmount();
  });

  it("blocks original view and revoke form when getSupportGrant is already revoked or missing ETag", async () => {
    const until = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
    stubApi(() =>
      json(
        200,
        {
          id: GRANT_ID,
          requestId: REQUEST_ID,
          granteeId: STAFF_ID,
          approvedBy: OWNER_ID,
          capability: "VIEW_ORIGINAL",
          expiresAt: until,
          revokedAt: "2026-12-13T04:30:00Z",
          revision: 2,
        },
        { ETag: '"2"' },
      ),
    );

    const revoked = render(await SupportGrantView({ grantId: GRANT_ID }));
    expect(screen.getByText("Đã thu hồi")).toBeTruthy();
    expect(screen.queryByRole("link", { name: "Xem tài liệu gốc" })).toBeNull();
    expect(screen.queryByRole("button", { name: "Thu hồi quyền tạm" })).toBeNull();
    revoked.unmount();

    stubApi(() =>
      json(200, {
        id: GRANT_ID,
        requestId: REQUEST_ID,
        granteeId: STAFF_ID,
        approvedBy: OWNER_ID,
        capability: "VIEW_ORIGINAL",
        expiresAt: until,
        revokedAt: null,
        revision: 1,
      }),
    );
    render(await SupportGrantView({ grantId: GRANT_ID }));
    expect(screen.getByText("Không tải được dữ liệu. Kiểm tra kết nối rồi tải lại trang.")).toBeTruthy();
  });
});
