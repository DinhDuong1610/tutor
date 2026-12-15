import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { createClient } from "./client";
import { useCommand } from "./command";
import { ApiError, UnknownOutcomeError, call, callWithEtag } from "./errors";
import { createQueryClient, shouldRetryRead, watchSessionEnd } from "./queryClient";
import { json, mockApi, problem } from "../test/mockApi";

const PROBLEM = {
  type: "urn:tutorbridge:problem:VALIDATION_FAILED",
  title: "Dữ liệu chưa hợp lệ.",
  status: 422,
  code: "VALIDATION_FAILED",
  detail: "Dữ liệu chưa hợp lệ.",
  traceId: "0123456789abcdef0123456789abcdef",
  fields: [{ path: "displayName", message: "Nhập tên hiển thị." }],
};

function respond(status: number, body?: unknown, contentType = "application/json") {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { "Content-Type": contentType },
  });
}

describe("client", () => {
  it("sends the session as a bearer token", async () => {
    const requests: Request[] = [];
    const client = createClient({
      baseUrl: "https://api.test/api/v1",
      token: () => "session-token",
      fetch: async (request) => {
        requests.push(request);
        return respond(200, { items: [], nextCursor: null });
      },
    });

    await client.GET("/students", {});

    expect(requests[0].headers.get("Authorization")).toBe("Bearer session-token");
  });

  it("sends no Authorization header when signed out", async () => {
    const requests: Request[] = [];
    const client = createClient({
      baseUrl: "https://api.test/api/v1",
      token: async () => null,
      fetch: async (request) => {
        requests.push(request);
        return respond(200, { items: [], nextCursor: null });
      },
    });

    await client.GET("/students", {});

    expect(requests[0].headers.has("Authorization")).toBe(false);
  });
});

describe("call", () => {
  const client = (answer: () => Promise<Response>) =>
    createClient({ baseUrl: "https://api.test/api/v1", token: () => null, fetch: answer });

  it("returns the data of a successful answer", async () => {
    const page = await call(client(async () => respond(200, { items: [], nextCursor: null })).GET("/students", {}));
    expect(page).toEqual({ items: [], nextCursor: null });
  });

  it("turns a problem into an ApiError with its kind and field messages", async () => {
    const failing = client(async () => respond(422, PROBLEM, "application/problem+json"));

    const error = await call(failing.GET("/students", {})).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe("invalid");
    expect((error as ApiError).code).toBe("VALIDATION_FAILED");
    expect((error as ApiError).fields).toEqual({ displayName: "Nhập tên hiển thị." });
  });

  it("treats a lost connection as an unknown outcome", async () => {
    const offline = client(async () => {
      throw new TypeError("Network request failed");
    });

    await expect(call(offline.GET("/students", {}))).rejects.toBeInstanceOf(UnknownOutcomeError);
  });

  it("treats a gateway page without a problem as an unknown outcome", async () => {
    const gateway = client(async () => respond(502, undefined, "text/html"));

    await expect(call(gateway.GET("/students", {}))).rejects.toBeInstanceOf(UnknownOutcomeError);
  });

  it("parses integer Retry-After seconds onto ApiError and ignores invalid headers", async () => {
    const withRetryAfter = client(async () =>
      new Response(JSON.stringify({ ...PROBLEM, status: 409, code: "EMBEDDING_PENDING", fields: undefined }), {
        status: 409,
        headers: { "Content-Type": "application/problem+json", "Retry-After": "7" },
      }),
    );
    const error = await call(withRetryAfter.GET("/students", {})).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).retryAfterSeconds).toBe(7);

    const invalidRetryAfter = client(async () =>
      new Response(JSON.stringify({ ...PROBLEM, status: 429, code: "RATE_LIMITED", fields: undefined }), {
        status: 429,
        headers: { "Content-Type": "application/problem+json", "Retry-After": "0" },
      }),
    );
    const ignored = await call(invalidRetryAfter.GET("/students", {})).catch((e: unknown) => e);
    expect(ignored).toBeInstanceOf(ApiError);
    expect((ignored as ApiError).retryAfterSeconds).toBeUndefined();
  });
});

