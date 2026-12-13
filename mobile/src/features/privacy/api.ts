import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef } from "react";
import { TooManyPagesError } from "@/features/classes/api";
import type { Grant, MaterialVersion } from "@/features/materials/labels";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { ApiError, call } from "@/shared/api/errors";
import type { PrivacyRequest, PrivacyRequestScope } from "./labels";

const PAGE_LIMIT = 50;
const MAX_PAGES = 10;

export const privacyRequestsKey = () => ["privacy", "requests"] as const;
export const privacyRequestKey = (requestId: string) => ["privacy", "requests", requestId] as const;

/** `listPrivacyRequests` (COM04): cursor-paginated list of the caller's own deletion requests. */
export function usePrivacyRequests() {
  return useInfiniteQuery({
    queryKey: privacyRequestsKey(),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/privacy/requests", {
          params: { query: { limit: PAGE_LIMIT, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** `getPrivacyRequest` (COM04 detail): reads status and 6-store progress + holds. */
export function usePrivacyRequest(requestId: string) {
  return useQuery({
    queryKey: privacyRequestKey(requestId),
    queryFn: () =>
      call(
        api.GET("/privacy/requests/{requestId}", {
          params: { path: { requestId } },
        }),
      ),
  });
}

async function fetchClassMaterials(classId: string): Promise<MaterialVersion[]> {
  const items: MaterialVersion[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result: { items: MaterialVersion[]; nextCursor: string | null } = await call(
      api.GET("/classes/{classId}/materials", {
        params: { path: { classId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
      }),
    );
    items.push(...result.items);
    cursor = result.nextCursor;
    if (!cursor) return items;
  }
  throw new TooManyPagesError("listMaterials has more pages than the app reads");
}

async function fetchMaterialGrants(materialVersionId: string): Promise<Grant[]> {
  const items: Grant[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    try {
      const result: { items: Grant[]; nextCursor: string | null } = await call(
        api.GET("/material-versions/{materialVersionId}/grants", {
          params: { path: { materialVersionId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
        }),
      );
      items.push(...result.items);
      cursor = result.nextCursor;
      if (!cursor) return items;
    } catch (error) {
      // Only the material owner can list grants (403/404 for non-owned materials in a class).
      if (error instanceof ApiError && (error.problem.status === 403 || error.problem.status === 404)) {
        return [];
      }
      throw error;
    }
  }
  throw new TooManyPagesError("listMaterialGrants has more pages than the app reads");
}

/**
 * Loads all materials across the tutor's classes (`listMaterials`) and grants (`listMaterialGrants`)
 * for READY versions so COM04 displays active material rights and deletion targets.
 */
export function useTutorMaterialsAndGrants(classIds: readonly string[], enabled: boolean) {
  const materialResults = useQueries({
    queries: enabled
      ? classIds.map((classId) => ({
          queryKey: ["materials", "list", classId] as const,
          queryFn: () => fetchClassMaterials(classId),
        }))
      : [],
  });

  const materialsByClass = new Map<string, MaterialVersion[]>();
  const readyVersions: MaterialVersion[] = [];
  materialResults.forEach((res, index) => {
    const classId = classIds[index];
    if (res.data && classId) {
      materialsByClass.set(classId, res.data);
      for (const m of res.data) {
        if (m.state === "READY") {
          readyVersions.push(m);
        }
      }
    }
  });

  const grantResults = useQueries({
    queries: enabled
      ? readyVersions.map((m) => ({
          queryKey: ["materials", "grants", m.id] as const,
          queryFn: () => fetchMaterialGrants(m.id),
        }))
      : [],
  });

  const grantsByVersion = new Map<string, Grant[]>();
  grantResults.forEach((res, index) => {
    const version = readyVersions[index];
    if (res.data && version) {
      grantsByVersion.set(version.id, res.data);
    }
  });

  const isPending =
    enabled &&
    (materialResults.some((r) => r.isPending) || grantResults.some((r) => r.isPending));
  const firstError =
    materialResults.find((r) => r.isError)?.error ??
    grantResults.find((r) => r.isError)?.error ??
    null;

  return {
    materialsByClass,
    grantsByVersion,
    isPending,
    isError: firstError !== null,
    error: firstError,
    refetch: () => {
      materialResults.forEach((r) => void r.refetch());
      grantResults.forEach((r) => void r.refetch());
    },
  };
}

export type CreatePrivacyInput = {
  scope: PrivacyRequestScope;
  subjectId: string;
  password: string;
};

/**
 * Two-step deletion command (UC16, COM04.md):
 * 1. `reauthenticate` (`POST /auth/reauth`, no `Idempotency-Key`, purpose `PRIVACY`).
 * 2. `createPrivacyRequest` (`POST /privacy/requests`, with `Idempotency-Key` -> 202 `PrivacyRequest`).
 * Preserves the obtained `reauthToken` across 5xx unknown outcomes so `retry()` uses the exact same `Idempotency-Key`.
 */
export function useCreatePrivacyRequest() {
  const queryClient = useQueryClient();
  const reauthCache = useRef<{ token: string; expiresAt: string; password: string } | null>(null);

  const command = useCommand(async (input: CreatePrivacyInput, key: string): Promise<PrivacyRequest> => {
    let cached = reauthCache.current;
    const nowMs = Date.now();
    if (!cached || cached.password !== input.password || Date.parse(cached.expiresAt) <= nowMs) {
      const auth = await call(
        api.POST("/auth/reauth", {
          body: { password: input.password, purpose: "PRIVACY" },
        }),
      );
      cached = { token: auth.reauthToken, expiresAt: auth.expiresAt, password: input.password };
      reauthCache.current = cached;
    }

    try {
      const created = await call(
        api.POST("/privacy/requests", {
          params: { header: { "Idempotency-Key": key } },
          body: {
            scope: input.scope,
            subjectId: input.subjectId,
            reauthToken: cached.token,
          },
        }),
      );
      reauthCache.current = null;
      return created;
    } catch (error) {
      if (error instanceof ApiError && error.problem.status < 500) {
        reauthCache.current = null;
      }
      throw error;
    }
  });

  const created = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!created) return;
    queryClient.setQueryData(privacyRequestKey(created.id), created);
    void queryClient.invalidateQueries({ queryKey: privacyRequestsKey() });
    void queryClient.invalidateQueries({ queryKey: ["students"] });
    void queryClient.invalidateQueries({ queryKey: ["materials"] });
    void queryClient.invalidateQueries({ queryKey: ["classes"] });
  }, [created, queryClient]);

  const rawReset = command.reset;
  const reset = useCallback(() => {
    reauthCache.current = null;
    rawReset();
  }, [rawReset]);

  return { ...command, reset };
}
