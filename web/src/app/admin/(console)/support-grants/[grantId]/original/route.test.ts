import { NextRequest } from "next/server";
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

const { GET } = await import("./route");

const GRANT_ID = "55555555-5555-5555-5555-555555555555";
const URL_OF = (id = GRANT_ID) => `http://localhost:3000/admin/support-grants/${id}/original`;
const contextOf = (grantId = GRANT_ID) => ({ params: Promise.resolve({ grantId }) });

function api(originalResponse: () => Response) {
  const fetch = vi.fn(async (request: Request) =>
    new URL(request.url).pathname.endsWith("/admin/session") ? new Response("{}", { status: 200 }) : originalResponse(),
  );
  vi.stubGlobal("fetch", fetch);
  return fetch;
}

describe("support original read proxy (readSupportOriginal, INV-04)", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("verifies session and streams PDF inline without caching", async () => {
    const fetch = api(
      () => new Response(new Uint8Array([37, 80, 68, 70]), { status: 200, headers: { "Content-Type": "application/pdf" } }),
    );

    const response = await GET(new NextRequest(URL_OF()), contextOf());

    expect(response.status).toBe(200);
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([37, 80, 68, 70]));
    expect(response.headers.get("Content-Type")).toBe("application/pdf");
    expect(response.headers.get("Content-Disposition")).toBe("inline");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(fetch.mock.calls.map(([req]) => new URL(req.url).pathname)).toEqual([
      "/api/v1/admin/session",
      `/api/v1/support/grants/${GRANT_ID}/original`,
    ]);
  });

  it("downgrades active/HTML content types to application/octet-stream", async () => {
    api(() => new Response("<html><script>alert(1)</script></html>", { status: 200, headers: { "Content-Type": "text/html" } }));
    const response = await GET(new NextRequest(URL_OF()), contextOf());
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/octet-stream");
  });

  it.each([403, 404])("maps %i (expired, revoked, or unauthorized) to a bare 404 without details", async (status) => {
    api(() => new Response(JSON.stringify({ title: "secret material info" }), { status }));
    const response = await GET(new NextRequest(URL_OF()), contextOf());
    expect(response.status).toBe(404);
    expect(await response.text()).toBe("Không tìm thấy tài liệu hoặc quyền tạm đã hết hạn, bị thu hồi.");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("rejects malformed grantId after checking session without calling the API", async () => {
    const fetch = api(() => new Response("ok", { status: 200 }));
    const response = await GET(new NextRequest(URL_OF("not-a-uuid")), contextOf("not-a-uuid"));
    expect(response.status).toBe(404);
    expect(fetch.mock.calls).toHaveLength(1);
  });

  it("redirects 401 to session-expired and passes 429 cleanly", async () => {
    api(() => new Response("{}", { status: 401 }));
    const expired = await GET(new NextRequest(URL_OF()), contextOf());
    expect(expired.status).toBe(307);
    expect(expired.headers.get("Location")).toBe("http://localhost:3000/admin/session-expired");

    api(() => new Response("{}", { status: 429 }));
    const limited = await GET(new NextRequest(URL_OF()), contextOf());
    expect(limited.status).toBe(429);
  });
});
