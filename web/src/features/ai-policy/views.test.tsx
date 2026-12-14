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

const { default: AiPolicyPage } = await import("@/app/admin/(console)/ai-policy/page");
const { AiPolicyView } = await import("./views");

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";

function stubAiPolicyApi(handler: () => Response, capabilities: string[] = ["CONFIGURE_AI", "AUDIT"]) {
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
    return handler();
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

describe("AD08 AiPolicyView", () => {
  it("renders loading fallback in AiPolicyPage", () => {
    const tree = AiPolicyPage();
    const fallback = findSuspenseFallback(tree);
    expect(fallback).toBeTruthy();
    render(fallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });

  it("loads getAiPolicy with ETag, displays spentVnd per policy version and minimum-1 limits without secret keys", async () => {
    const fetch = stubAiPolicyApi(() =>
      json(
        200,
        {
          version: "policy-2026-12-v2",
          enabled: true,
          provider: "openai",
          model: "gpt-5-mini",
          moneyCapVnd: 5000000,
          spentVnd: 1250000,
          queuedJobs: 3,
          runningJobs: 2,
          classDayLimit: 5,
          tutorDayLimit: 20,
          queueLimit: 20,
          timeoutSeconds: 120,
        },
        { ETag: '"2"' },
      ),
    );

    render(await AiPolicyView());

    expect(new URL(fetch.mock.calls[1][0].url).pathname).toBe("/api/v1/admin/ai-policy");
    expect(screen.getByRole("heading", { name: "Cấu hình AI và hạn mức" })).toBeTruthy();
    expect(screen.getByText("Đang bật")).toBeTruthy();
    expect(screen.getByText("policy-2026-12-v2")).toBeTruthy();
    expect(screen.getByText("5.000.000 ₫")).toBeTruthy();
    expect(screen.getByText(/1\.250\.000 ₫.*phiên bản chính sách/)).toBeTruthy();
    expect(screen.getByText("3.750.000 ₫")).toBeTruthy();
    expect(screen.getByText("Đang chạy: 2 · Đang chờ: 3")).toBeTruthy();
    expect(screen.getByText("5 lượt")).toBeTruthy();
    expect(screen.getByText("20 lượt")).toBeTruthy();
    expect(screen.getByText("20 tác vụ")).toBeTruthy();
    expect(screen.getByText("120 giây")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Xem nhật ký thay đổi cấu hình AI" }).getAttribute("href")).toBe(
      "/admin/audit?objectType=AI_POLICY",
    );
    expect(screen.getByRole("button", { name: "Tắt AI ngay" })).toBeTruthy();
  });

  it("shows disabled warning when UNCONFIGURED and handles 403/429/5xx/missing ETag/401", async () => {
    stubAiPolicyApi(() =>
      json(
        200,
        {
          version: "UNCONFIGURED",
          enabled: false,
          provider: null,
          model: null,
          moneyCapVnd: null,
          spentVnd: 0,
          queuedJobs: 0,
          runningJobs: 0,
          classDayLimit: 5,
          tutorDayLimit: 20,
          queueLimit: 20,
          timeoutSeconds: 120,
        },
        { ETag: '"1"' },
      ),
    );
    const unconfigured = render(await AiPolicyView());
    expect(screen.getByText("Đang tắt")).toBeTruthy();
    expect(screen.getAllByText("Chưa có phiên bản cấu hình").length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(/Hệ thống chưa có cấu hình AI ban đầu/)).toBeTruthy();
    expect(
      screen.getByText(/AI đang tắt \(giao diện soạn bài của gia sư hiển thị 'AI tạm không dùng được'\)/),
    ).toBeTruthy();
    expect(screen.queryByText(/GS08|spentVnd|UNCONFIGURED/)).toBeNull();
    unconfigured.unmount();

    stubAiPolicyApi(
      () =>
        json(403, {
          type: "urn:tutorbridge:problem:ACCESS_DENIED",
          title: "Cấm.",
          status: 403,
          code: "ACCESS_DENIED",
          detail: "Thiếu CONFIGURE_AI.",
          traceId: "0".repeat(32),
        }),
      ["SUPPORT"],
    );
    const forbidden = render(await AiPolicyView());
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
    forbidden.unmount();

    stubAiPolicyApi(() =>
      json(429, {
        type: "urn:tutorbridge:problem:RATE_LIMITED",
        title: "Quá nhanh.",
        status: 429,
        code: "RATE_LIMITED",
        detail: "Quá nhanh.",
        traceId: "0".repeat(32),
      }),
    );
    const limited = render(await AiPolicyView());
    expect(screen.getByText("Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi tải lại trang.")).toBeTruthy();
    limited.unmount();

    stubAiPolicyApi(() =>
      json(200, {
        version: "UNCONFIGURED",
        enabled: false,
        provider: null,
        model: null,
        moneyCapVnd: null,
        spentVnd: 0,
        queuedJobs: 0,
        runningJobs: 0,
        classDayLimit: 5,
        tutorDayLimit: 20,
        queueLimit: 20,
        timeoutSeconds: 120,
      }),
    );
    const noEtag = render(await AiPolicyView());
    expect(screen.getByText("Không tải được dữ liệu. Kiểm tra kết nối rồi tải lại trang.")).toBeTruthy();
    noEtag.unmount();

    stubAiPolicyApi(() =>
      json(401, {
        type: "urn:tutorbridge:problem:AUTHENTICATION_REQUIRED",
        title: "Hết phiên.",
        status: 401,
        code: "AUTHENTICATION_REQUIRED",
        detail: "Hết phiên.",
        traceId: "0".repeat(32),
      }),
    );
    await expect(AiPolicyView()).rejects.toThrow("REDIRECT /admin/session-expired");
  });
});
