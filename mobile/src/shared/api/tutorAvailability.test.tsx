import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { json, mockApi, problem } from "../test/mockApi";
import { createQueryClient } from "./queryClient";
import { useConfirmTutorAvailability } from "./tutorAvailability";

async function setup() {
  const queryClient = createQueryClient();
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    queries: { ...defaults.queries, retry: false, gcTime: Infinity },
    mutations: { ...defaults.mutations, gcTime: Infinity },
  });
  const invalidateSpy = jest.spyOn(queryClient, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
  const hook = await renderHook(() => useConfirmTutorAvailability(), { wrapper });
  return { ...hook, invalidateSpy };
}

describe("useConfirmTutorAvailability", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("posts confirmation with an Idempotency-Key, returns confirmedAt, and invalidates tutor queries", async () => {
    server = mockApi({
      "POST /me/tutor-calendar/confirmation": () =>
        json(200, { confirmedAt: "2026-12-16T03:00:00Z" }),
    });

    const { result, invalidateSpy } = await setup();

    await act(() => result.current.submit());
    await waitFor(() => expect(result.current.state).toBe("confirmed"));

    expect(result.current.result).toEqual({ confirmedAt: "2026-12-16T03:00:00Z" });
    expect(server.requests).toHaveLength(1);
    expect(server.requests[0].headers.get("Idempotency-Key")).toMatch(/^[0-9a-f]{32}$/);
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["tutor-calendar"] });
    expect(invalidateSpy).toHaveBeenCalledWith({ queryKey: ["tutor-home"] });
    expect(server.unexpected).toEqual([]);
  });

  it("keeps the same Idempotency-Key when retrying after an unknown outcome", async () => {
    let attempts = 0;
    server = mockApi({
      "GET /operations": () => problem(404, "OPERATION_NOT_FOUND", "Không tìm thấy thao tác."),
      "POST /me/tutor-calendar/confirmation": () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError("Network request failed");
        return json(200, { confirmedAt: "2026-12-16T03:05:00Z" });
      },
    });

    const { result } = await setup();

    await act(() => result.current.submit());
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

  it("reports known 4xx failures (e.g. calendar not found) without retrying automatically", async () => {
    server = mockApi({
      "POST /me/tutor-calendar/confirmation": () =>
        problem(404, "CALENDAR_NOT_FOUND", "Bạn chưa lưu lịch rảnh."),
    });

    const { result } = await setup();

    await act(() => result.current.submit());
    await waitFor(() => expect(result.current.state).toBe("failed"));

    expect(result.current.error?.code).toBe("CALENDAR_NOT_FOUND");
    expect(server.requests).toHaveLength(1);
  });
});
