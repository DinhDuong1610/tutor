import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ADMIN_DIVISIONS_KEY, type AdminDivision } from "@/shared/api/divisions";
import { api } from "@/shared/api/client";
import { call } from "@/shared/api/errors";

const MAX_CODES_PER_CALL = 50;

function normalizeCodes(codes: readonly (string | null | undefined)[]): string[] {
  const unique = new Set<string>();
  for (const raw of codes) {
    const trimmed = raw?.trim();
    if (trimmed) unique.add(trimmed);
  }
  return [...unique].sort();
}

function chunk<T>(items: readonly T[], size: number): T[][] {
  const groups: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    groups.push(items.slice(i, i + size));
  }
  return groups;
}

async function fetchDivisionsByCodes(codes: string[]): Promise<AdminDivision[]> {
  if (codes.length === 0) return [];
  const pages = await Promise.all(
    chunk(codes, MAX_CODES_PER_CALL).map((batch) =>
      call(
        api.GET("/admin-divisions", {
          params: { query: { codes: batch } },
          querySerializer: { array: { style: "form", explode: false } },
        }),
      ),
    ),
  );
  return pages.flatMap((page) => page.items);
}

/**
 * Resolves saved administrative division codes (`wardCode`, `baseWardCode`, `teachingArea.divisionCodes`)
 * into Vietnamese display names via `GET /admin-divisions?codes=` (DECISIONS 16/12/2026 "câu 9 S6").
 * Enriches wards with their province name when available, and fails silently back to empty map so
 * callers fall back to `"Mã đơn vị <code>"` only when missing from the catalog.
 */
export function useAdminDivisionNames(codes: readonly (string | null | undefined)[]) {
  const queryClient = useQueryClient();
  const normalized = normalizeCodes(codes);

  const query = useQuery({
    queryKey: [...ADMIN_DIVISIONS_KEY, "by-codes", normalized] as const,
    enabled: normalized.length > 0,
    retry: false,
    queryFn: async (): Promise<Record<string, string>> => {
      const byCode = new Map<string, AdminDivision>();

      // Reuse already-cached province/ward items when DivisionPicker has loaded them.
      const cachedQueries = queryClient.getQueriesData<{ pages?: { items: AdminDivision[] }[] }>({
        queryKey: ADMIN_DIVISIONS_KEY,
      });
      for (const [, cached] of cachedQueries) {
        if (!cached?.pages) continue;
        for (const page of cached.pages) {
          for (const item of page.items) {
            byCode.set(item.code, item);
          }
        }
      }

      const missing = normalized.filter((code) => !byCode.has(code));
      if (missing.length > 0) {
        try {
          const fetched = await fetchDivisionsByCodes(missing);
          for (const item of fetched) {
            byCode.set(item.code, item);
          }
        } catch {
          // Non-fatal: keep any cached names and let UI fall back to "Mã đơn vị <code>".
        }
      }

      const missingProvinces = normalizeCodes(
        normalized.map((code) => {
          const item = byCode.get(code);
          return item?.level === "WARD" && item.provinceCode && !byCode.has(item.provinceCode)
            ? item.provinceCode
            : null;
        }),
      );
      if (missingProvinces.length > 0) {
        try {
          const provinces = await fetchDivisionsByCodes(missingProvinces);
          for (const item of provinces) {
            byCode.set(item.code, item);
          }
        } catch {
          // Non-fatal: ward name still displays cleanly without province suffix.
        }
      }

      const result: Record<string, string> = {};
      for (const code of normalized) {
        const item = byCode.get(code);
        if (!item) continue;
        if (item.level === "WARD" && item.provinceCode) {
          const province = byCode.get(item.provinceCode);
          result[code] = province ? `${item.name}, ${province.name}` : item.name;
        } else {
          result[code] = item.name;
        }
      }
      return result;
    },
  });

  return {
    names: query.data ?? ({} as Record<string, string>),
    isLoading: normalized.length > 0 && query.isPending,
  };
}
