import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { createQueryClient } from "@/shared/api/queryClient";
import { json, mockApi, problem } from "@/shared/test/mockApi";
import { useAdminDivisionNames } from "./divisions";

function createWrapper() {
  const queryClient = createQueryClient();
  const defaults = queryClient.getDefaultOptions();
  queryClient.setDefaultOptions({
    queries: { ...defaults.queries, retry: false, gcTime: Infinity },
    mutations: { ...defaults.mutations, gcTime: Infinity },
  });
  function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }
  return Wrapper;
}

const DANANG = { code: "48", name: "Đà Nẵng", level: "PROVINCE", provinceCode: null } as const;
const HAICHAU = { code: "20195", name: "Phường Hải Châu", level: "WARD", provinceCode: "48" } as const;
const HANOI = { code: "01", name: "Thành phố Hà Nội", level: "PROVINCE", provinceCode: null } as const;

describe("useAdminDivisionNames", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("stays idle when no codes are provided", async () => {
    server = mockApi({});
    const { result } = await renderHook(() => useAdminDivisionNames([null, undefined, "  "]), {
      wrapper: createWrapper(),
    });
    expect(result.current.isLoading).toBe(false);
    expect(result.current.names).toEqual({});
    expect(server.requests).toHaveLength(0);
  });

  it("looks up ward and province names using explode:false comma-separated codes", async () => {
    const requestedCodes: string[] = [];
    server = mockApi({
      "GET /admin-divisions": (request) => {
        const raw = new URL(request.url).searchParams.get("codes") ?? "";
        requestedCodes.push(raw);
        const set = new Set(raw.split(",").filter(Boolean));
        const items = [DANANG, HAICHAU, HANOI].filter((item) => set.has(item.code));
        return json(200, { catalogVersion: "2025-07-v1", items, nextCursor: null });
      },
    });

    const { result } = await renderHook(() => useAdminDivisionNames(["20195", "01", "20195"]), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.names).toEqual({
      "01": "Thành phố Hà Nội",
      "20195": "Phường Hải Châu, Đà Nẵng",
    });
    expect(requestedCodes).toEqual(["01,20195", "48"]);
    expect(server.unexpected).toEqual([]);
  });

  it("chunks lookups past 50 codes per contract limit and degrades gracefully if missing", async () => {
    const codes = Array.from({ length: 51 }, (_, i) => String(10001 + i));
    const batches: number[] = [];
    server = mockApi({
      "GET /admin-divisions": (request) => {
        const raw = new URL(request.url).searchParams.get("codes") ?? "";
        const batch = raw.split(",").filter(Boolean);
        batches.push(batch.length);
        return json(200, {
          catalogVersion: "2025-07-v1",
          items: batch
            .filter((code) => code !== "10051")
            .map((code) => ({ code, name: `Xã ${code}`, level: "WARD", provinceCode: null })),
          nextCursor: null,
        });
      },
    });

    const { result } = await renderHook(() => useAdminDivisionNames(codes), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(batches).toEqual([50, 1]);
    expect(result.current.names["10001"]).toBe("Xã 10001");
    expect(result.current.names["10051"]).toBeUndefined();
  });

  it("fails softly without crashing when lookup errors", async () => {
    server = mockApi({
      "GET /admin-divisions": () => problem(500, "INTERNAL", "Lỗi máy chủ."),
    });
    const { result } = await renderHook(() => useAdminDivisionNames(["20195"]), { wrapper: createWrapper() });
    await waitFor(() => expect(result.current.isLoading).toBe(false));
    expect(result.current.names).toEqual({});
  });
});
