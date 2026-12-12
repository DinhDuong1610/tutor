import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { TooManyPagesError } from "@/features/classes/api";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { call, callWithEtag } from "@/shared/api/errors";
import type { AttendanceDecision, LogInput, LogVersion } from "./labels";

const PAGE_LIMIT = 50;
const MAX_PAGES = 10;

export const lessonLogVersionsKey = (sessionId: string) => ["lesson-logs", sessionId, "versions"] as const;
export const currentLessonLogKey = (sessionId: string) => ["lesson-logs", sessionId, "current"] as const;
export const lessonLogVersionKey = (logVersionId: string) => ["lesson-logs", "version", logVersionId] as const;
export const attendanceDecisionsKey = (sessionId: string) => ["lesson-logs", sessionId, "decisions"] as const;

/** `listLessonLogVersions`: tutor sees drafts and published versions newest first. */
export function useLessonLogVersions(sessionId: string) {
  return useQuery({
    queryKey: lessonLogVersionsKey(sessionId),
    queryFn: async () => {
      const items: LogVersion[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result: { items: LogVersion[]; nextCursor: string | null } = await call(
          api.GET("/sessions/{sessionId}/lesson-log-versions", {
            params: { path: { sessionId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listLessonLogVersions has more pages than the app reads");
    },
  });
}

/** `getCurrentLessonLog`: current published log + head ETag (`enabled` only when a published log exists). */
export function useCurrentLessonLog(sessionId: string, enabled: boolean) {
  return useQuery({
    queryKey: currentLessonLogKey(sessionId),
    enabled,
    queryFn: () =>
      callWithEtag(
        api.GET("/sessions/{sessionId}/lesson-log", {
          params: { path: { sessionId } },
        }),
      ),
  });
}

/** `getLessonLogVersion`: specific draft or published version + its ETag. */
export function useLessonLogVersion(logVersionId: string | null) {
  return useQuery({
    queryKey: lessonLogVersionKey(logVersionId ?? ""),
    enabled: logVersionId !== null,
    queryFn: () =>
      callWithEtag(
        api.GET("/lesson-log-versions/{logVersionId}", {
          params: { path: { logVersionId: logVersionId! } },
        }),
      ),
  });
}

/** `listAttendanceDecisions`: parent decisions (newest first, with dispute notes). */
export function useAttendanceDecisions(sessionId: string, enabled: boolean) {
  return useQuery({
    queryKey: attendanceDecisionsKey(sessionId),
    enabled,
    queryFn: async () => {
      const items: AttendanceDecision[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result: { items: AttendanceDecision[]; nextCursor: string | null } = await call(
          api.GET("/sessions/{sessionId}/attendance-decisions", {
            params: { path: { sessionId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listAttendanceDecisions has more pages than the app reads");
    },
  });
}

/**
 * TX21 `createLessonLogDraft` (S4 decision in DECISIONS.md):
 * - First log of the session -> `If-None-Match: *`
 * - Already has a head -> `If-Match` = head ETag from `getCurrentLessonLog`
 */
export function useCreateLessonLogDraft(sessionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    (
      { headEtag, input }: { headEtag: string | null; input: LogInput },
      key: string,
    ): Promise<{ data: LogVersion; etag: string }> => {
      const header =
        headEtag === null
          ? ({ "Idempotency-Key": key, "If-None-Match": "*" } as unknown as {
              "Idempotency-Key": string;
              "If-Match": string;
            })
          : { "Idempotency-Key": key, "If-Match": headEtag };
      return callWithEtag(
        api.POST("/sessions/{sessionId}/lesson-log-versions", {
          params: { path: { sessionId }, header },
          body: input,
        }),
      );
    },
    { commandType: "CREATE_LESSON_LOG_DRAFT" },
  );
  const created = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!created) return;
    queryClient.setQueryData(lessonLogVersionKey(created.data.id), created);
    void queryClient.invalidateQueries({ queryKey: lessonLogVersionsKey(sessionId) });
  }, [created, sessionId, queryClient]);
  return command;
}

/** TX21 `updateLessonLogDraft` (`If-Match` targets the draft version's ETag). */
export function useUpdateLessonLogDraft(sessionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    (
      { logVersionId, etag, input }: { logVersionId: string; etag: string; input: LogInput },
      key: string,
    ): Promise<{ data: LogVersion; etag: string }> =>
      callWithEtag(
        api.PATCH("/lesson-log-versions/{logVersionId}", {
          params: { path: { logVersionId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: input,
        }),
      ),
    { commandType: "UPDATE_LESSON_LOG_DRAFT" },
  );
  const updated = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!updated) return;
    queryClient.setQueryData(lessonLogVersionKey(updated.data.id), updated);
    void queryClient.invalidateQueries({ queryKey: lessonLogVersionsKey(sessionId) });
  }, [updated, sessionId, queryClient]);
  return command;
}

/** TX22 `publishLessonLog` (`If-Match` targets the log head revision). */
export function usePublishLessonLog(classId: string, sessionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    (
      { headEtag, logVersionId }: { headEtag: string; logVersionId: string },
      key: string,
    ): Promise<{ data: LogVersion; etag: string }> =>
      callWithEtag(
        api.POST("/sessions/{sessionId}/lesson-log/publication", {
          params: { path: { sessionId }, header: { "Idempotency-Key": key, "If-Match": headEtag } },
          body: { logVersionId, professionalReviewConfirmed: true },
        }),
      ),
    { commandType: "PUBLISH_LESSON_LOG" },
  );
  const published = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!published) return;
    queryClient.setQueryData(currentLessonLogKey(sessionId), published);
    // Keep QueryScreen mounted during first-publish transitions before background refetch finishes.
    queryClient.setQueryData<AttendanceDecision[]>(
      attendanceDecisionsKey(sessionId),
      (prev) => prev ?? [],
    );
    void queryClient.invalidateQueries({ queryKey: lessonLogVersionsKey(sessionId) });
    void queryClient.invalidateQueries({ queryKey: attendanceDecisionsKey(sessionId) });
    void queryClient.invalidateQueries({ queryKey: ["classes", classId, "sessions"] });
  }, [published, classId, sessionId, queryClient]);
  return command;
}
