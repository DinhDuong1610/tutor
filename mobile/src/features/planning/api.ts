import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { TooManyPagesError, classKey, sessionsKey } from "@/features/classes/api";
import type { Session } from "@/features/classes/weeks";
import { materialsKey } from "@/features/materials/api";
import type { MaterialVersion, SourceSegment } from "@/features/materials/labels";
import type { LogVersion } from "@/features/session-logs/labels";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { ApiError, call, callWithEtag } from "@/shared/api/errors";
import {
  isAiJobPending,
  type AiJob,
  type AiJobInput,
  type CancelReasonCode,
  type ContextInput,
  type PlanDraft,
  type PlanDraftInput,
  type Publication,
} from "./labels";

const PAGE_LIMIT = 50;
const MAX_PAGES = 10;

export const aiAvailabilityKey = (classId: string) => ["planning", classId, "ai-availability"] as const;
export const aiJobsKey = (classId: string, contextId?: string) =>
  ["planning", classId, "ai-jobs", contextId ?? "all"] as const;
export const aiJobKey = (jobId: string) => ["planning", "ai-job", jobId] as const;
export const planVersionsKey = (classId: string, sessionId: string) =>
  ["planning", classId, "sessions", sessionId, "plan-versions"] as const;
export const planDraftKey = (planVersionId: string) => ["planning", "draft", planVersionId] as const;
export const prepContextKey = (contextId: string) => ["planning", "context", contextId] as const;
export const publicationKey = (classId: string, sessionId: string) =>
  ["planning", classId, "sessions", sessionId, "publication"] as const;

export function useAiAvailability(classId: string) {
  return useQuery({
    queryKey: aiAvailabilityKey(classId),
    queryFn: () => call(api.GET("/classes/{classId}/ai-availability", { params: { path: { classId } } })),
  });
}

