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

const { holdMinimalPrivacyDataAction, retryPrivacyStoresAction } = await import("./actions");

const REQUEST_ID = "11111111-1111-1111-1111-111111111111";
const HOLD_ID = "22222222-2222-2222-2222-222222222222";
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

describe("UC16/AD09 privacy server actions", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("holdMinimalPrivacyDataAction posts minimalScope, reason, reviewAt with If-Match and Idempotency-Key", async () => {
    const reviewAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const hold = {
      id: HOLD_ID,
      requestId: REQUEST_ID,
      minimalScope: "Biên bản buổi học ngày 10/12",
      reason: "Đang xử lý tranh chấp thanh toán.",
      reviewAt,
      notifiedAt: "2026-12-13T05:00:00Z",
    };
    const fetch = api(201, hold);

    const answer = await holdMinimalPrivacyDataAction(
      {
        requestId: REQUEST_ID,
        etag: '"3"',
        minimalScope: "Biên bản buổi học ngày 10/12",
        reason: "Đang xử lý tranh chấp thanh toán.",
        reviewAt,
      },
      KEY,
    );

    expect(answer).toEqual({ state: "confirmed", data: hold });
    const req = fetch.mock.calls[0][0];
    expect(req.method).toBe("POST");
    expect(new URL(req.url).pathname).toBe(`/api/v1/admin/privacy/${REQUEST_ID}/hold`);
    expect(req.headers.get("If-Match")).toBe('"3"');
    expect(req.headers.get("Idempotency-Key")).toBe(KEY);
    expect(await req.json()).toEqual({
      minimalScope: "Biên bản buổi học ngày 10/12",
      reason: "Đang xử lý tranh chấp thanh toán.",
      reviewAt,
    });
  });

  it("retryPrivacyStoresAction posts Reason with If-Match and Idempotency-Key and maps 412, 5xx, 401", async () => {
    const retried = { id: REQUEST_ID, state: "PURGING", revision: 4 };
    const fetch = api(200, retried);

    const ok = await retryPrivacyStoresAction(
      { requestId: REQUEST_ID, etag: '"3"', reason: "Kho chỉ mục đã khôi phục kết nối." },
      KEY,
    );
    expect(ok).toEqual({ state: "confirmed", data: retried });
    const req = fetch.mock.calls[0][0];
    expect(req.method).toBe("POST");
    expect(new URL(req.url).pathname).toBe(`/api/v1/admin/privacy/${REQUEST_ID}/retry`);
    expect(req.headers.get("If-Match")).toBe('"3"');
    expect(req.headers.get("Idempotency-Key")).toBe(KEY);
    expect(await req.json()).toEqual({ reason: "Kho chỉ mục đã khôi phục kết nối." });

    api(412, problem(412, "VERSION_CONFLICT", "Bản cũ."));
    expect(
      await retryPrivacyStoresAction({ requestId: REQUEST_ID, etag: '"3"', reason: "Thử lại." }, KEY),
    ).toMatchObject({ state: "failed", kind: "stale", code: "VERSION_CONFLICT" });

    api(503, problem(503, "SERVICE_UNAVAILABLE", "Bận."));
    expect(
      await retryPrivacyStoresAction({ requestId: REQUEST_ID, etag: '"3"', reason: "Thử lại." }, KEY),
    ).toEqual({ state: "unknown" });

    api(401, problem(401, "AUTHENTICATION_REQUIRED", "Hết phiên."));
    await expect(
      retryPrivacyStoresAction({ requestId: REQUEST_ID, etag: '"3"', reason: "Thử lại." }, KEY),
    ).rejects.toThrow("REDIRECT /admin/session-expired");
  });

  it("rejects invalid payloads client-side before calling the API", async () => {
    const fetch = api(200, {});
    expect(
      await holdMinimalPrivacyDataAction(
        {
          requestId: "bad-id",
          etag: '"1"',
          minimalScope: "scope",
          reason: "reason",
          reviewAt: "2026-12-20T00:00:00Z",
        },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await holdMinimalPrivacyDataAction(
        {
          requestId: REQUEST_ID,
          etag: '"1"',
          minimalScope: "   ",
          reason: "reason",
          reviewAt: "2026-12-20T00:00:00Z",
        },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await retryPrivacyStoresAction({ requestId: REQUEST_ID, etag: "", reason: "Thử lại." }, KEY),
    ).toMatchObject({ state: "failed" });
    expect(
      await retryPrivacyStoresAction({ requestId: REQUEST_ID, etag: '"1"', reason: "   " }, KEY),
    ).toMatchObject({ state: "failed" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