describe("callWithEtag", () => {
  const client = (answer: () => Promise<Response>) =>
    createClient({ baseUrl: "https://api.test/api/v1", token: () => null, fetch: answer });
  const STUDENT = { id: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10", displayName: "Minh An", grade: 8, revision: 3 };
  const withEtag = (etag: string | null) => async () =>
    new Response(JSON.stringify(STUDENT), {
      status: 200,
      headers: { "Content-Type": "application/json", ...(etag ? { ETag: etag } : {}) },
    });
  const params = { params: { path: { studentId: STUDENT.id } } };

  it("returns the data with the resource's strong ETag, as the server sent it", async () => {
    const result = await callWithEtag(client(withEtag('"3"')).GET("/students/{studentId}", params));

    expect(result).toEqual({ data: STUDENT, etag: '"3"' });
  });

  it("refuses an answer without an ETag instead of guessing one", async () => {
    await expect(callWithEtag(client(withEtag(null)).GET("/students/{studentId}", params))).rejects.toThrow(
      "The answer has no ETag",
    );
  });

  it("classifies failures exactly like call", async () => {
    const forbidden = client(async () => respond(403, { ...PROBLEM, status: 403, code: "FORBIDDEN" }, "application/problem+json"));
    const error = await callWithEtag(forbidden.GET("/students/{studentId}", params)).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).kind).toBe("forbidden");

    const offline = client(async () => {
      throw new TypeError("Network request failed");
    });
    await expect(callWithEtag(offline.GET("/students/{studentId}", params))).rejects.toBeInstanceOf(UnknownOutcomeError);
  });
});

describe("read retry", () => {
  const problem = (status: number) => new ApiError({ ...PROBLEM, status });

  it("retries lost connections and server errors, at most twice", () => {
    expect(shouldRetryRead(0, new UnknownOutcomeError())).toBe(true);
    expect(shouldRetryRead(1, problem(500))).toBe(true);
    expect(shouldRetryRead(2, new UnknownOutcomeError())).toBe(false);
  });

  it("does not retry answers that will not change", () => {
    for (const status of [401, 403, 404, 409, 412, 422, 429]) {
      expect(shouldRetryRead(0, problem(status))).toBe(false);
    }
  });
});

describe("useCommand", () => {
  function setup(send: jest.Mock) {
    // The app's defaults, except that an unmounted mutation schedules no 5 minute cleanup
    // timer, which would keep Jest running after the tests.
    const queryClient = createQueryClient();
    const defaults = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({ ...defaults, mutations: { ...defaults.mutations, gcTime: Infinity } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return renderHook(() => useCommand<{ name: string }, { id: string }>(send), { wrapper });
  }

  it("keeps the same key when retrying an unknown outcome, then confirms", async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new UnknownOutcomeError())
      .mockResolvedValueOnce({ id: "s1" });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("unknown"));
    expect(send).toHaveBeenCalledTimes(1);

    await act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toBe("confirmed"));

    expect(send).toHaveBeenCalledTimes(2);
    const [firstKey, secondKey] = send.mock.calls.map((args) => args[1]);
    expect(firstKey).toMatch(/^[0-9a-f]{32}$/);
    expect(secondKey).toBe(firstKey);
    expect(send.mock.calls[1][0]).toEqual({ name: "Minh" });
    expect(result.current.result).toEqual({ id: "s1" });
  });

  it("uses a new key for the next action after a confirmed one", async () => {
    const send = jest.fn().mockResolvedValue({ id: "s1" });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await act(() => result.current.submit({ name: "Lan" }));

    expect(send.mock.calls[1][1]).not.toBe(send.mock.calls[0][1]);
  });

  it("reports a known failure with its problem and uses a new key next time", async () => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new ApiError(PROBLEM))
      .mockResolvedValueOnce({ id: "s1" });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "" }));
    await waitFor(() => expect(result.current.state).toBe("failed"));
    expect(result.current.error?.fields).toEqual({ displayName: "Nhập tên hiển thị." });
    expect(send).toHaveBeenCalledTimes(1);

    await act(() => result.current.submit({ name: "Minh" }));

    expect(send.mock.calls[1][1]).not.toBe(send.mock.calls[0][1]);
    await waitFor(() => expect(result.current.state).toBe("confirmed"));
  });

  it.each([
    [500, "INTERNAL_ERROR"],
    [503, "SERVICE_BUSY"],
  ])("treats a %i problem as an unknown outcome and retries with the same key", async (status, code) => {
    const send = jest
      .fn()
      .mockRejectedValueOnce(new ApiError({ ...PROBLEM, status, code, fields: undefined }))
      .mockResolvedValueOnce({ id: "s1" });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("unknown"));
    expect(result.current.error).toBeNull();

    await act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toBe("confirmed"));
    expect(send.mock.calls[1][1]).toBe(send.mock.calls[0][1]);
  });

  it("shows sending while the server has not answered", async () => {
    let answer: (value: { id: string }) => void = () => undefined;
    const send = jest.fn(() => new Promise<{ id: string }>((resolve) => (answer = resolve)));
    const { result } = await setup(send);

    await act(() => {
      void result.current.submit({ name: "Minh" });
    });
    await waitFor(() => expect(result.current.state).toBe("sending"));

    await act(async () => answer({ id: "s1" }));
    await waitFor(() => expect(result.current.state).toBe("confirmed"));
  });
});