export function useAiJobs(classId: string, contextId?: string) {
  return useQuery({
    queryKey: aiJobsKey(classId, contextId),
    queryFn: async () => {
      const items: AiJob[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result: { items: AiJob[]; nextCursor: string | null } = await call(
          api.GET("/classes/{classId}/ai-jobs", {
            params: {
              path: { classId },
              query: {
                limit: PAGE_LIMIT,
                ...(contextId ? { contextId } : {}),
                ...(cursor ? { cursor } : {}),
              },
            },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listAiJobs has more pages than the app reads");
    },
  });
}

export function useAiJob(jobId: string | null, pollIntervalMs = 3000) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: aiJobKey(jobId ?? ""),
    enabled: jobId !== null,
    queryFn: () => call(api.GET("/ai-jobs/{jobId}", { params: { path: { jobId: jobId! } } })),
    refetchInterval: (q) => {
      const state = q.state.data?.state;
      if (!state) return false;
      return isAiJobPending(state) ? pollIntervalMs : false;
    },
  });

  const terminalClassId =
    query.data && !isAiJobPending(query.data.state) ? query.data.classId : null;
  const terminalState = query.data?.state;
  useEffect(() => {
    if (!terminalClassId) return;
    void queryClient.invalidateQueries({ queryKey: ["planning", terminalClassId] });
  }, [terminalClassId, terminalState, queryClient]);

  return query;
}

export function usePlanVersions(classId: string, sessionId: string) {
  return useQuery({
    queryKey: planVersionsKey(classId, sessionId),
    enabled: Boolean(sessionId),
    queryFn: async () => {
      const items: PlanDraft[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result: { items: PlanDraft[]; nextCursor: string | null } = await call(
          api.GET("/classes/{classId}/sessions/{sessionId}/plan-versions", {
            params: {
              path: { classId, sessionId },
              query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) },
            },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listPlanVersions has more pages than the app reads");
    },
  });
}

export function usePlanDraft(planVersionId: string) {
  return useQuery({
    queryKey: planDraftKey(planVersionId),
    queryFn: () =>
      callWithEtag(
        api.GET("/plan-versions/{planVersionId}", {
          params: { path: { planVersionId } },
        }),
      ),
  });
}

export function usePreparationContext(contextId: string | null) {
  return useQuery({
    queryKey: prepContextKey(contextId ?? ""),
    enabled: contextId !== null,
    queryFn: () =>
      call(
        api.GET("/preparation-contexts/{contextId}", {
          params: { path: { contextId: contextId! } },
        }),
      ),
  });
}

export function usePlanningClass(classId: string | undefined) {
  return useQuery({
    queryKey: classKey(classId ?? ""),
    enabled: Boolean(classId),
    queryFn: () => call(api.GET("/classes/{classId}", { params: { path: { classId: classId! } } })),
  });
}

export function usePlanningSessions(classId: string | undefined) {
  return useQuery({
    queryKey: sessionsKey(classId ?? ""),
    enabled: Boolean(classId),
    queryFn: async () => {
      const sessions: Session[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result: { items: Session[]; nextCursor: string | null } = await call(
          api.GET("/classes/{classId}/sessions", {
            params: { path: { classId: classId! }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        sessions.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return sessions;
      }
      throw new TooManyPagesError("listSessions has more pages than the app reads");
    },
  });
}

export function usePlanningMaterials(classId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: materialsKey(classId ?? ""),
    enabled: Boolean(classId) && enabled,
    queryFn: async () => {
      const items: MaterialVersion[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result: { items: MaterialVersion[]; nextCursor: string | null } = await call(
          api.GET("/classes/{classId}/materials", {
            params: { path: { classId: classId! }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listMaterials has more pages than the app reads");
    },
  });
}

export type OptionalPublication =
  | { kind: "published"; publication: Publication }
  | { kind: "unpublished" }
  | { kind: "revoked" };

/** Reads `getPublication`, turning 404 into `"unpublished"` and 409 `SOURCE_REVOKED` into `"revoked"` without keeping stale cache. */
export function useOptionalPublication(
  classId: string | undefined,
  sessionId: string | undefined,
  enabled = true,
) {
  return useQuery({
    queryKey: publicationKey(classId ?? "", sessionId ?? ""),
    enabled: Boolean(classId && sessionId) && enabled,
    queryFn: async (): Promise<OptionalPublication> => {
      try {
        const publication = await call(
          api.GET("/classes/{classId}/sessions/{sessionId}/publication", {
            params: { path: { classId: classId!, sessionId: sessionId! } },
          }),
        );
        return { kind: "published", publication };
      } catch (error) {
        if (error instanceof ApiError) {
          if (error.kind === "not-found") {
            return { kind: "unpublished" };
          }
          if (error.problem.status === 409 && error.code === "SOURCE_REVOKED") {
            return { kind: "revoked" };
          }
        }
        throw error;
      }
    },
  });
}

export type OptionalSourceSegment =
  | { kind: "available"; segment: SourceSegment }
  | { kind: "unavailable"; reason: "revoked-or-missing" };

/** Reads `getSourceSegment`, mapping 403/404 to `unavailable` when opened from a draft citation. */
export function useOptionalSourceSegment(segmentId: string) {
  return useQuery({
    queryKey: ["planning", "source-segment", segmentId],
    queryFn: async (): Promise<OptionalSourceSegment> => {
      try {
        const segment = await call(
          api.GET("/source-segments/{segmentId}", {
            params: { path: { segmentId } },
          }),
        );
        return { kind: "available", segment };
      } catch (error) {
        if (error instanceof ApiError && (error.kind === "forbidden" || error.kind === "not-found")) {
          return { kind: "unavailable", reason: "revoked-or-missing" };
        }
        throw error;
      }
    },
  });
}

export type EligibleLogEntry = {
  session: Session;
  log: LogVersion;
};

/**
 * Fetches published logs of completed prior sessions to identify `eligibleLogVersionIds` (`TX10`).
 * Never includes disputed, pending, cancelled, or absent sessions (only `resultState === "COMPLETED"`
 * and `eligibleForNewAiContext === true`).
 */
export function useEligiblePreviousLogs(sessions: readonly Session[] | undefined, targetSessionId: string) {
  const target = sessions?.find((s) => s.id === targetSessionId);
  const completedPrior = (sessions ?? [])
    .filter((s) => {
      if (s.id === targetSessionId || s.state === "CANCELLED") return false;
      if (s.resultState !== "COMPLETED") return false;
      if (!target) return true;
      return Date.parse(s.during.start) < Date.parse(target.during.start);
    })
    .sort((a, b) => Date.parse(b.during.start) - Date.parse(a.during.start));

  const queries = useQueries({
    queries: completedPrior.map((session) => ({
      queryKey: ["lesson-logs", session.id, "current", "optional"] as const,
      queryFn: async (): Promise<LogVersion | null> => {
        try {
          return await call(
            api.GET("/sessions/{sessionId}/lesson-log", {
              params: { path: { sessionId: session.id } },
            }),
          );
        } catch (error) {
          if (error instanceof ApiError && error.problem.status === 404) {
            return null;
          }
          throw error;
        }
      },
    })),
  });

  const isPending = queries.some((q) => q.isPending);
  const firstError = queries.find((q) => q.isError);
  const entries: EligibleLogEntry[] = [];
  if (!isPending && !firstError) {
    completedPrior.forEach((session, idx) => {
      const log = queries[idx]?.data;
      if (log && log.status === "PUBLISHED" && log.eligibleForNewAiContext) {
        entries.push({ session, log });
      }
    });
  }

  return {
    entries,
    isPending,
    isError: Boolean(firstError),
    error: firstError?.error ?? null,
    refetch: () => Promise.all(queries.map((q) => q.refetch())),
  };
}

export function useCreateContext(classId: string) {
  const queryClient = useQueryClient();
  return useCommand(async (body: ContextInput, key: string) => {
    const created = await call(
      api.POST("/classes/{classId}/preparation-contexts", {
        params: { path: { classId }, header: { "Idempotency-Key": key } },
        body,
      }),
    );
    queryClient.setQueryData(prepContextKey(created.id), created);
    return created;
  });
}

export function useCreateAiJob(classId: string) {
  const queryClient = useQueryClient();
  return useCommand(async (body: AiJobInput, key: string) => {
    const created = await call(
      api.POST("/classes/{classId}/ai-jobs", {
        params: { path: { classId }, header: { "Idempotency-Key": key } },
        body,
      }),
    );
    queryClient.setQueryData(aiJobKey(created.id), created);
    void queryClient.invalidateQueries({ queryKey: ["planning", classId] });
    return created;
  });
}

export function useCancelAiJob(classId: string) {
  const queryClient = useQueryClient();
  return useCommand(
    async ({ jobId, reasonCode = "OTHER" }: { jobId: string; reasonCode?: CancelReasonCode }, key: string) => {
      const cancelled = await call(
        api.POST("/ai-jobs/{jobId}/cancel", {
          params: { path: { jobId }, header: { "Idempotency-Key": key } },
          body: { reasonCode },
        }),
      );
      queryClient.setQueryData(aiJobKey(cancelled.id), cancelled);
      void queryClient.invalidateQueries({ queryKey: ["planning", classId] });
      return cancelled;
    },
  );
}

export function useCreatePlanVersion(classId: string, sessionId: string) {
  const queryClient = useQueryClient();
  return useCommand(async (body: PlanDraftInput, key: string) => {
    const created = await callWithEtag(
      api.POST("/classes/{classId}/sessions/{sessionId}/plan-versions", {
        params: { path: { classId, sessionId }, header: { "Idempotency-Key": key } },
        body,
      }),
    );
    queryClient.setQueryData(planDraftKey(created.data.id), created);
    void queryClient.invalidateQueries({ queryKey: planVersionsKey(classId, sessionId) });
    return created;
  });
}

export function useUpdatePlanDraft(planVersionId: string) {
  const queryClient = useQueryClient();
  return useCommand(async ({ etag, input }: { etag: string; input: PlanDraftInput }, key: string) => {
    const updated = await callWithEtag(
      api.PATCH("/plan-versions/{planVersionId}", {
        params: { path: { planVersionId }, header: { "Idempotency-Key": key, "If-Match": etag } },
        body: input,
      }),
    );
    queryClient.setQueryData(planDraftKey(planVersionId), updated);
    void queryClient.invalidateQueries({
      queryKey: planVersionsKey(updated.data.classId, updated.data.sessionId),
    });
    return updated;
  });
}

/** Saves an existing `DRAFT` via `PATCH` (`If-Match`) or branches an `APPROVED` version into a new `DRAFT`. */
export function useSavePlanDraft(classId: string, sessionId: string, planVersionId: string) {
  const queryClient = useQueryClient();
  return useCommand(
    async (
      {
        state,
        etag,
        input,
      }: { state: PlanDraft["state"]; etag: string; input: PlanDraftInput },
      key: string,
    ): Promise<{ data: PlanDraft; etag: string }> => {
      const saved =
        state === "APPROVED"
          ? await callWithEtag(
              api.POST("/classes/{classId}/sessions/{sessionId}/plan-versions", {
                params: { path: { classId, sessionId }, header: { "Idempotency-Key": key } },
                body: { ...input, baseVersionId: planVersionId },
              }),
            )
          : await callWithEtag(
              api.PATCH("/plan-versions/{planVersionId}", {
                params: { path: { planVersionId }, header: { "Idempotency-Key": key, "If-Match": etag } },
                body: input,
              }),
            );
      queryClient.setQueryData(planDraftKey(saved.data.id), saved);
      void queryClient.invalidateQueries({
        queryKey: planVersionsKey(saved.data.classId, saved.data.sessionId),
      });
      return saved;
    },
  );
}

/** TX13: `approvePlanVersion` (`If-Match` targets the PlanVersion revision). */
export function useApprovePlanVersion(planVersionId: string) {
  const queryClient = useQueryClient();
  return useCommand(async ({ etag }: { etag: string }, key: string): Promise<{ data: PlanDraft; etag: string }> => {
    const approved = await callWithEtag(
      api.POST("/plan-versions/{planVersionId}/approve", {
        params: {
          path: { planVersionId },
          header: { "Idempotency-Key": key, "If-Match": etag },
        },
        body: {
          checkedMath: true,
          checkedSources: true,
          checkedDuration: true,
          resolvedWarnings: true,
        },
      }),
    );
    queryClient.setQueryData(planDraftKey(planVersionId), approved);
    void queryClient.invalidateQueries({
      queryKey: planVersionsKey(approved.data.classId, approved.data.sessionId),
    });
    return approved;
  });
}

/** TX14: `publishPlanVersion` (`If-Match` targets the LessonPlan aggregate `planRevision`). */
export function usePublishPlanVersion(classId: string, sessionId: string) {
  const queryClient = useQueryClient();
  return useCommand(
    async (
      { planRevision, planVersionId }: { planRevision: number; planVersionId: string },
      key: string,
    ): Promise<{ data: Publication; etag: string }> => {
      const published = await callWithEtag(
        api.POST("/classes/{classId}/sessions/{sessionId}/publication", {
          params: {
            path: { classId, sessionId },
            header: { "Idempotency-Key": key, "If-Match": `"${planRevision}"` },
          },
          body: { planVersionId },
        }),
      );
      const nextPublication: OptionalPublication = {
        kind: "published",
        publication: published.data,
      };
      queryClient.setQueryData<OptionalPublication>(
        publicationKey(classId, sessionId),
        () => nextPublication,
      );
      void queryClient.invalidateQueries({ queryKey: planVersionsKey(classId, sessionId) });
      void queryClient.invalidateQueries({ queryKey: planDraftKey(planVersionId) });
      return published;
    },
  );
}
