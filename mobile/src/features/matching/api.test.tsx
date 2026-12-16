import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { createQueryClient } from "@/shared/api/queryClient";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import {
  DEFAULT_EMBEDDING_RETRY_SECONDS,
  EMBEDDING_WAIT_MAX_MS,
  useCreateMatchingRun,
  useHideTutorForNeed,
  useTutorPublic,
  type CreateMatchingRunOptions,
  type MatchingRun,
} from "./api";

const NEED_ID = "3d9e6b5a-4c73-4caf-9c65-8f3b2e4d1a32";
const VERSION_ID = "4e0f7c6b-5d84-4dba-8d76-9a4c3f5e2b43";
const TUTOR_ID = "7b3c0f9e-8ab7-40ed-9a09-2d7f6c8b5e01";
const RUN_ID = "6a2b9e8d-7fa6-4fdc-8f98-1c6e5b7a4d65";

function makeRun(mode: "S" | "B" = "S"): MatchingRun {
  return {
    id: RUN_ID,
    needVersionId: VERSION_ID,
    mode,
    status: "COMPLETED",
    expiresAt: "2026-12-16T05:00:00Z",
    candidates: [],
    failureCode: null,
    studentCalendarVersionId: "0e6f3c2b-1dea-43b0-8d3c-5a0c9f1e8b98",
    algorithmVersion: mode === "S" ? "S-v2" : "B-v2",
  };
}

function embeddingPendingResponse(retryAfter?: string) {
  return new Response(
    JSON.stringify({
      type: "urn:tutorbridge:problem:EMBEDDING_PENDING",
      title: "Đang xử lý dữ liệu gợi ý AI. Vui lòng đợi.",
      status: 409,
      code: "EMBEDDING_PENDING",
      detail: "Need embedding is pending",
      traceId: "0123456789abcdef0123456789abcdef",
    }),
    {
      status: 409,
      headers: {
        "Content-Type": "application/problem+json",
        ...(retryAfter !== undefined ? { "Retry-After": retryAfter } : {}),
      },
    },
  );
}

function createWrapper() {
  const queryClient = createQueryClient();
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    queries: { ...defaults.queries, retry: false, gcTime: Infinity },
    mutations: { ...defaults.mutations, gcTime: Infinity },
  });
  return {
    queryClient,
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  };
}

