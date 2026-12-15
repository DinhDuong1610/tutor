import { QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react-native";
import type { ReactNode } from "react";
import { json, mockApi, problem } from "../test/mockApi";
import { useAdminDivisions } from "./divisions";
import { ApiError } from "./errors";
import { createQueryClient } from "./queryClient";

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

const HANOI = { code: "01", name: "Thành phố Hà Nội", level: "PROVINCE", provinceCode: null } as const;
const HCM = { code: "79", name: "Thành phố Hồ Chí Minh", level: "PROVINCE", provinceCode: null } as const;
const BEN_NGHE = { code: "26734", name: "Phường Bến Nghé", level: "WARD", provinceCode: "79" } as const;
const DAKAO = { code: "26737", name: "Phường Đa Kao", level: "WARD", provinceCode: "79" } as const;

describe("useAdminDivisions", () => {
  let server: ReturnType<typeof mockApi>;
  afterEach(() => server.restore());

  it("loads provinces without provinceCode and flattens cursor pages", async () => {
    server = mockApi({
      "GET /admin-divisions": (request) => {
        const url = new URL(request.url);
        expect(url.searchParams.get("provinceCode")).toBeNull();
        expect(url.searchParams.get("limit")).toBe("1");
        const cursor = url.searchParams.get("cursor");
        if (!cursor) {
          return json(200, { catalogVersion: "2025-07-v1", items: [HANOI], nextCursor: "c1" });
        }
        expect(cursor).toBe("c1");
        return json(200, { catalogVersion: "2025-07-v1", items: [HCM], nextCursor: null });
      },
    });

    const { result } = await renderHook(() => useAdminDivisions({ limit: 1 }), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(result.current.items).toEqual([HANOI]);
    expect(result.current.catalogVersion).toBe("2025-07-v1");
    expect(result.current.hasNextPage).toBe(true);

    await act(async () => {
      await result.current.fetchNextPage();
    });

    await waitFor(() => expect(result.current.items).toEqual([HANOI, HCM]));
    expect(result.current.hasNextPage).toBe(false);
    expect(server.unexpected).toEqual([]);
  });

  it("loads wards of a selected province and stays idle until ward provinceCode is valid", async () => {
    server = mockApi({
      "GET /admin-divisions": (request) => {
        const url = new URL(request.url);
        expect(url.searchParams.get("provinceCode")).toBe("79");
        return json(200, { catalogVersion: "2025-07-v1", items: [BEN_NGHE, DAKAO], nextCursor: null });
      },
    });

    const wrapper = createWrapper();
    const { result, rerender } = await renderHook(
      ({ provinceCode }: { provinceCode: string | null }) =>
        useAdminDivisions({ level: "WARD", provinceCode }),
      { initialProps: { provinceCode: null as string | null }, wrapper },
    );

    expect(result.current.fetchStatus).toBe("idle");
    expect(server.requests).toHaveLength(0);

    rerender({ provinceCode: "79" });
    await waitFor(() => expect(result.current.items).toEqual([BEN_NGHE, DAKAO]));
    expect(server.requests).toHaveLength(1);
    expect(server.unexpected).toEqual([]);
  });

  it("surfaces 404 unknown province as ApiError", async () => {
    server = mockApi({
      "GET /admin-divisions": () => problem(404, "DIVISION_NOT_FOUND", "Không tìm thấy tỉnh hoặc thành phố."),
    });

    const { result } = await renderHook(() => useAdminDivisions({ provinceCode: "99" }), {
      wrapper: createWrapper(),
    });

    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(result.current.error).toBeInstanceOf(ApiError);
    expect((result.current.error as ApiError).kind).toBe("not-found");
  });
});
