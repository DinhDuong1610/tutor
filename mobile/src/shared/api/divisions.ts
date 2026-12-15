import { useInfiniteQuery } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { api } from "./client";
import { call } from "./errors";

export type AdminDivision = components["schemas"]["AdminDivision"];
export type AdminDivisionPage = components["schemas"]["AdminDivisionPage"];

/** Contract Limit maxItems = 50 (contracts/openapi.yaml). */
export const DEFAULT_ADMIN_DIVISIONS_LIMIT = 50;

const PROVINCE_CODE_PATTERN = /^[0-9]{2}$/;

export type UseAdminDivisionsOptions = {
  /** 2-digit province code to load wards for; omit to load provinces. */
  provinceCode?: string | null;
  /** Optional guard so ward queries stay idle until a valid provinceCode is chosen. */
  level?: "PROVINCE" | "WARD";
  /** Page size (1..50, defaults to 50). */
  limit?: number;
  enabled?: boolean;
};

export const ADMIN_DIVISIONS_KEY = ["admin-divisions"] as const;

export function adminDivisionsKey(provinceCode?: string | null, limit = DEFAULT_ADMIN_DIVISIONS_LIMIT) {
  return [...ADMIN_DIVISIONS_KEY, provinceCode ?? "provinces", limit] as const;
}

function clampLimit(limit: number | undefined): number {
  if (limit === undefined || !Number.isFinite(limit)) return DEFAULT_ADMIN_DIVISIONS_LIMIT;
  return Math.max(1, Math.min(DEFAULT_ADMIN_DIVISIONS_LIMIT, Math.trunc(limit)));
}

/**
 * listAdminDivisions (CR-017, TX01): cursor-paginated read of provinces (when `provinceCode` is absent)
 * or wards/communes of one province (when `provinceCode` is a 2-digit code).
 */
export function useAdminDivisions(options: UseAdminDivisionsOptions = {}) {
  const limit = clampLimit(options.limit);
  const resolvedProvinceCode =
    options.level === "PROVINCE" ? undefined : (options.provinceCode ?? undefined) || undefined;
  const hasValidProvinceCode =
    resolvedProvinceCode !== undefined && PROVINCE_CODE_PATTERN.test(resolvedProvinceCode);
  const enabled =
    (options.enabled ?? true) &&
    (options.level === "WARD"
      ? hasValidProvinceCode
      : resolvedProvinceCode === undefined || hasValidProvinceCode);

  const query = useInfiniteQuery({
    queryKey: adminDivisionsKey(resolvedProvinceCode, limit),
    initialPageParam: null as string | null,
    enabled,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/admin-divisions", {
          params: {
            query: {
              ...(resolvedProvinceCode ? { provinceCode: resolvedProvinceCode } : {}),
              limit,
              ...(pageParam ? { cursor: pageParam } : {}),
            },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });

  const items = query.data?.pages.flatMap((page) => page.items) ?? [];
  const catalogVersion = query.data?.pages[0]?.catalogVersion;

  return {
    ...query,
    items,
    catalogVersion,
  };
}
