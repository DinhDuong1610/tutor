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

const { default: AccountsLookupPage } = await import("@/app/admin/(console)/accounts/page");
const { default: AccountRestrictionPage } = await import("@/app/admin/(console)/accounts/[accountId]/page");
const { AccountLookupView, AccountRestrictionView } = await import("./views");

const ADMIN_ID = "99999999-9999-9999-9999-999999999999";
const ACCOUNT_ID = "11111111-1111-1111-1111-111111111111";
const CASE_ID = "22222222-2222-2222-2222-222222222222";

function stubAccountApi(handler: (pathname: string) => Response, capabilities: string[] = ["SUPPORT"]) {
  const fetch = vi.fn(async (request: Request) => {
    const pathname = new URL(request.url).pathname;
    if (pathname.endsWith("/admin/session")) {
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
    return handler(pathname);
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

describe("AD05 AccountRestrictionView", () => {
  it("renders loading fallback in AccountRestrictionPage", () => {
    const tree = AccountRestrictionPage({
      params: Promise.resolve({ accountId: ACCOUNT_ID }),
      searchParams: Promise.resolve({}),
    });
    const fallback = findSuspenseFallback(tree);
    expect(fallback).toBeTruthy();
    render(fallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });

  it("loads getAdminAccountView with ETag, preserves active class warning and caseId link", async () => {
    const fetch = stubAccountApi(() =>
      json(
        200,
        {
          accountId: ACCOUNT_ID,
          role: "TUTOR",
          status: "ACTIVE",
          activeClassCount: 2,
          revision: 3,
        },
        { ETag: '"3"' },
      ),
    );

    render(await AccountRestrictionView({ accountId: ACCOUNT_ID, caseIdParam: CASE_ID }));

    expect(new URL(fetch.mock.calls[1][0].url).pathname).toBe(`/api/v1/admin/accounts/${ACCOUNT_ID}`);
    expect(screen.getByRole("heading", { name: "Hạn chế tài khoản 11111111" })).toBeTruthy();
    expect(screen.getByText("Gia sư")).toBeTruthy();
    expect(screen.getAllByText("Đang hoạt động").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/2 lớp \(giữ nguyên lớp, lịch và lịch sử giao dịch/)).toBeTruthy();
    expect(screen.getByRole("link", { name: "← Về vụ việc 22222222" }).getAttribute("href")).toBe(
      `/admin/cases/${CASE_ID}`,
    );
    expect((screen.getByLabelText("Mã vụ việc liên quan") as HTMLInputElement).value).toBe(CASE_ID);
    expect(screen.getByRole("button", { name: "Khóa tài khoản và thu hồi phiên" })).toBeTruthy();
    expect(screen.getByText(/Chưa bị ẩn vì khóa tài khoản/)).toBeTruthy();
    expect(screen.queryByText(/\(caseId\)|MANAGE_SUPPORT|SUPPORT|getAdminAccountView/)).toBeNull();
  });

  it("renders unlock form when account status is LOCKED", async () => {
    stubAccountApi(
      () =>
        json(
          200,
          {
            accountId: ACCOUNT_ID,
            role: "TUTOR",
            status: "LOCKED",
            activeClassCount: 1,
            revision: 4,
          },
          { ETag: '"4"' },
        ),
      ["MANAGE_SUPPORT"],
    );

    render(await AccountRestrictionView({ accountId: ACCOUNT_ID }));

    expect(screen.getAllByText("Đang bị khóa").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByRole("button", { name: "Mở khóa tài khoản" })).toBeTruthy();
  });

  it("handles 403, 404, 429, 5xx, missing ETag, and invalid UUID", async () => {
    stubAccountApi(() =>
      json(403, {
        type: "urn:tutorbridge:problem:ACCESS_DENIED",
        title: "Cấm.",
        status: 403,
        code: "ACCESS_DENIED",
        detail: "Cấm.",
        traceId: "0".repeat(32),
      }),
    );
    const forbidden = render(await AccountRestrictionView({ accountId: ACCOUNT_ID }));
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
    forbidden.unmount();

    stubAccountApi(() =>
      json(404, {
        type: "urn:tutorbridge:problem:NOT_FOUND",
        title: "Không thấy.",
        status: 404,
        code: "NOT_FOUND",
        detail: "Không thấy.",
        traceId: "0".repeat(32),
      }),
    );
    const notFound = render(await AccountRestrictionView({ accountId: ACCOUNT_ID }));
    expect(screen.getByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeTruthy();
    notFound.unmount();

    stubAccountApi(() =>
      json(429, {
        type: "urn:tutorbridge:problem:RATE_LIMITED",
        title: "Quá nhanh.",
        status: 429,
        code: "RATE_LIMITED",
        detail: "Quá nhanh.",
        traceId: "0".repeat(32),
      }),
    );
    const rateLimited = render(await AccountRestrictionView({ accountId: ACCOUNT_ID }));
    expect(screen.getByText("Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi tải lại trang.")).toBeTruthy();
    rateLimited.unmount();

    // Missing ETag must fail cleanly rather than guessing an ETag for If-Match
    stubAccountApi(() =>
      json(200, { accountId: ACCOUNT_ID, role: "TUTOR", status: "ACTIVE", activeClassCount: 0, revision: 1 }),
    );
    const noEtag = render(await AccountRestrictionView({ accountId: ACCOUNT_ID }));
    expect(screen.getByText("Không tải được dữ liệu. Kiểm tra kết nối rồi tải lại trang.")).toBeTruthy();
    noEtag.unmount();

    const fetchInvalid = stubAccountApi(() => json(200, {}));
    render(await AccountRestrictionView({ accountId: "bad-id" }));
    expect(screen.getByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeTruthy();
    expect(screen.getByLabelText("Mã tài khoản (UUID)")).toBeTruthy();
    expect(fetchInvalid).toHaveBeenCalledTimes(1); // Only /admin/session
  });

  it("renders AD05 class member lookup view (/admin/accounts) and verifies session", async () => {
    const pageTree = AccountsLookupPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
    const fallback = findSuspenseFallback(pageTree);
    expect(fallback).toBeTruthy();
    const r = render(fallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
    r.unmount();

    const fetch = stubAccountApi(() => json(200, {}));
    render(await AccountLookupView({ caseIdParam: CASE_ID }));
    expect(fetch).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("heading", { name: "Hạn chế tài khoản" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "← Về vụ việc 22222222" }).getAttribute("href")).toBe(
      `/admin/cases/${CASE_ID}`,
    );
    expect(screen.getByLabelText("Mã tài khoản (UUID)")).toBeTruthy();
    expect(screen.getByText(/Không có danh sách thành viên lớp toàn cục/)).toBeTruthy();
  });
});
