// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { Children, cloneElement, isValidElement, Suspense, type ReactElement, type ReactNode } from "react";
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

const { default: VerificationsPage } = await import("@/app/admin/(console)/verifications/page");
const { default: VerificationPage } = await import("@/app/admin/(console)/verifications/[verificationId]/page");

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const VERIFICATION_ID = "22222222-2222-2222-2222-222222222222";
const VERSION_ID = "33333333-3333-3333-3333-333333333333";
const EVIDENCE_ID = "44444444-4444-4444-4444-444444444444";

function stubVerificationsApi(handler: (url: URL) => Response, capabilities: string[] = ["VERIFY"]) {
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

const AsyncFnConstructor = (async () => {}).constructor;

async function resolveTree(node: ReactNode): Promise<ReactNode> {
  if (Array.isArray(node)) {
    return Promise.all(node.map(resolveTree));
  }
  if (!isValidElement(node)) {
    return node;
  }
  const props = node.props as { children?: ReactNode };
  if (
    typeof node.type === "function" &&
    (node.type === VerificationsPage ||
      node.type === VerificationPage ||
      node.type instanceof AsyncFnConstructor)
  ) {
    const rendered = await (node.type as (p: unknown) => ReactNode | Promise<ReactNode>)(props);
    return resolveTree(rendered);
  }
  if (node.type === Suspense) {
    return resolveTree(props.children);
  }
  if (props.children !== undefined) {
    const resolvedChildren = await resolveTree(props.children);
    return cloneElement(node, undefined, ...(Array.isArray(resolvedChildren) ? resolvedChildren : [resolvedChildren]));
  }
  return node;
}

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

describe("AD03 VerificationsPage and AD04 VerificationPage", () => {
  it("renders accessible loading fallbacks keeping h1 and role=status", () => {
    const queueFallback = findSuspenseFallback(
      VerificationsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }),
    );
    expect(queueFallback).toBeTruthy();
    const q = render(
      <>
        <h1>Xác minh gia sư</h1>
        {queueFallback as ReactElement}
      </>,
    );
    expect(screen.getByRole("status").textContent).toBe("Đang tải…");
    q.unmount();

    const detailFallback = findSuspenseFallback(
      VerificationPage({ params: Promise.resolve({ verificationId: VERIFICATION_ID }), searchParams: Promise.resolve({}) }),
    );
    expect(detailFallback).toBeTruthy();
    render(detailFallback as ReactElement);
    expect(screen.getByRole("heading", { level: 1, name: "Thẩm định hồ sơ" })).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Đang tải…");
  });

  it("renders AD03 queue with accessible row links, pagination, empty and error states", async () => {
    stubVerificationsApi(() =>
      json(200, {
        items: [
          {
            id: VERIFICATION_ID,
            profileVersionId: VERSION_ID,
            profileVersion: 1,
            tutorDisplayName: "Nguyễn Thị Lan",
            scope: "MATH8_ALGEBRA",
            status: "PENDING",
            reason: null,
            submittedAt: "2026-12-13T04:00:00Z",
            superseded: false,
          },
          {
            id: "55555555-5555-5555-5555-555555555555",
            profileVersionId: "66666666-6666-6666-6666-666666666666",
            profileVersion: 2,
            tutorDisplayName: "Trần Minh",
            scope: "Toán 8, đại số",
            status: "VERIFIED",
            reason: "Đủ bằng cấp.",
            submittedAt: "2026-12-12T04:00:00Z",
            superseded: false,
          },
        ],
        nextCursor: "verif-cur-2",
      }),
    );

    const queueTree = await resolveTree(
      VerificationsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ status: "all" }) }),
    );
    const { container } = render(queueTree as ReactElement);

    assertHeadingOrder(container);
    assertAccessibleControls(container);
    expect(screen.getAllByText("Toán 8, đại số").length).toBe(2);
    expect(screen.queryByText("MATH8_ALGEBRA")).toBeNull();
    expect(screen.queryByRole("columnheader", { name: "Mã phiên bản hồ sơ" })).toBeNull();
    expect(screen.queryByText("33333333")).toBeNull();
    expect(screen.getByRole("heading", { level: 1, name: "Xác minh gia sư" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Mở hồ sơ 33333333" }).getAttribute("href")).toBe(
      `/admin/verifications/${VERIFICATION_ID}`,
    );
    expect(screen.getByRole("link", { name: "Xem hồ sơ 66666666" }).getAttribute("href")).toBe(
      "/admin/verifications/55555555-5555-5555-5555-555555555555",
    );
    expect(screen.getByRole("link", { name: "Xem thêm" }).getAttribute("href")).toBe(
      "/admin/verifications?status=all&cursor=verif-cur-2",
    );
    cleanup();

    // Filtered empty state shows "Xem tất cả" action
    stubVerificationsApi(() => json(200, { items: [], nextCursor: null }));
    const emptyFiltered = await resolveTree(
      VerificationsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({ status: "VERIFIED" }) }),
    );
    render(emptyFiltered as ReactElement);
    expect(screen.getByText("Không có hồ sơ nào được giao cho bạn.")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem tất cả" }).getAttribute("href")).toBe("/admin/verifications?status=all");
    cleanup();

    // 403 error state
    stubVerificationsApi(() =>
      json(403, {
        type: "urn:tutorbridge:problem:ACCESS_DENIED",
        title: "Cấm.",
        status: 403,
        code: "ACCESS_DENIED",
        detail: "Thiếu VERIFY.",
        traceId: "0".repeat(32),
      }),
    );
    const forbiddenTree = await resolveTree(
      VerificationsPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }),
    );
    render(forbiddenTree as ReactElement);
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
  });

  it.each(["MATH8_ALGEBRA", "Toán 8, đại số"])("AC-UC03-02 / K5: renders AD04 with a Vietnamese scope for %s, accessible evidence and result states", async (scope) => {
    stubVerificationsApi(() =>
      json(
        200,
        {
          verification: {
            id: VERIFICATION_ID,
            profileVersionId: VERSION_ID,
            profileVersion: 2,
            tutorDisplayName: "Nguyễn Thị Lan",
            scope,
            status: "PENDING",
            reason: null,
            submittedAt: "2026-12-13T04:00:00Z",
            superseded: false,
          },
          profile: {
            subject: "MATH8_ALGEBRA",
            experienceMonths: 24,
            rateVnd60: 250000,
            description: "Gia sư Toán lớp 8.",
          },
          evidence: [{ id: EVIDENCE_ID, mediaType: "application/pdf", sizeBytes: 512000 }],
        },
        { ETag: '"2"' },
      ),
    );

    const detailTree = await resolveTree(
      VerificationPage({ params: Promise.resolve({ verificationId: VERIFICATION_ID }), searchParams: Promise.resolve({}) }),
    );
    const { container } = render(detailTree as ReactElement);

    assertHeadingOrder(container);
    assertAccessibleControls(container);
    expect((screen.getByRole("textbox", { name: "Phạm vi đã kiểm" }) as HTMLInputElement).value).toBe("Toán 8, đại số");
    expect(screen.getByRole("heading", { level: 1, name: "Thẩm định hồ sơ Nguyễn Thị Lan" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Tải về minh chứng 1 (PDF)" }).getAttribute("href")).toBe(
      `/admin/verifications/${VERIFICATION_ID}/evidence/${EVIDENCE_ID}?n=1&type=pdf`,
    );
    cleanup();

    // Empty evidence + read-only result state
    stubVerificationsApi(() =>
      json(
        200,
        {
          verification: {
            id: VERIFICATION_ID,
            profileVersionId: VERSION_ID,
            profileVersion: 2,
            tutorDisplayName: null,
            scope: "MATH8_ALGEBRA",
            status: "VERIFIED",
            reason: "Đủ minh chứng.",
            submittedAt: "2026-12-13T04:00:00Z",
            decidedAt: "2026-12-13T05:00:00Z",
            superseded: false,
          },
          profile: {
            subject: "MATH8_ALGEBRA",
            experienceMonths: 24,
            rateVnd60: 250000,
            description: "Gia sư Toán lớp 8.",
          },
          evidence: [],
        },
        { ETag: '"3"' },
      ),
    );
    const emptyEvidenceTree = await resolveTree(
      VerificationPage({ params: Promise.resolve({ verificationId: VERIFICATION_ID }), searchParams: Promise.resolve({}) }),
    );
    const { container: c2 } = render(emptyEvidenceTree as ReactElement);
    assertHeadingOrder(c2);
    expect(screen.getByText("Hồ sơ này không có minh chứng.")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 2, name: "Kết quả đã ghi" })).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1, name: "Thẩm định hồ sơ" })).toBeTruthy();
    expect(screen.getByText("Đã xác minh, phạm vi Toán 8, đại số.")).toBeTruthy();
    expect(c2.textContent).not.toContain("MATH8_ALGEBRA");
    cleanup();

    // 404 error state
    stubVerificationsApi(() =>
      json(404, {
        type: "urn:tutorbridge:problem:NOT_FOUND",
        title: "Không thấy.",
        status: 404,
        code: "NOT_FOUND",
        detail: "Không thấy.",
        traceId: "0".repeat(32),
      }),
    );
    const notFoundTree = await resolveTree(
      VerificationPage({ params: Promise.resolve({ verificationId: VERIFICATION_ID }), searchParams: Promise.resolve({}) }),
    );
    render(notFoundTree as ReactElement);
    expect(screen.getByText("Không tìm thấy nội dung này. Có thể nó đã bị xóa hoặc bạn không có quyền xem.")).toBeTruthy();
  });
});
