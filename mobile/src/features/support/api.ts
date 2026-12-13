import { useInfiniteQuery } from "@tanstack/react-query";
import { api } from "@/shared/api/client";
import { call } from "@/shared/api/errors";

const PAGE_LIMIT = 50;

export const supportCasesKey = () => ["support", "cases"] as const;
export const pendingGrantRequestsKey = () => ["support", "grant-requests", "pending"] as const;

/** `listOwnOrAssignedCases` (COM02): cursor-paginated list of the caller's own support cases. */
export function useSupportCases(enabled = true) {
  return useInfiniteQuery({
    queryKey: supportCasesKey(),
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/support/cases", {
          params: { query: { limit: PAGE_LIMIT, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** `listPendingGrantRequests` (COM02 tab / D09): pending temporary access requests waiting for source owner approval. */
export function usePendingGrantRequests(enabled = true) {
  return useInfiniteQuery({
    queryKey: pendingGrantRequestsKey(),
    enabled,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/support/grant-requests", {
          params: { query: { limit: PAGE_LIMIT, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
}
