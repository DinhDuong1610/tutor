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

const { default: EvaluationOverviewPage } = await import("@/app/admin/(console)/overview/page");
const { EvaluationOverviewView } = await import("./views");

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";

function stubEvaluationApi(handler: (url: URL) => Response, capabilities: string[] = ["AUDIT"]) {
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

describe("AD02 EvaluationOverviewView", () => {
  it("renders loading fallback in EvaluationOverviewPage", () => {
    const tree = EvaluationOverviewPage({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
    const fallback = findSuspenseFallback(tree);
    expect(fallback).toBeTruthy();
    render(fallback as ReactElement);
    expect(screen.getByText("Đang tải…")).toBeTruthy();
  });

  it("forwards metric, funnelMode, from, to and renders steps, ratio, separate notYetEligibleCount without personal links", async () => {
    const fetch = stubEvaluationApi(() =>
      json(200, {
        from: "2026-12-01T00:00:00Z",
        to: "2026-12-13T10:00:00Z",
        definitionVersion: "matching-seven-day-retention-v2",
        metric: "MATCH_FUNNEL",
        asOf: "2026-12-13T10:05:00Z",
        steps: [
          { name: "Nhu cầu đã xác nhận", count: 40 },
          { name: "Có kết quả gợi ý", count: 32 },
          { name: "Đã gửi đề nghị", count: 20 },
          { name: "Đã chốt lớp", count: 12 },
        ],
        eligibleCohortCount: 40,
        notYetEligibleCount: 9,
        funnelMode: "S",
        ratio: { numerator: 12, denominator: 40, value: 0.3, status: "AVAILABLE" },
        dataCompleteness: "COMPLETE",
      }),
    );

    const { container } = render(
      await EvaluationOverviewView({
        searchParams: {
          metric: "MATCH_FUNNEL",
          funnelMode: "S",
          from: "2026-12-01T00:00:00Z",
          to: "2026-12-13T10:00:00Z",
        },
      }),
    );

    const url = new URL(fetch.mock.calls[1][0].url);
    expect(url.pathname).toBe("/api/v1/admin/evaluation-metrics");
    expect(url.searchParams.get("metric")).toBe("MATCH_FUNNEL");
    expect(url.searchParams.get("funnelMode")).toBe("S");
    expect(url.searchParams.get("from")).toBe("2026-12-01T00:00:00.000Z");
    expect(url.searchParams.get("to")).toBe("2026-12-13T10:00:00.000Z");

    expect(screen.getByText("Dữ liệu đầy đủ")).toBeTruthy();
    expect(screen.getByText("Ghép lớp trong 7 ngày và duy trì lớp – phiên bản 2")).toBeTruthy();
    expect(screen.queryByText("matching-seven-day-retention-v2")).toBeNull();
    expect(screen.getByText("17:05 13/12/2026")).toBeTruthy();
    expect(screen.getByText("30%")).toBeTruthy();
    expect(screen.getByText("Tử số / mẫu số: 12 / 40")).toBeTruthy();
    expect(screen.getByText("9")).toBeTruthy();
    expect(screen.getByText("Nhu cầu đã xác nhận")).toBeTruthy();
    expect(screen.getByText("Đã chốt lớp")).toBeTruthy();

    // INV-63: no links to individual accounts, students, classes, or cases
    const hrefs = Array.from(container.querySelectorAll("a")).map((a) => a.getAttribute("href") ?? "");
    expect(hrefs.every((href) => href.startsWith("/admin/overview"))).toBe(true);
  });

  it("renders 'Không áp dụng' instead of 0% when N = 0 even with large notYetEligibleCount, and handles PARTIAL / NO_DATA", async () => {
    stubEvaluationApi(() =>
      json(200, {
        from: "2026-12-01T00:00:00Z",
        to: "2026-12-13T10:00:00Z",
        definitionVersion: "eval-def-v1",
        metric: "SESSION_CONFIRMATION",
        asOf: "2026-12-13T10:05:00Z",
        steps: [],
        eligibleCohortCount: 0,
        notYetEligibleCount: 500,
        funnelMode: "ALL",
        ratio: { numerator: 0, denominator: 0, value: null, status: "NOT_APPLICABLE" },
        dataCompleteness: "PARTIAL",
      }),
    );

    const partialView = render(await EvaluationOverviewView({ searchParams: {} }));
    expect(screen.getByText(/Dữ liệu sự kiện trong kỳ chưa đầy đủ\. Hệ thống không tự bù số bị thiếu\./)).toBeTruthy();
    expect(screen.queryByText(/\(PARTIAL\)/)).toBeNull();
    expect(screen.getByText("Không áp dụng (N = 0)")).toBeTruthy();
    expect(screen.queryByText("0%")).toBeNull();
    expect(screen.getByText("500")).toBeTruthy();
    expect(screen.getByText("Chưa có bước thống kê chi tiết cho chỉ số này.")).toBeTruthy();
    partialView.unmount();

    stubEvaluationApi(() =>
      json(200, {
        from: "2026-12-01T00:00:00Z",
        to: "2026-12-13T10:00:00Z",
        definitionVersion: "eval-def-v1",
        metric: "PLAN_APPROVAL",
        asOf: "2026-12-13T10:05:00Z",
        steps: [],
        eligibleCohortCount: 0,
        notYetEligibleCount: 0,
        funnelMode: "ALL",
        ratio: { numerator: 0, denominator: 0, value: null, status: "NOT_APPLICABLE" },
        dataCompleteness: "NO_DATA",
      }),
    );
    render(await EvaluationOverviewView({ searchParams: {} }));
    expect(screen.getByText("Chưa có dữ liệu đánh giá trong kỳ đã chọn.")).toBeTruthy();
    expect(screen.getByText("Không áp dụng (N = 0)")).toBeTruthy();
  });

  it("handles 403 (missing AUDIT), 429, 500, invalid query, and 401 redirect", async () => {
    stubEvaluationApi(
      () =>
        json(403, {
          type: "urn:tutorbridge:problem:ACCESS_DENIED",
          title: "Cấm.",
          status: 403,
          code: "ACCESS_DENIED",
          detail: "Thiếu AUDIT.",
          traceId: "0".repeat(32),
        }),
      ["SUPPORT"],
    );
    const forbidden = render(await EvaluationOverviewView({ searchParams: {} }));
    expect(screen.getByText("Bạn không còn quyền xem nội dung này.")).toBeTruthy();
    forbidden.unmount();

    stubEvaluationApi(() =>
      json(429, {
        type: "urn:tutorbridge:problem:RATE_LIMITED",
        title: "Quá nhanh.",
        status: 429,
        code: "RATE_LIMITED",
        detail: "Quá nhanh.",
        traceId: "0".repeat(32),
      }),
    );
    const limited = render(await EvaluationOverviewView({ searchParams: {} }));
    expect(screen.getByText("Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi tải lại trang.")).toBeTruthy();
    limited.unmount();

    stubEvaluationApi(() =>
      json(500, {
        type: "urn:tutorbridge:problem:INTERNAL_ERROR",
        title: "Lỗi.",
        status: 500,
        code: "INTERNAL_ERROR",
        detail: "Lỗi.",
        traceId: "0".repeat(32),
      }),
    );
    const serverError = render(await EvaluationOverviewView({ searchParams: {} }));
    expect(screen.getByText("Không tải được dữ liệu. Kiểm tra kết nối rồi tải lại trang.")).toBeTruthy();
    serverError.unmount();

    const fetchInvalid = stubEvaluationApi(() => json(200, {}));
    const invalidQuery = render(await EvaluationOverviewView({ searchParams: { metric: "INVALID" } }));
    expect(screen.getByText("Chỉ số đánh giá trên đường dẫn chưa hợp lệ.")).toBeTruthy();
    expect(fetchInvalid).toHaveBeenCalledTimes(1); // Only /admin/session
    invalidQuery.unmount();

    stubEvaluationApi(() =>
      json(200, {
        from: "2026-12-01T00:00:00Z",
        to: "2026-12-13T10:00:00Z",
        definitionVersion: "eval-def-v2",
        metric: "SESSION_CONFIRMATION",
        asOf: "2026-12-13T10:05:00Z",
        steps: [
          { name: "DUE", count: 10 },
          { name: "AWAITING_PARENT", count: 3 },
        ],
        eligibleCohortCount: 10,
        notYetEligibleCount: 2,
        funnelMode: "ALL",
        ratio: { numerator: 7, denominator: 10, value: 0.7, status: "AVAILABLE" },
        dataCompleteness: "COMPLETE",
      }),
    );
    const enumStepsView = render(await EvaluationOverviewView({ searchParams: {} }));
    expect(screen.getByText("Buổi học đến hạn xác nhận")).toBeTruthy();
    expect(screen.getByText("Đang chờ phụ huynh xác nhận")).toBeTruthy();
    expect(screen.getAllByText("Chưa có số liệu tách riêng từ API").length).toBe(2);
    expect(screen.queryByText(/^(DUE|AWAITING_PARENT)$/)).toBeNull();
    expect(screen.queryByText(/\(asOf\)|\(steps\)|\(PARTIAL\)/)).toBeNull();
    enumStepsView.unmount();

    stubEvaluationApi(() =>
      json(401, {
        type: "urn:tutorbridge:problem:AUTHENTICATION_REQUIRED",
        title: "Hết phiên.",
        status: 401,
        code: "AUTHENTICATION_REQUIRED",
        detail: "Hết phiên.",
        traceId: "0".repeat(32),
      }),
    );
    await expect(EvaluationOverviewView({ searchParams: {} })).rejects.toThrow("REDIRECT /admin/session-expired");
  });
});
