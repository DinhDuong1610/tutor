// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { cloneElement, isValidElement, Suspense, type ReactElement, type ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assertAccessibleControls, assertHeadingOrder } from "./a11y";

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

const signInPage = await import("@/app/admin/(auth)/sign-in/page");
const consoleLayout = await import("@/app/admin/(console)/layout");
const consoleHome = await import("@/app/admin/(console)/page");
const overviewPage = await import("@/app/admin/(console)/overview/page");
const verificationsPage = await import("@/app/admin/(console)/verifications/page");
const verificationDetailPage = await import("@/app/admin/(console)/verifications/[verificationId]/page");
const accountsLookupPage = await import("@/app/admin/(console)/accounts/page");
const accountRestrictionPage = await import("@/app/admin/(console)/accounts/[accountId]/page");
const casesPage = await import("@/app/admin/(console)/cases/page");
const caseDetailPage = await import("@/app/admin/(console)/cases/[caseId]/page");
const grantRequestPage = await import("@/app/admin/(console)/support-grants/requests/[grantRequestId]/page");
const supportGrantPage = await import("@/app/admin/(console)/support-grants/[grantId]/page");
const aiPolicyPage = await import("@/app/admin/(console)/ai-policy/page");
const privacyPage = await import("@/app/admin/(console)/privacy/page");
const privacyDetailPage = await import("@/app/admin/(console)/privacy/[requestId]/page");
const auditPage = await import("@/app/admin/(console)/audit/page");

const { AdminSignInForm } = await import("@/features/admin-sign-in/sign-in-form");
const { EvaluationOverviewView } = await import("@/features/dashboard/views");
const { AccountLookupView, AccountRestrictionView } = await import("@/features/restrictions/views");
const { CasesQueueView, CaseDetailView, GrantRequestDetailView, SupportGrantView } = await import("@/features/cases/views");
const { AiPolicyView } = await import("@/features/ai-policy/views");
const { PrivacyQueueView, PrivacyRequestDetailView } = await import("@/features/privacy/views");
const { AuditLogView } = await import("@/features/audit/views");

const ADMIN_ID = "11111111-1111-1111-1111-111111111111";
const TARGET_ID = "22222222-2222-2222-2222-222222222222";
const OTHER_ID = "33333333-3333-3333-3333-333333333333";

function replaceSuspenseWithFallbacks(node: ReactNode): ReactNode {
  if (Array.isArray(node)) {
    return node.map((child) => replaceSuspenseWithFallbacks(child));
  }
  if (!isValidElement(node)) {
    return node;
  }
  const props = node.props as { fallback?: ReactNode; children?: ReactNode };
  if (node.type === Suspense) {
    return props.fallback ?? null;
  }
  if (props.children !== undefined) {
    const nextChildren = replaceSuspenseWithFallbacks(props.children);
    return cloneElement(node, undefined, ...(Array.isArray(nextChildren) ? nextChildren : [nextChildren]));
  }
  return node;
}

