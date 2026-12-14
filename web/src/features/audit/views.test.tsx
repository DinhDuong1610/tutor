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
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

const { default: AuditPage } = await import("@/app/admin/(console)/audit/page");
const { AuditLogView } = await import("./views");

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const RECORD_ID = "22222222-2222-2222-2222-222222222222";
const OBJECT_ID = "33333333-3333-3333-3333-333333333333";

function stubAuditApi(handler: (url: URL) => Response, capabilities: string[] = ["AUDIT"]) {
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

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": status < 400 ? "application/json" : "application/problem+json" },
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

describe("AD10 AuditLogView", () => {
  it("renders loading fallback in AuditPage", () => {
    const tree = AuditPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
    const fallback = findSuspenseFallback(tree);
    expect(fallback).toBeTruthy();
    render(fallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });

  it("forwards all filter parameters to listAuditEvents and renders reason and objectVersion", async () => {
    const fetch = stubAuditApi(() =>
      json(200, {
        items: [
          {
            id: RECORD_ID,
            actorId: ADMIN_ID,
            eventType: "ACCOUNT_LOCKED",
            objectType: "ACCOUNT",
            objectId: OBJECT_ID,
            objectVersion: "3",
            reason: "Nghi ngờ chia sẻ thông tin trái phép trong vụ việc.",
            outcome: "SUCCEEDED",
            traceId: "trace-abcdef-9876543210",
            createdAt: "2026-12-13T04:15:00Z",
          },
          {
            id: "44444444-4444-4444-4444-444444444444",
            actorId: null,
            eventType: "SUPPORT_GRANT_EXPIRED",
            objectType: "SUPPORT_GRANT",
            objectId: OBJECT_ID,
            objectVersion: null,
            reason: null,
            outcome: "DENIED",
            traceId: "trace-system-01",
            createdAt: "2026-12-13T03:00:00Z",
          },
        ],
        nextCursor: "audit-cur-2",
      }),
    );

    render(
      await AuditLogView({
        searchParams: {
          actorId: ADMIN_ID,
          objectId: OBJECT_ID,
          objectType: "ACCOUNT",
          eventType: "ACCOUNT_LOCKED",
          traceId: "trace-abcdef-9876543210",
          from: "2026-12-13T00:00:00Z",
          to: "2026-12-13T10:00:00Z",
          cursor: "audit-cur-1",
        },
      }),
    );

    const auditUrl = new URL(fetch.mock.calls[1][0].url);
    expect(auditUrl.pathname).toBe("/api/v1/admin/audit");
    expect(auditUrl.searchParams.get("actorId")).toBe(ADMIN_ID);
    expect(auditUrl.searchParams.get("objectId")).toBe(OBJECT_ID);
    expect(auditUrl.searchParams.get("objectType")).toBe("ACCOUNT");
    expect(auditUrl.searchParams.get("eventType")).toBe("ACCOUNT_LOCKED");
    expect(auditUrl.searchParams.get("traceId")).toBe("trace-abcdef-9876543210");
    expect(auditUrl.searchParams.get("from")).toBe("2026-12-13T00:00:00.000Z");
    expect(auditUrl.searchParams.get("to")).toBe("2026-12-13T10:00:00.000Z");
    expect(auditUrl.searchParams.get("cursor")).toBe("audit-cur-1");
    expect(auditUrl.searchParams.get("limit")).toBe("50");

    expect(screen.getByText("11:15 13/12/2026")).toBeTruthy();
    expect(screen.getByTitle(ADMIN_ID).textContent).toBe("11111111…");
    expect(screen.getByRole("button", { name: `Sao chép người thực hiện ${ADMIN_ID}` })).toBeTruthy();
    expect(screen.getAllByTitle(OBJECT_ID)).toHaveLength(2);
    expect(screen.getByRole("columnheader", { name: "Lý do" }).className).toContain("min-w-64");
    expect(screen.getByText("Hệ thống")).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Khóa tài khoản" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Tài khoản" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Hết hạn quyền tạm đọc học liệu" })).toBeTruthy();
    expect(screen.getByRole("cell", { name: "Quyền truy cập tạm" })).toBeTruthy();
    expect(screen.queryByText(/^(ACCOUNT_LOCKED|ACCOUNT|SUPPORT_GRANT_EXPIRED|SUPPORT_GRANT)$/)).toBeNull();
    expect(screen.getByText("Nghi ngờ chia sẻ thông tin trái phép trong vụ việc.")).toBeTruthy();
    expect(screen.getByText("3")).toBeTruthy();
    expect(screen.getByText("Thành công")).toBeTruthy();
    expect(screen.getByText("Bị từ chối")).toBeTruthy();
    expect(screen.getByTitle("trace-abcdef-9876543210").textContent).toBe("trace-ab…");
    expect(screen.getByRole("button", { name: "Sao chép mã truy vết trace-abcdef-9876543210" })).toBeTruthy();
    expect(screen.getByText("Đang hiện 2 bản ghi.")).toBeTruthy();
    const nextHref = screen.getByRole("link", { name: "Xem thêm" }).getAttribute("href");
    expect(nextHref).toContain("cursor=audit-cur-2");
    expect(nextHref).toContain(`objectId=${OBJECT_ID}`);
  });

  it.each([undefined, null, ""])("AD10 hides absent metadata columns (%s) while keeping long labels readable", async (missing) => {
    stubAuditApi(() => json(200, {
      items: [{
        id: RECORD_ID, actorId: null, eventType: "SUPPORT_ORIGINAL_READ",
        objectType: "SUPPORT_GRANT", objectId: OBJECT_ID,
        objectVersion: missing, reason: missing, outcome: "READ",
        traceId: "trace-long-label", createdAt: "2026-12-13T04:15:00Z",
      }], nextCursor: null,
    }));
    render(await AuditLogView({ searchParams: {} }));
    expect(screen.queryByRole("columnheader", { name: "Phiên bản" })).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Lý do" })).toBeNull();
    expect(screen.getAllByRole("columnheader")).toHaveLength(7);
    expect(screen.getAllByRole("cell")).toHaveLength(7);
    expect(screen.getByRole("cell", { name: "Mở xem tài liệu gốc theo quyền tạm" }).className).toContain("whitespace-nowrap");
    expect(screen.getByRole("cell", { name: "Đã đọc" }).className).toContain("whitespace-nowrap");
    expect(screen.getByRole("table").parentElement?.className).toContain("overflow-x-auto");
  });

  it.each([
    { objectVersion: "4", reason: null, shown: "Phiên bản", hidden: "Lý do", value: "4" },
    { objectVersion: null, reason: "Đối chiếu vụ việc.", shown: "Lý do", hidden: "Phiên bản", value: "Đối chiếu vụ việc." },
  ])("AD10 preserves $shown independently when other metadata is absent", async ({ objectVersion, reason, shown, hidden, value }) => {
    stubAuditApi(() => json(200, {
      items: [{
        id: RECORD_ID, actorId: null, eventType: "ACCOUNT_LOCKED", objectType: "ACCOUNT",
        objectId: OBJECT_ID, objectVersion, reason, outcome: "SUCCEEDED",
        traceId: "trace-metadata", createdAt: "2026-12-13T04:15:00Z",
      }], nextCursor: null,
    }));
    render(await AuditLogView({ searchParams: {} }));
    expect(screen.getByRole("columnheader", { name: shown })).toBeTruthy();
    expect(screen.queryByRole("columnheader", { name: hidden })).toBeNull();
    expect(screen.getByRole("cell", { name: value })).toBeTruthy();
    expect(screen.getAllByRole("cell")).toHaveLength(8);
  });

  it("renders empty states, forbidden (403 without AUDIT), 429, 500, and invalid query warnings", async () => {
    stubAuditApi(() => json(200, { items: [], nextCursor: null }));
    const emptyUnfiltered = render(await AuditLogView({ searchParams: {} }));
    expect(screen.getByText("Chưa có bản ghi kiểm toán nào.")).toBeTruthy();
    emptyUnfiltered.unmount();

    const emptyFiltered = render(await AuditLogView({ searchParams: { objectId: OBJECT_ID } }));
    expect(screen.getByText("Không có bản ghi kiểm toán nào khớp bộ lọc.")).toBeTruthy();
    emptyFiltered.unmount();

    stubAuditApi(
      () =>
        json(403, {
          type: "urn:tutorbridge:problem:ACCESS_DENIED",
          title: "Không có quyền AUDIT.",
          status: 403,
          code: "ACCESS_DENIED",
          detail: "Thiếu quyền AUDIT.",
          traceId: "0".repeat(32),
        }),
      ["SUPPORT"],
    );
    const forbidden = render(await AuditLogView({ searchParams: {} }));
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
    forbidden.unmount();

    stubAuditApi(() =>
      json(429, {
        type: "urn:tutorbridge:problem:RATE_LIMITED",
        title: "Quá nhanh.",
        status: 429,
        code: "RATE_LIMITED",
        detail: "Quá nhanh.",
        traceId: "0".repeat(32),
      }),
    );
    const rateLimited = render(await AuditLogView({ searchParams: {} }));
    expect(screen.getByText("Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi tải lại trang.")).toBeTruthy();
    rateLimited.unmount();

    stubAuditApi(() =>
      json(500, {
        type: "urn:tutorbridge:problem:INTERNAL_ERROR",
        title: "Lỗi.",
        status: 500,
        code: "INTERNAL_ERROR",
        detail: "Lỗi.",
        traceId: "0".repeat(32),
      }),
    );
    const errorView = render(await AuditLogView({ searchParams: {} }));
    expect(screen.getByText("Không tải được dữ liệu. Kiểm tra kết nối rồi tải lại trang.")).toBeTruthy();
    errorView.unmount();

    const fetchInvalid = stubAuditApi(() => json(200, { items: [], nextCursor: null }));
    render(await AuditLogView({ searchParams: { objectId: "not-a-uuid" } }));
    expect(screen.getByText("Mã đối tượng chưa đúng định dạng UUID.")).toBeTruthy();
    expect(screen.queryByText(/\(objectId\)|\(actorId\)|\(eventType\)|\(objectType\)|\(traceId\)/)).toBeNull();
    expect(fetchInvalid).toHaveBeenCalledTimes(1); // Only /admin/session, never called /admin/audit
  });

  it("redirects to session-expired on 401", async () => {
    stubAuditApi(() =>
      json(401, {
        type: "urn:tutorbridge:problem:AUTHENTICATION_REQUIRED",
        title: "Hết phiên.",
        status: 401,
        code: "AUTHENTICATION_REQUIRED",
        detail: "Hết phiên.",
        traceId: "0".repeat(32),
      }),
    );
    await expect(AuditLogView({ searchParams: {} })).rejects.toThrow("REDIRECT /admin/session-expired");
  });
});