describe("useCommand with a command status lookup (TX16, #75)", () => {
  const KEY = /^[0-9a-f]{32}$/;
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  function setup(send: jest.Mock, commandType: string | ((input: { name: string }) => string) = "CREATE_STUDENT") {
    const queryClient = createQueryClient();
    const defaults = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({ ...defaults, mutations: { ...defaults.mutations, gcTime: Infinity } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return renderHook(() => useCommand<{ name: string }, { id: string }>(send, { commandType }), { wrapper });
  }

  const status = (state: string, extra: Record<string, unknown> = {}) =>
    json(200, {
      operationId: "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d",
      commandType: "CREATE_STUDENT",
      state,
      resultType: null,
      resultId: null,
      errorCode: null,
      expiresAt: "2026-12-07T00:00:00Z",
      ...extra,
    });

  it("a lost answer of a command that succeeded resends the same key and shows the first result", async () => {
    server = mockApi({ "GET /operations": () => status("SUCCEEDED", { resultType: "STUDENT", resultId: "0b7c4f3e-2a51-4a8e-9a43-6d1f0c2b9e10" }) });
    const send = jest.fn().mockRejectedValueOnce(new UnknownOutcomeError()).mockResolvedValueOnce({ id: "s1" });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("confirmed"));

    expect(result.current.result).toEqual({ id: "s1" });
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[0][1]).toMatch(KEY);
    expect(send.mock.calls[1][1]).toBe(send.mock.calls[0][1]);
    const lookup = new URL(server.requests[0].url);
    expect(lookup.pathname).toBe("/api/v1/operations");
    expect(lookup.searchParams.get("commandType")).toBe("CREATE_STUDENT");
    expect(lookup.searchParams.get("idempotencyKey")).toBe(send.mock.calls[0][1]);
  });

  it("a receipt stored as FAILED is a known failure with its code, and the next action uses a new key", async () => {
    server = mockApi({ "GET /operations": () => status("FAILED", { errorCode: "OFFER_EXPIRED" }) });
    const send = jest.fn().mockRejectedValueOnce(new UnknownOutcomeError()).mockResolvedValueOnce({ id: "s1" });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("failed"));
    expect(result.current.error?.code).toBe("OFFER_EXPIRED");
    expect(result.current.error?.problem.title).toBe("Không thực hiện được. Vui lòng thử lại.");
    expect(send).toHaveBeenCalledTimes(1);

    await act(() => result.current.submit({ name: "Minh" }));
    expect(send.mock.calls[1][1]).not.toBe(send.mock.calls[0][1]);
  });

  it.each([
    ["still processing", () => status("PROCESSING")],
    ["not found (never committed, or not yet)", () => problem(404, "OPERATION_NOT_FOUND", "Không tìm thấy thao tác.")],
    ["a lookup that fails itself", () => problem(503, "SERVICE_BUSY", "Dịch vụ tạm gián đoạn.")],
  ])("%s keeps the outcome unknown, and the retry looks again before resending the same key", async (_name, answer) => {
    let lookups = 0;
    server = mockApi({ "GET /operations": () => (++lookups === 1 ? answer() : status("SUCCEEDED")) });
    const send = jest
      .fn()
      .mockRejectedValueOnce(new UnknownOutcomeError())
      .mockRejectedValueOnce(new UnknownOutcomeError())
      .mockResolvedValueOnce({ id: "s1" });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("unknown"));
    expect(send).toHaveBeenCalledTimes(1);

    await act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toBe("confirmed"));
    expect(lookups).toBe(2);
    expect(new Set(send.mock.calls.map((args) => args[1])).size).toBe(1);
  });

  it("a lookup that answers 401 ends the session instead of showing an unknown outcome", async () => {
    server = mockApi({ "GET /operations": () => problem(401, "AUTHENTICATION_REQUIRED", "Phiên đăng nhập đã hết.") });
    const queryClient = createQueryClient();
    const defaults = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({ ...defaults, mutations: { ...defaults.mutations, gcTime: Infinity } });
    const onEnd = jest.fn();
    const stop = watchSessionEnd(queryClient, onEnd);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    const send = jest.fn().mockRejectedValueOnce(new UnknownOutcomeError());
    const { result } = await renderHook(
      () => useCommand<{ name: string }, { id: string }>(send, { commandType: "CREATE_STUDENT" }),
      { wrapper },
    );

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("failed"));
    expect(result.current.error?.kind).toBe("session-expired");
    expect(onEnd).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    stop();
  });

  it("takes the command type from the input when one hook sends two commands", async () => {
    server = mockApi({ "GET /operations": () => problem(404, "OPERATION_NOT_FOUND", "Không tìm thấy thao tác.") });
    const send = jest.fn().mockRejectedValueOnce(new UnknownOutcomeError());
    const { result } = await setup(send, (input) => (input.name === "" ? "CREATE_NEED_DRAFT" : "UPDATE_NEED_DRAFT"));

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("unknown"));
    expect(new URL(server.requests[0].url).searchParams.get("commandType")).toBe("UPDATE_NEED_DRAFT");
  });

  it("a known answer is never looked up", async () => {
    server = mockApi({});
    const send = jest.fn().mockRejectedValueOnce(new ApiError(PROBLEM));
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "" }));
    await waitFor(() => expect(result.current.state).toBe("failed"));
    expect(server.requests).toHaveLength(0);
  });
});