function stubAllAdminApis() {
  const futureIso = new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString();
  const fetch = vi.fn(async (request: Request) => {
    const pathname = new URL(request.url).pathname;
    if (pathname.endsWith("/admin/session")) {
      return new Response(
        JSON.stringify({
          sessionId: ADMIN_ID,
          accountId: ADMIN_ID,
          capabilities: ["VERIFY", "SUPPORT", "MANAGE_SUPPORT", "CONFIGURE_AI", "PRIVACY", "AUDIT"],
          role: "ADMIN",
          mfaVerifiedAt: "2026-12-13T01:00:00Z",
          idleExpiresAt: "2026-12-13T01:30:00Z",
          absoluteExpiresAt: "2026-12-13T13:00:00Z",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (pathname === "/api/v1/admin/evaluation-metrics") {
      return new Response(
        JSON.stringify({
          from: "2026-12-01T00:00:00Z",
          to: "2026-12-13T10:00:00Z",
          definitionVersion: "eval-v1",
          metric: "MATCH_FUNNEL",
          asOf: "2026-12-13T10:05:00Z",
          steps: [{ name: "Nhu cầu đã xác nhận", count: 10 }],
          eligibleCohortCount: 10,
          notYetEligibleCount: 2,
          funnelMode: "ALL",
          ratio: { numerator: 5, denominator: 10, value: 0.5, status: "AVAILABLE" },
          dataCompleteness: "COMPLETE",
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (pathname === `/api/v1/admin/accounts/${TARGET_ID}`) {
      return new Response(
        JSON.stringify({
          accountId: TARGET_ID,
          role: "TUTOR",
          status: "ACTIVE",
          activeClassCount: 1,
          revision: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
      );
    }
    if (pathname === "/api/v1/admin/support-staff") {
      return new Response(
        JSON.stringify({ items: [{ accountId: ADMIN_ID, displayName: "Điều phối" }], nextCursor: null }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (pathname === "/api/v1/support/cases") {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: TARGET_ID,
              reporterId: OTHER_ID,
              relatedClassId: null,
              assigneeId: ADMIN_ID,
              state: "IN_PROGRESS",
              category: "MATERIAL",
              description: "Cần kiểm tra học liệu.",
              revision: 1,
              createdAt: "2026-12-13T04:00:00Z",
              updatedAt: "2026-12-13T04:10:00Z",
              resolution: null,
            },
          ],
          nextCursor: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (pathname === `/api/v1/support/cases/${TARGET_ID}`) {
      return new Response(
        JSON.stringify({
          id: TARGET_ID,
          reporterId: OTHER_ID,
          relatedClassId: OTHER_ID,
          assigneeId: ADMIN_ID,
          state: "IN_PROGRESS",
          category: "MATERIAL",
          description: "Cần kiểm tra học liệu.",
          revision: 1,
          createdAt: "2026-12-13T04:00:00Z",
          updatedAt: "2026-12-13T04:10:00Z",
          resolution: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
      );
    }
    if (pathname === `/api/v1/support/cases/${TARGET_ID}/grant-requests`) {
      return new Response(
        JSON.stringify({
          items: [
            {
              request: {
                id: TARGET_ID,
                caseId: TARGET_ID,
                materialVersionId: OTHER_ID,
                requesterId: ADMIN_ID,
                purpose: "Đối chiếu.",
                state: "APPROVED",
                requestedUntil: futureIso,
                revision: 1,
              },
              grant: {
                id: OTHER_ID,
                requestId: TARGET_ID,
                granteeId: ADMIN_ID,
                approvedBy: OTHER_ID,
                capability: "VIEW_ORIGINAL",
                expiresAt: futureIso,
                revokedAt: null,
                revision: 1,
              },
            },
          ],
          nextCursor: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (pathname === `/api/v1/support/grant-requests/${TARGET_ID}`) {
      return new Response(
        JSON.stringify({
          id: TARGET_ID,
          caseId: TARGET_ID,
          materialVersionId: OTHER_ID,
          requesterId: ADMIN_ID,
          purpose: "Đối chiếu.",
          state: "PENDING",
          requestedUntil: futureIso,
          revision: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
      );
    }
    if (pathname === `/api/v1/support/grants/${TARGET_ID}`) {
      return new Response(
        JSON.stringify({
          id: TARGET_ID,
          requestId: OTHER_ID,
          granteeId: ADMIN_ID,
          approvedBy: OTHER_ID,
          capability: "VIEW_ORIGINAL",
          expiresAt: futureIso,
          revokedAt: null,
          revision: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
      );
    }
    if (pathname === "/api/v1/admin/ai-policy") {
      return new Response(
        JSON.stringify({
          version: "policy-v1",
          enabled: true,
          provider: "openai",
          model: "gpt-5-mini",
          moneyCapVnd: 1000000,
          spentVnd: 100000,
          queuedJobs: 0,
          runningJobs: 0,
          classDayLimit: 5,
          tutorDayLimit: 20,
          queueLimit: 20,
          timeoutSeconds: 120,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
      );
    }
    if (pathname === "/api/v1/privacy/requests") {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: TARGET_ID,
              requesterId: OTHER_ID,
              scope: "ACCOUNT",
              subjectId: TARGET_ID,
              holds: [],
              state: "PURGING",
              requestedAt: "2026-12-13T04:00:00Z",
              blockedAt: "2026-12-13T04:00:05Z",
              activeDueAt: "2026-12-20T04:00:00Z",
              backupExpiryAt: null,
              stores: [{ store: "DB_CONTENT", state: "SUCCEEDED", lastErrorCode: null }],
              revision: 1,
            },
          ],
          nextCursor: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (pathname === `/api/v1/privacy/requests/${TARGET_ID}`) {
      return new Response(
        JSON.stringify({
          id: TARGET_ID,
          requesterId: OTHER_ID,
          scope: "ACCOUNT",
          subjectId: TARGET_ID,
          holds: [],
          state: "PARTIAL_FAILURE",
          requestedAt: "2026-12-13T04:00:00Z",
          blockedAt: "2026-12-13T04:00:05Z",
          activeDueAt: "2026-12-20T04:00:00Z",
          backupExpiryAt: null,
          stores: [{ store: "DB_CONTENT", state: "FAILED", lastErrorCode: "ERR_STORE" }],
          revision: 1,
        }),
        { status: 200, headers: { "Content-Type": "application/json", ETag: '"1"' } },
      );
    }
    if (pathname === "/api/v1/admin/audit") {
      return new Response(
        JSON.stringify({
          items: [
            {
              id: TARGET_ID,
              actorId: ADMIN_ID,
              eventType: "ACCOUNT_LOCKED",
              objectType: "ACCOUNT",
              objectId: OTHER_ID,
              objectVersion: "1",
              reason: "Kiểm tra.",
              outcome: "SUCCEEDED",
              traceId: "trace-1",
              createdAt: "2026-12-13T04:00:00Z",
            },
          ],
          nextCursor: null,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response(JSON.stringify({ items: [], nextCursor: null }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetch);
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("Admin web AT14 accessibility audit (page titles, loading, headings, control labels)", () => {
  it("exports non-empty Vietnamese page metadata.title on every admin route", () => {
    const pages = [
      signInPage,
      consoleHome,
      overviewPage,
      verificationsPage,
      verificationDetailPage,
      accountsLookupPage,
      accountRestrictionPage,
      casesPage,
      caseDetailPage,
      grantRequestPage,
      supportGrantPage,
      aiPolicyPage,
      privacyPage,
      privacyDetailPage,
      auditPage,
    ];
    for (const page of pages) {
      expect(page.metadata?.title).toMatch(/^.+\| TutorBridge$/);
    }
  });

  it("provides role=status loading fallbacks and keeps h1 titles on every admin page", () => {
    const layoutTree = replaceSuspenseWithFallbacks(
      consoleLayout.default({ children: <div>Nội dung</div>, params: Promise.resolve({}) }),
    );
    const { container: layoutContainer } = render(layoutTree as ReactElement);
    expect(screen.getByRole("link", { name: "Chuyển đến nội dung chính" }).getAttribute("href")).toBe("#admin-main");
    expect(layoutContainer.querySelector("main#admin-main")).toBeTruthy();
    expect(screen.getByRole("status").textContent).toBe("Đang kiểm tra phiên đăng nhập…");
    cleanup();

    const pageTrees: { name: string; tree: ReactNode; expectH1: boolean }[] = [
      { name: "AD01", tree: signInPage.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "admin root", tree: consoleHome.default(), expectH1: false },
      { name: "AD02", tree: overviewPage.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD03", tree: verificationsPage.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD04", tree: verificationDetailPage.default({ params: Promise.resolve({ verificationId: TARGET_ID }), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD05 lookup", tree: accountsLookupPage.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD05 detail", tree: accountRestrictionPage.default({ params: Promise.resolve({ accountId: TARGET_ID }), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD06", tree: casesPage.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD07 case", tree: caseDetailPage.default({ params: Promise.resolve({ caseId: TARGET_ID }), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD07 grant request", tree: grantRequestPage.default({ params: Promise.resolve({ grantRequestId: TARGET_ID }), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD07 grant", tree: supportGrantPage.default({ params: Promise.resolve({ grantId: TARGET_ID }), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD08", tree: aiPolicyPage.default(), expectH1: true },
      { name: "AD09 queue", tree: privacyPage.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD09 detail", tree: privacyDetailPage.default({ params: Promise.resolve({ requestId: TARGET_ID }), searchParams: Promise.resolve({}) }), expectH1: true },
      { name: "AD10", tree: auditPage.default({ params: Promise.resolve({}), searchParams: Promise.resolve({}) }), expectH1: true },
    ];

    for (const entry of pageTrees) {
      const { container } = render(replaceSuspenseWithFallbacks(entry.tree) as ReactElement);
      const status = container.querySelector('[role="status"]');
      expect(status?.textContent, `${entry.name} missing role=status loading fallback`).toContain("Đang tải…");
      if (entry.expectH1) {
        assertHeadingOrder(container);
      }
      assertAccessibleControls(container);
      cleanup();
    }
  });

  it("maintains valid heading order and accessible button/input labels across AD01, AD02, AD05-AD10", async () => {
    stubAllAdminApis();

    const signInRender = render(
      <AdminSignInForm actions={{ signIn: vi.fn(), verifyCode: vi.fn() }} reason={null} next="/admin/verifications" />,
    );
    expect(signInRender.container.querySelector("main")).toBeTruthy();
    assertHeadingOrder(signInRender.container);
    assertAccessibleControls(signInRender.container);
    cleanup();

    const screens: { name: string; node: ReactNode; wrapTitle?: string }[] = [
      { name: "AD02", wrapTitle: "Tổng quan vận hành và đánh giá", node: await EvaluationOverviewView({ searchParams: {} }) },
      { name: "AD05 lookup", node: await AccountLookupView({}) },
      { name: "AD05 detail", node: await AccountRestrictionView({ accountId: TARGET_ID, caseIdParam: TARGET_ID }) },
      { name: "AD06", wrapTitle: "Vụ việc hỗ trợ", node: await CasesQueueView({}) },
      { name: "AD07 case", node: await CaseDetailView({ caseId: TARGET_ID }) },
      { name: "AD07 grant request", node: await GrantRequestDetailView({ grantRequestId: TARGET_ID }) },
      { name: "AD07 grant", node: await SupportGrantView({ grantId: TARGET_ID }) },
      { name: "AD08", node: await AiPolicyView() },
      { name: "AD09 queue", wrapTitle: "Thu hồi và xóa dữ liệu", node: await PrivacyQueueView({}) },
      { name: "AD09 detail", node: await PrivacyRequestDetailView({ requestId: TARGET_ID }) },
      { name: "AD10", wrapTitle: "Nhật ký kiểm toán", node: await AuditLogView({ searchParams: {} }) },
    ];

    for (const item of screens) {
      const element = item.wrapTitle ? (
        <section>
          <h1>{item.wrapTitle}</h1>
          {item.node}
        </section>
      ) : (
        (item.node as ReactElement)
      );
      const { container } = render(element);
      assertHeadingOrder(container);
      assertAccessibleControls(container);
      cleanup();
    }
  });
});