describe("CR-017 matching API hooks", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  describe("useCreateMatchingRun mode S with 409 EMBEDDING_PENDING", () => {
    it("retries with the same Idempotency-Key according to Retry-After and succeeds", async () => {
      let currentTime = 0;
      const sleptMs: number[] = [];
      let attempts = 0;

      server = mockApi({
        "POST /needs/{needId}/matching-runs": async (request) => {
          attempts += 1;
          expect(await request.json()).toEqual({ mode: "S", needVersionId: VERSION_ID });
          if (attempts <= 2) {
            return embeddingPendingResponse(attempts === 1 ? "5" : undefined);
          }
          return json(202, makeRun("S"));
        },
      });

      const options: CreateMatchingRunOptions = {
        now: () => currentTime,
        sleep: async (ms) => {
          sleptMs.push(ms);
          currentTime += ms;
        },
      };

      const { wrapper } = createWrapper();
      const { result } = await renderHook(() => useCreateMatchingRun(options), { wrapper });

      await act(() => result.current.submit({ needId: NEED_ID, needVersionId: VERSION_ID, etag: '"2"', mode: "S" }));
      await waitFor(() => expect(result.current.state).toBe("confirmed"));

      expect(attempts).toBe(3);
      expect(sleptMs).toEqual([5000, DEFAULT_EMBEDDING_RETRY_SECONDS * 1000]);
      expect(result.current.result).toEqual(makeRun("S"));
      expect(result.current.embeddingState).toBe("idle");
      expect(result.current.embeddingTimedOut).toBe(false);
      expect(result.current.retryAttempt).toBe(2);

      const keys = server.requests.map((r) => r.headers.get("Idempotency-Key"));
      expect(keys).toHaveLength(3);
      expect(keys[0]).toMatch(/^[0-9a-f]{32}$/);
      expect(new Set(keys).size).toBe(1);
    });

    it("stops retrying past 2 minutes and exposes embeddingTimedOut so the screen can offer fallback B", async () => {
      let currentTime = 0;
      const sleptMs: number[] = [];

      server = mockApi({
        "POST /needs/{needId}/matching-runs": () => embeddingPendingResponse("45"),
      });

      const options: CreateMatchingRunOptions = {
        now: () => currentTime,
        sleep: async (ms) => {
          sleptMs.push(ms);
          currentTime += ms;
        },
      };

      const { wrapper } = createWrapper();
      const { result } = await renderHook(() => useCreateMatchingRun(options), { wrapper });

      await act(() => result.current.submit({ needId: NEED_ID, needVersionId: VERSION_ID, etag: '"2"', mode: "S" }));
      await waitFor(() => expect(result.current.state).toBe("failed"));

      // t=0 (+45s -> 45s), t=45s (+45s -> 90s), t=90s (+45s = 135s > 120s -> stop before exceeding 2 min)
      expect(sleptMs).toEqual([45_000, 45_000]);
      expect(server.requests).toHaveLength(3);
      expect(new Set(server.requests.map((r) => r.headers.get("Idempotency-Key"))).size).toBe(1);
      expect(result.current.embeddingState).toBe("timed_out");
      expect(result.current.embeddingTimedOut).toBe(true);
      expect(result.current.error?.code).toBe("EMBEDDING_PENDING");
      expect(EMBEDDING_WAIT_MAX_MS).toBe(120_000);
    });

    it("does not retry other 409 conflicts such as NEED_VERSION_CHANGED", async () => {
      server = mockApi({
        "POST /needs/{needId}/matching-runs": () =>
          problem(409, "NEED_VERSION_CHANGED", "Nhu cầu đã thay đổi."),
      });

      const { wrapper } = createWrapper();
      const { result } = await renderHook(() => useCreateMatchingRun(), { wrapper });

      await act(() => result.current.submit({ needId: NEED_ID, needVersionId: VERSION_ID, etag: '"2"', mode: "S" }));
      await waitFor(() => expect(result.current.state).toBe("failed"));

      expect(server.requests).toHaveLength(1);
      expect(result.current.error?.code).toBe("NEED_VERSION_CHANGED");
      expect(result.current.embeddingTimedOut).toBe(false);
    });

    it("cancels pending Retry-After timer cleanly when reset is called", async () => {
      jest.useFakeTimers();
      try {
        server = mockApi({
          "POST /needs/{needId}/matching-runs": () => embeddingPendingResponse("10"),
        });

        const { wrapper } = createWrapper();
        const { result } = await renderHook(() => useCreateMatchingRun(), { wrapper });

        await act(async () => {
          void result.current.submit({ needId: NEED_ID, needVersionId: VERSION_ID, etag: '"2"', mode: "S" });
        });

        await waitFor(() => expect(result.current.embeddingState).toBe("waiting"));
        expect(result.current.state).toBe("sending");
        expect(result.current.retryAfterSeconds).toBe(10);

        await act(async () => {
          result.current.reset();
        });

        await waitFor(() => expect(result.current.state).toBe("idle"));
        expect(result.current.embeddingState).toBe("idle");
        expect(result.current.embeddingTimedOut).toBe(false);
        expect(server.requests).toHaveLength(1);

        // Advancing timers after reset must not trigger another request.
        await act(async () => {
          jest.advanceTimersByTime(15_000);
        });
        expect(server.requests).toHaveLength(1);
      } finally {
        jest.useRealTimers();
      }
    });
  });

  describe("useHideTutorForNeed", () => {
    it("posts hidden tutor with Idempotency-Key and invalidates matching runs on 204", async () => {
      server = mockApi({
        "POST /needs/{needId}/hidden-tutors": async (request) => {
          expect(new URL(request.url).pathname).toBe(`/api/v1/needs/${NEED_ID}/hidden-tutors`);
          expect(await request.json()).toEqual({ tutorId: TUTOR_ID });
          return new Response(null, { status: 204 });
        },
      });

      const { queryClient, wrapper } = createWrapper();
      const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
      const { result } = await renderHook(() => useHideTutorForNeed(), { wrapper });

      await act(() => result.current.submit({ needId: NEED_ID, tutorId: TUTOR_ID }));
      await waitFor(() => expect(result.current.state).toBe("confirmed"));

      expect(server.requests[0].headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
      expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["matching-runs"] });
      expect(server.unexpected).toEqual([]);
    });

    it("preserves the same Idempotency-Key when retrying after an unknown outcome", async () => {
      let attempts = 0;
      server = mockApi({
        "GET /operations": () => problem(404, "OPERATION_NOT_FOUND", "Không tìm thấy thao tác."),
        "POST /needs/{needId}/hidden-tutors": () => {
          attempts += 1;
          if (attempts === 1) throw new TypeError("Network request failed");
          return new Response(null, { status: 204 });
        },
      });

      const { wrapper } = createWrapper();
      const { result } = await renderHook(() => useHideTutorForNeed(), { wrapper });

      await act(() => result.current.submit({ needId: NEED_ID, tutorId: TUTOR_ID }));
      await waitFor(() => expect(result.current.state).toBe("unknown"));

      await act(() => result.current.retry());
      await waitFor(() => expect(result.current.state).toBe("confirmed"));

      const posts = server.requests.filter((r) => r.method === "POST");
      expect(posts).toHaveLength(2);
      expect(posts[1].headers.get("Idempotency-Key")).toBe(
        posts[0].headers.get("Idempotency-Key"),
      );
      expect(server.unexpected).toEqual([]);
    });
  });

  describe("useTutorPublic", () => {
    const publicProfile = {
      tutorId: TUTOR_ID,
      profileVersionId: "8c4d1a0f-9bc8-41fe-8b1a-3e8a7d9c6f76",
      displayName: "Nguyễn Thị Lan",
      description: "Dạy đại số lớp 8.",
      rateVnd60: 250000,
      experienceMonths: 24,
      experienceLabel: "SELF_DECLARED" as const,
      verificationScopes: ["MATH8_ALGEBRA"],
    };

    it("passes runId query parameter only when provided and keeps cache separate from direct reads", async () => {
      server = mockApi({
        "GET /tutors/{tutorId}/public-profile": () => json(200, publicProfile),
      });

      const { wrapper } = createWrapper();
      const direct = await renderHook(() => useTutorPublic(TUTOR_ID), { wrapper });
      await waitFor(() => expect(direct.result.current.data?.displayName).toBe("Nguyễn Thị Lan"));

      const fromRun = await renderHook(() => useTutorPublic(TUTOR_ID, RUN_ID), { wrapper });
      await waitFor(() => expect(fromRun.result.current.data?.displayName).toBe("Nguyễn Thị Lan"));

      const emptyRun = await renderHook(() => useTutorPublic(TUTOR_ID, "  "), { wrapper });
      await waitFor(() => expect(emptyRun.result.current.data?.displayName).toBe("Nguyễn Thị Lan"));

      expect(server.requests).toHaveLength(2);
      expect(new URL(server.requests[0].url).search).toBe("");
      expect(new URL(server.requests[1].url).searchParams.get("runId")).toBe(RUN_ID);
      expect(server.unexpected).toEqual([]);
    });
  });
});
