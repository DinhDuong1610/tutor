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

const { updateAiPolicyAction } = await import("./actions");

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

const SAMPLE_POLICY = {
  version: "v2",
  enabled: true,
  provider: "openai",
  model: "gpt-5-mini",
  moneyCapVnd: 2000000,
  spentVnd: 0,
  queuedJobs: 0,
  runningJobs: 0,
  classDayLimit: 5,
  tutorDayLimit: 20,
  queueLimit: 20,
  timeoutSeconds: 120,
};

describe("UC11/AD08 updateAiPolicy server action", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("puts AiPolicyInput with If-Match and Idempotency-Key and never includes secret keys", async () => {
    const fetch = api(200, SAMPLE_POLICY);

    const answer = await updateAiPolicyAction(
      {
        etag: '"1"',
        enabled: true,
        provider: "openai",
        model: "gpt-5-mini",
        moneyCapVnd: 2000000,
        reason: "Bật AI thử nghiệm sau khi duyệt ngân sách.",
      },
      KEY,
    );

    expect(answer).toEqual({ state: "confirmed", data: SAMPLE_POLICY });
    const req = fetch.mock.calls[0][0];
    expect(req.method).toBe("PUT");
    expect(new URL(req.url).pathname).toBe("/api/v1/admin/ai-policy");
    expect(req.headers.get("If-Match")).toBe('"1"');
    expect(req.headers.get("Idempotency-Key")).toBe(KEY);
    const sent = await req.json();
    expect(sent).toEqual({
      enabled: true,
      provider: "openai",
      model: "gpt-5-mini",
      moneyCapVnd: 2000000,
      reason: "Bật AI thử nghiệm sau khi duyệt ngân sách.",
    });
    expect(sent).not.toHaveProperty("apiKey");
    expect(sent).not.toHaveProperty("secret");
  });

  it("maps 412, 422, 5xx (unknown), and 401 cleanly", async () => {
    api(412, problem(412, "VERSION_CONFLICT", "Bản cũ."));
    expect(
      await updateAiPolicyAction(
        { etag: '"1"', enabled: false, provider: null, model: null, moneyCapVnd: null, reason: "Tắt AI." },
        KEY,
      ),
    ).toMatchObject({ state: "failed", kind: "stale", code: "VERSION_CONFLICT" });

    api(422, problem(422, "VALIDATION_FAILED", "Thiếu model.", [{ path: "model", message: "Model không hợp lệ." }]));
    expect(
      await updateAiPolicyAction(
        { etag: '"1"', enabled: true, provider: "openai", model: "bad", moneyCapVnd: 100000, reason: "Cập nhật." },
        KEY,
      ),
    ).toEqual({
      state: "failed",
      title: "Thiếu model.",
      fields: { model: "Model không hợp lệ." },
      kind: "invalid",
      code: "VALIDATION_FAILED",
    });

    api(503, problem(503, "SERVICE_UNAVAILABLE", "Bận."));
    expect(
      await updateAiPolicyAction(
        { etag: '"1"', enabled: false, provider: null, model: null, moneyCapVnd: null, reason: "Tắt AI." },
        KEY,
      ),
    ).toEqual({ state: "unknown" });

    api(401, problem(401, "AUTHENTICATION_REQUIRED", "Hết phiên."));
    await expect(
      updateAiPolicyAction(
        { etag: '"1"', enabled: false, provider: null, model: null, moneyCapVnd: null, reason: "Tắt AI." },
        KEY,
      ),
    ).rejects.toThrow("REDIRECT /admin/session-expired");
  });

  it("rejects enabling AI without provider, model, or moneyCapVnd >= 1 before calling the API", async () => {
    const fetch = api(200, SAMPLE_POLICY);

    expect(
      await updateAiPolicyAction(
        { etag: '"1"', enabled: true, provider: "", model: "gpt-5", moneyCapVnd: 100000, reason: "Bật." },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await updateAiPolicyAction(
        { etag: '"1"', enabled: true, provider: "openai", model: "", moneyCapVnd: 100000, reason: "Bật." },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await updateAiPolicyAction(
        { etag: '"1"', enabled: true, provider: "openai", model: "gpt-5", moneyCapVnd: null, reason: "Bật." },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await updateAiPolicyAction(
        { etag: '"1"', enabled: false, provider: null, model: null, moneyCapVnd: 0, reason: "Lưu." },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await updateAiPolicyAction(
        { etag: "", enabled: false, provider: null, model: null, moneyCapVnd: null, reason: "Lưu." },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(fetch).not.toHaveBeenCalled();
  });
});
