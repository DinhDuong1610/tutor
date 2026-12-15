import { newIdempotencyKey } from "@tutorbridge/shared";
import { afterEach, describe, expect, it, vi } from "vitest";
import { addMonthsIsoDate, parseIsoDate, toIsoDateString, todayVietnamIsoDate } from "./status";

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (name: string) => (name === "tb_session" ? { name, value: "t".repeat(43) } : undefined) }),
  headers: async () => new Headers(),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const { decideVerification } = await import("./actions");

const VERIFICATION = "2d9e6b50-4c73-4caf-9c65-8f3b2e4d1032";
const VERSION = "7f3a9c21-1b2c-4d3e-8f4a-5b6c7d8e9f00";
// Made at run time: a fixed 32-hex literal reads as an API key to the secrets scan (Codex, #291).
const KEY = newIdempotencyKey();
const input = {
  verificationId: VERIFICATION,
  profileVersionId: VERSION,
  etag: '"3"',
  result: "VERIFIED" as const,
  scope: "Toán 8, đại số",
  reason: "Bằng tốt nghiệp sư phạm Toán khớp phạm vi.",
};

function relativeDate(monthsOffset: number): string {
  const today = parseIsoDate(todayVietnamIsoDate())!;
  return toIsoDateString(addMonthsIsoDate(today, monthsOffset));
}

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

const problem = (status: number, code: string, title: string) => ({
  type: `urn:tutorbridge:problem:${code}`,
  title,
  status,
  code,
  detail: title,
  traceId: "0".repeat(32),
});

describe("decideVerification (AD04)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the exact version, the result, scope and reason with If-Match and the key", async () => {
    const fetch = api(200, { id: VERIFICATION, profileVersionId: VERSION, assignedTo: null, status: "VERIFIED", scope: "Toán 8, đại số", revision: 4 });

    const answer = await decideVerification(input, KEY);

    expect(answer).toEqual({ state: "confirmed", data: { status: "VERIFIED", scope: "Toán 8, đại số" } });
    const request = fetch.mock.calls[0][0];
    expect(request.method).toBe("POST");
    expect(new URL(request.url).pathname).toBe(`/api/v1/admin/verifications/${VERIFICATION}/decision`);
    expect(request.headers.get("If-Match")).toBe('"3"');
    expect(request.headers.get("Idempotency-Key")).toBe(KEY);
    expect(await request.json()).toEqual({
      profileVersionId: VERSION,
      result: "VERIFIED",
      scope: "Toán 8, đại số",
      reason: "Bằng tốt nghiệp sư phạm Toán khớp phạm vi.",
    });
  });

  it("sends verifiedKinds and criminalRecordIssuedOn and returns VerificationRecord.verifiedKinds (CR-017)", async () => {
    const issuedOn = relativeDate(-3);
    const fetch = api(200, {
      id: VERIFICATION,
      profileVersionId: VERSION,
      assignedTo: null,
      status: "VERIFIED",
      scope: "Toán 8, đại số",
      revision: 4,
      verifiedKinds: ["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"],
    });

    const answer = await decideVerification(
      {
        ...input,
        verifiedKinds: ["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"],
        criminalRecordIssuedOn: issuedOn,
      },
      KEY,
    );

    expect(answer).toEqual({
      state: "confirmed",
      data: {
        status: "VERIFIED",
        scope: "Toán 8, đại số",
        verifiedKinds: ["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"],
      },
    });
    const request = fetch.mock.calls[0][0];
    expect(await request.json()).toEqual({
      profileVersionId: VERSION,
      result: "VERIFIED",
      scope: "Toán 8, đại số",
      reason: "Bằng tốt nghiệp sư phạm Toán khớp phạm vi.",
      verifiedKinds: ["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"],
      criminalRecordIssuedOn: issuedOn,
    });
  });

  it("never sends what the form would refuse", async () => {
    const fetch = api(200, {});
    expect(await decideVerification({ ...input, reason: "   " }, KEY)).toMatchObject({ state: "failed" });
    expect(await decideVerification({ ...input, result: "NEEDS_INFO", verifiedKinds: ["DEGREE"] }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(await decideVerification({ ...input, verifiedKinds: ["CRIMINAL_RECORD"] }, KEY)).toMatchObject({
      state: "failed",
    });
    expect(
      await decideVerification(
        { ...input, verifiedKinds: ["CRIMINAL_RECORD"], criminalRecordIssuedOn: relativeDate(1) },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await decideVerification(
        { ...input, verifiedKinds: ["CRIMINAL_RECORD"], criminalRecordIssuedOn: relativeDate(-12) },
        KEY,
      ),
    ).toMatchObject({ state: "failed" });
    expect(
      await decideVerification({ ...input, verifiedKinds: ["DEGREE"], criminalRecordIssuedOn: relativeDate(-1) }, KEY),
    ).toMatchObject({ state: "failed" });
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tells a stale revision and a superseded version apart for the form", async () => {
    api(412, problem(412, "VERSION_CONFLICT", "Dữ liệu đã thay đổi."));
    expect(await decideVerification(input, KEY)).toMatchObject({ state: "failed", kind: "stale" });
    const superseded = "Hồ sơ đã có phiên bản mới trong lúc bạn xem. Kết quả chưa được ghi. Tải lại để thẩm định đúng phiên bản.";
    api(409, problem(409, "VERIFICATION_SUPERSEDED", superseded));
    expect(await decideVerification(input, KEY)).toMatchObject({ state: "failed", code: "VERIFICATION_SUPERSEDED", title: superseded });
  });

  it("a 5xx is an unknown outcome and a 401 ends the session", async () => {
    api(503, problem(503, "SERVICE_BUSY", "Bận."));
    expect(await decideVerification(input, KEY)).toEqual({ state: "unknown" });
    api(401, problem(401, "AUTHENTICATION_REQUIRED", "Hết phiên."));
    await expect(decideVerification(input, KEY)).rejects.toThrow("REDIRECT /admin/session-expired");
  });
});
