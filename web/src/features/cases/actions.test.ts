import { newIdempotencyKey } from "@tutorbridge/shared";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "tb_session" ? { name, value: "t".repeat(43) } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const {
  appendSupportMessageAction,
  approveSupportAccessAction,
  assignSupportCaseAction,
  requestSupportAccessAction,
  revokeSupportAccessAction,
  transitionSupportCaseAction,
} = await import("./actions");

const CASE_ID = "11111111-1111-1111-1111-111111111111";
const ASSIGNEE_ID = "22222222-2222-2222-2222-222222222222";
const MATERIAL_VERSION_ID = "33333333-3333-3333-3333-333333333333";
const REQUEST_ID = "44444444-4444-4444-4444-444444444444";
const GRANT_ID = "55555555-5555-5555-5555-555555555555";
const KEY = newIdempotencyKey();

function api(status: number, body: unknown, headers: Record<string, string> = {}) {
  const fetch = vi.fn(async (request: Request) => {
    void request;
    return new Response(JSON.stringify(body), {
      status,
      headers: {
        "Content-Type": status < 400 ? "application/json" : "application/problem+json",
        ...headers,
      },
    });
  });
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

const problem = (status: number, code: string, title: string, fields?: { path: string; message: string }[]) => ({
  type: `urn:tutorbridge:problem:${code}`,
  title,
  status,
  code,
  detail: title,
  traceId: "0".repeat(32),
  ...(fields ? { fields } : {}),
});

describe("UC14 support case server actions", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("assignSupportCaseAction sends assigneeId with If-Match and Idempotency-Key", async () => {
    const fetch = api(200, {
      id: CASE_ID,
      reporterId: ASSIGNEE_ID,
      state: "NEW",
      category: "CLASS",
      description: "Cần hỗ trợ đổi lịch.",
      revision: 2,
      createdAt: "2026-12-13T04:00:00Z",
      resolution: null,
    });

    const answer = await assignSupportCaseAction({ caseId: CASE_ID, assigneeId: ASSIGNEE_ID, etag: '"1"' }, KEY);

    expect(answer).toEqual({ state: "confirmed", data: { id: CASE_ID, state: "NEW", revision: 2 } });
    const req = fetch.mock.calls[0][0];
    expect(req.method).toBe("POST");
    expect(new URL(req.url).pathname).toBe(`/api/v1/admin/cases/${CASE_ID}/assign`);
    expect(req.headers.get("If-Match")).toBe('"1"');
    expect(req.headers.get("Idempotency-Key")).toBe(KEY);
    expect(await req.json()).toEqual({ assigneeId: ASSIGNEE_ID });
  });

  it("transitionSupportCaseAction omits blank result and forwards resolved result", async () => {
    const fetch = api(200, {
      id: CASE_ID,
      reporterId: ASSIGNEE_ID,
      state: "IN_PROGRESS",
      category: "CLASS",
      description: "Cần hỗ trợ.",
      revision: 3,
      createdAt: "2026-12-13T04:00:00Z",
      resolution: null,
    });

    await transitionSupportCaseAction(
      { caseId: CASE_ID, etag: '"2"', state: "IN_PROGRESS", reason: "Bắt đầu kiểm tra.", result: "" },
      KEY,
    );
    expect(await fetch.mock.calls[0][0].json()).toEqual({
      state: "IN_PROGRESS",
      reason: "Bắt đầu kiểm tra.",
    });

    api(200, {
      id: CASE_ID,
      reporterId: ASSIGNEE_ID,
      state: "RESOLVED",
      category: "CLASS",
      description: "Cần hỗ trợ.",
      revision: 4,
      createdAt: "2026-12-13T04:00:00Z",
      resolution: "Đã hướng dẫn gia sư kiểm tra lại lịch.",
    });
    const resolved = await transitionSupportCaseAction(
      {
        caseId: CASE_ID,
        etag: '"3"',
        state: "RESOLVED",
        reason: "Đã xử lý xong.",
        result: "Đã hướng dẫn gia sư kiểm tra lại lịch.",
      },
      KEY,
    );
    expect(resolved).toEqual({
      state: "confirmed",
      data: {
        id: CASE_ID,
        state: "RESOLVED",
        revision: 4,
        resolution: "Đã hướng dẫn gia sư kiểm tra lại lịch.",
      },
    });
  });

  it("appendSupportMessageAction posts text and audience with If-Match and returns field errors on 422", async () => {
    const fetch = api(201, {
      id: REQUEST_ID,
      caseId: CASE_ID,
      authorId: ASSIGNEE_ID,
      audience: "INTERNAL_SUPPORT",
      text: "Cần đối chiếu hồ sơ gia sư trước khi trả lời.",
      createdAt: "2026-12-13T05:00:00Z",
    });

    const ok = await appendSupportMessageAction(
      {
        caseId: CASE_ID,
        etag: '"2"',
        text: "Cần đối chiếu hồ sơ gia sư trước khi trả lời.",
        audience: "INTERNAL_SUPPORT",
      },
      KEY,
    );
    expect(ok.state).toBe("confirmed");
    expect(new URL(fetch.mock.calls[0][0].url).pathname).toBe(`/api/v1/support/cases/${CASE_ID}/messages`);
    expect(await fetch.mock.calls[0][0].json()).toEqual({
      text: "Cần đối chiếu hồ sơ gia sư trước khi trả lời.",
      audience: "INTERNAL_SUPPORT",
    });

    api(422, problem(422, "VALIDATION_FAILED", "Dữ liệu chưa hợp lệ.", [{ path: "text", message: "Nội dung quá dài." }]));
    expect(await appendSupportMessageAction({ caseId: CASE_ID, etag: '"2"', text: "abc" }, KEY)).toEqual({
      state: "failed",
      title: "Dữ liệu chưa hợp lệ.",
      fields: { text: "Nội dung quá dài." },
      kind: "invalid",
      code: "VALIDATION_FAILED",
    });
  });

  it("requestSupportAccessAction sends capability VIEW_ORIGINAL and requestedUntil", async () => {
    const fetch = api(201, {
      id: REQUEST_ID,
      caseId: CASE_ID,
      materialVersionId: MATERIAL_VERSION_ID,
      requesterId: ASSIGNEE_ID,
      purpose: "Kiểm tra lỗi công thức trong tệp gốc.",
      state: "PENDING",
      requestedUntil: "2026-12-13T09:00:00Z",
      revision: 1,
    });

    const answer = await requestSupportAccessAction(
      {
        caseId: CASE_ID,
        etag: '"2"',
        materialVersionId: MATERIAL_VERSION_ID,
        purpose: "Kiểm tra lỗi công thức trong tệp gốc.",
        requestedUntil: "2026-12-13T09:00:00Z",
      },
      KEY,
    );

    expect(answer.state).toBe("confirmed");
    const req = fetch.mock.calls[0][0];
    expect(new URL(req.url).pathname).toBe(`/api/v1/admin/cases/${CASE_ID}/grant-requests`);
    expect(await req.json()).toEqual({
      materialVersionId: MATERIAL_VERSION_ID,
      purpose: "Kiểm tra lỗi công thức trong tệp gốc.",
      requestedUntil: "2026-12-13T09:00:00Z",
      capability: "VIEW_ORIGINAL",
    });
  });

  it("approveSupportAccessAction captures the grant ETag header for immediate revocation", async () => {
    const fetch = api(
      201,
      {
        id: GRANT_ID,
        requestId: REQUEST_ID,
        granteeId: ASSIGNEE_ID,
        approvedBy: "66666666-6666-6666-6666-666666666666",
        capability: "VIEW_ORIGINAL",
        expiresAt: "2026-12-13T09:00:00Z",
        revokedAt: null,
        revision: 1,
      },
      { ETag: '"1"' },
    );

    const answer = await approveSupportAccessAction(
      { grantRequestId: REQUEST_ID, etag: '"1"', expiresAt: "2026-12-13T09:00:00Z" },
      KEY,
    );

    expect(answer).toMatchObject({
      state: "confirmed",
      data: { etag: '"1"', grant: { id: GRANT_ID, capability: "VIEW_ORIGINAL" } },
    });
    expect(new URL(fetch.mock.calls[0][0].url).pathname).toBe(`/api/v1/support/grant-requests/${REQUEST_ID}/approve`);
  });

  it("revokeSupportAccessAction sends DELETE with If-Match and reason, and treats 5xx as unknown", async () => {
    const fetch = api(200, { operationId: REQUEST_ID, state: "SUCCEEDED", traceId: "0".repeat(32) });

    const ok = await revokeSupportAccessAction({ grantId: GRANT_ID, etag: '"1"', reason: "Đã xử lý xong vụ việc." }, KEY);
    expect(ok).toEqual({ state: "confirmed", data: { operationId: REQUEST_ID, state: "SUCCEEDED", traceId: "0".repeat(32) } });
    const req = fetch.mock.calls[0][0];
    expect(req.method).toBe("DELETE");
    expect(new URL(req.url).pathname).toBe(`/api/v1/support/grants/${GRANT_ID}`);
    expect(req.headers.get("If-Match")).toBe('"1"');
    expect(await req.json()).toEqual({ reason: "Đã xử lý xong vụ việc." });

    api(503, problem(503, "SERVICE_BUSY", "Bận."));
    expect(await revokeSupportAccessAction({ grantId: GRANT_ID, etag: '"1"', reason: "Thu hồi." }, KEY)).toEqual({
      state: "unknown",
    });

    api(401, problem(401, "AUTHENTICATION_REQUIRED", "Hết phiên."));
    await expect(
      revokeSupportAccessAction({ grantId: GRANT_ID, etag: '"1"', reason: "Thu hồi." }, KEY),
    ).rejects.toThrow("REDIRECT /admin/session-expired");
  });

  it("refuses invalid client payloads without hitting the network", async () => {
    const fetch = api(200, {});
    expect(await assignSupportCaseAction({ caseId: CASE_ID, assigneeId: "bad", etag: '"1"' }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(await transitionSupportCaseAction({ caseId: CASE_ID, etag: '"1"', state: "RESOLVED", reason: "ok" }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(await revokeSupportAccessAction({ grantId: GRANT_ID, etag: "", reason: "ok" }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});
