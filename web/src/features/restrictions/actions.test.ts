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

const { lockAccountAction, unlockAccountAction } = await import("./actions");

const ACCOUNT_ID = "11111111-1111-1111-1111-111111111111";
const CASE_ID = "22222222-2222-2222-2222-222222222222";
const OP_ID = "33333333-3333-3333-3333-333333333333";
const KEY = newIdempotencyKey();

function api(status: number, body: unknown) {
  const fetch = vi.fn(async (request: Request) => {
    void request;
    return new Response(JSON.stringify(body), {
      status,
      headers: { "Content-Type": status < 400 ? "application/json" : "application/problem+json" },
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

describe("UC14/AD05 account restriction server actions", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lockAccountAction posts caseId and reason with If-Match and Idempotency-Key", async () => {
    const fetch = api(200, { operationId: OP_ID, state: "SUCCEEDED", traceId: "0".repeat(32) });

    const answer = await lockAccountAction(
      { accountId: ACCOUNT_ID, etag: '"2"', caseId: CASE_ID, reason: "Nghi ngờ chia sẻ tài liệu sai quy định." },
      KEY,
    );

    expect(answer).toEqual({ state: "confirmed", data: { operationId: OP_ID, state: "SUCCEEDED", traceId: "0".repeat(32) } });
    const req = fetch.mock.calls[0][0];
    expect(req.method).toBe("POST");
    expect(new URL(req.url).pathname).toBe(`/api/v1/admin/accounts/${ACCOUNT_ID}/lock`);
    expect(req.headers.get("If-Match")).toBe('"2"');
    expect(req.headers.get("Idempotency-Key")).toBe(KEY);
    expect(await req.json()).toEqual({ caseId: CASE_ID, reason: "Nghi ngờ chia sẻ tài liệu sai quy định." });
  });

  it("unlockAccountAction omits optional caseId when empty and maps 412, 422, 5xx, 401", async () => {
    const fetch = api(200, { operationId: OP_ID, state: "SUCCEEDED", traceId: "0".repeat(32) });

    const ok = await unlockAccountAction(
      { accountId: ACCOUNT_ID, etag: '"3"', caseId: "", reason: "Đã xác minh xong, mở lại tài khoản." },
      KEY,
    );
    expect(ok.state).toBe("confirmed");
    const req = fetch.mock.calls[0][0];
    expect(new URL(req.url).pathname).toBe(`/api/v1/admin/accounts/${ACCOUNT_ID}/unlock`);
    expect(await req.json()).toEqual({ reason: "Đã xác minh xong, mở lại tài khoản." });

    api(412, problem(412, "VERSION_CONFLICT", "Bản cũ."));
    expect(await unlockAccountAction({ accountId: ACCOUNT_ID, etag: '"3"', reason: "Mở khóa." }, KEY)).toMatchObject({
      state: "failed",
      kind: "stale",
      code: "VERSION_CONFLICT",
    });

    api(422, problem(422, "VALIDATION_FAILED", "Thiếu caseId.", [{ path: "caseId", message: "Cần mã vụ việc." }]));
    expect(await lockAccountAction({ accountId: ACCOUNT_ID, etag: '"3"', reason: "Khóa." }, KEY)).toEqual({
      state: "failed",
      title: "Thiếu caseId.",
      fields: { caseId: "Cần mã vụ việc." },
      kind: "invalid",
      code: "VALIDATION_FAILED",
    });

    api(503, problem(503, "SERVICE_BUSY", "Bận."));
    expect(await lockAccountAction({ accountId: ACCOUNT_ID, etag: '"3"', reason: "Khóa." }, KEY)).toEqual({
      state: "unknown",
    });

    api(401, problem(401, "AUTHENTICATION_REQUIRED", "Hết phiên."));
    await expect(lockAccountAction({ accountId: ACCOUNT_ID, etag: '"3"', reason: "Khóa." }, KEY)).rejects.toThrow(
      "REDIRECT /admin/session-expired",
    );
  });

  it("rejects invalid payloads client-side without calling the API", async () => {
    const fetch = api(200, {});
    expect(await lockAccountAction({ accountId: "bad", etag: '"1"', reason: "Lý do" }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(await lockAccountAction({ accountId: ACCOUNT_ID, etag: "", reason: "Lý do" }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(await lockAccountAction({ accountId: ACCOUNT_ID, etag: '"1"', reason: "   " }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(
      await lockAccountAction({ accountId: ACCOUNT_ID, etag: '"1"', caseId: "not-uuid", reason: "Lý do" }, KEY),
    ).toMatchObject({ state: "failed" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