describe("useCommand with X-Operation-Id (GET /operations/{operationId})", () => {
  const KEY = /^[0-9a-f]{32}$/;
  const OP_ID = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  function setup(send: jest.Mock) {
    const queryClient = createQueryClient();
    const defaults = queryClient.getDefaultOptions();
    queryClient.setDefaultOptions({ ...defaults, mutations: { ...defaults.mutations, gcTime: Infinity } });
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    );
    return renderHook(() => useCommand<{ name: string }, { id: string }>(send), { wrapper });
  }

  const client = (answer: () => Promise<Response>) =>
    createClient({ baseUrl: "https://api.test/api/v1", token: () => null, fetch: answer });

  it("extracts X-Operation-Id from 5xx responses and resolves SUCCEEDED via GET /operations/{operationId} without commandType", async () => {
    let posts = 0;
    server = mockApi({
      "GET /operations/{operationId}": (req) => {
        expect(new URL(req.url).pathname).toBe(`/api/v1/operations/${OP_ID}`);
        return json(200, {
          operationId: OP_ID,
          commandType: "UNKNOWN_TO_CLIENT",
          state: "SUCCEEDED",
          resultType: "STUDENT",
          resultId: "s1",
          errorCode: null,
          expiresAt: "2026-12-07T00:00:00Z",
        });
      },
    });
    const apiClient = client(async () => {
      posts += 1;
      if (posts === 1) {
        return new Response(JSON.stringify({ ...PROBLEM, status: 503, code: "SERVICE_BUSY" }), {
          status: 503,
          headers: { "Content-Type": "application/problem+json", "X-Operation-Id": OP_ID },
        });
      }
      return respond(200, { id: "s1" });
    });

    const keys: string[] = [];
    const send = jest.fn((input: { name: string }, key: string) => {
      keys.push(key);
      return call(
        apiClient.POST("/students", {
          params: { header: { "Idempotency-Key": key } },
          body: { displayName: input.name, grade: 8, shortGoal: "" },
        }),
      );
    });
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("confirmed"));
    expect(result.current.result).toEqual({ id: "s1" });
    expect(send).toHaveBeenCalledTimes(2);
    expect(keys[0]).toMatch(KEY);
    expect(keys[1]).toBe(keys[0]);
    expect(server.requests).toHaveLength(1);
  });

  it("handles FAILED receipt from GET /operations/{operationId} and PROCESSING/404 retry preserving operationId", async () => {
    let lookups = 0;
    server = mockApi({
      "GET /operations/{operationId}": () => {
        lookups += 1;
        if (lookups === 1) {
          return json(200, {
            operationId: OP_ID,
            commandType: "ANY",
            state: "PROCESSING",
            resultType: null,
            resultId: null,
            errorCode: null,
            expiresAt: "2026-12-07T00:00:00Z",
          });
        }
        return json(200, {
          operationId: OP_ID,
          commandType: "ANY",
          state: "FAILED",
          resultType: null,
          resultId: null,
          errorCode: "STALE_REVISION",
          expiresAt: "2026-12-07T00:00:00Z",
        });
      },
    });
    const send = jest
      .fn()
      .mockRejectedValueOnce(new UnknownOutcomeError(new Error("503"), OP_ID))
      .mockRejectedValueOnce(new UnknownOutcomeError(new TypeError("offline")));
    const { result } = await setup(send);

    await act(() => result.current.submit({ name: "Minh" }));
    await waitFor(() => expect(result.current.state).toBe("unknown"));

    await act(() => result.current.retry());
    await waitFor(() => expect(result.current.state).toBe("failed"));
    expect(result.current.error?.code).toBe("STALE_REVISION");
    expect(lookups).toBe(2);
    expect(send.mock.calls[1][1]).toBe(send.mock.calls[0][1]);
  });
});
