import { useInfiniteQuery, useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { call, callWithEtag } from "@/shared/api/errors";
import type { QueryState } from "@/shared/ui/QueryScreen";
import type { components } from "@tutorbridge/api-client";
import type { ChangeRequest, ClassGoalVersion, EndResult, SessionResult } from "./labels";
import type { Session } from "./weeks";

type ClassListItem = components["schemas"]["ClassListItem"];
type ChangeInput = components["schemas"]["ChangeInput"];
type GoalDecision = components["schemas"]["GoalDecisionInput"]["decision"];

const PAGE_LIMIT = 50; // maxItems of SessionPage, ClassPage and ChangePage
// A class in Lát 1 has one cycle of at most 12 sessions (BR04), so one page holds them all. The cap
// keeps a server that kept sending cursors from looping forever.
const MAX_PAGES = 10;

export const classKey = (classId: string) => ["classes", classId] as const;
export const classRevisionKey = (classId: string) => ["classes", classId, "revision"] as const;
export const sessionsKey = (classId: string) => ["classes", classId, "sessions"] as const;
export const scheduleChangesKey = (classId: string) => ["classes", classId, "schedule-changes"] as const;
export const scheduleChangeKey = (requestId: string) => ["schedule-changes", requestId] as const;
export const classGoalsKey = (classId: string) => ["classes", classId, "goals"] as const;

/** getClass. The server answers only the class's parent or tutor (TX20); anyone else gets 403 or 404. */
export function useClass(classId: string) {
  return useQuery({
    queryKey: classKey(classId),
    queryFn: () => call(api.GET("/classes/{classId}", { params: { path: { classId } } })),
  });
}

/** getClass with its strong `ETag` for `If-Match` writes on class goals and `endClass`. */
export function useClassRevision(classId: string) {
  return useQuery({
    queryKey: classRevisionKey(classId),
    queryFn: () => callWithEtag(api.GET("/classes/{classId}", { params: { path: { classId } } })),
  });
}

export const classListKey = (studentId: string) => ["classes", "list", studentId] as const;

/**
 * listClasses for one child (OP-27): newest class first, each with its next session. A parent always sends
 * the child (a child of another family answers 404); the next page loads on "Xem thêm".
 */
export function useClassList(studentId: string) {
  return useInfiniteQuery({
    queryKey: classListKey(studentId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/me/classes", {
          params: { query: { studentId, limit: PAGE_LIMIT, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** Raised when a list has more pages than the app reads: a part is never shown as the whole. */
export class TooManyPagesError extends Error {}

/**
 * Every class of a child (or the tutor's own, with no studentId), all pages of listClasses read in order
 * (Codex review of #296): listClasses sorts by creation, not by the next session, so a class on page two can
 * hold the nearest session, and the switcher's count covers every class. A parent or tutor has few classes;
 * past MAX_PAGES pages (500 classes) the read fails rather than show a part as the whole.
 */
const allClassesKey = (studentId: string | null) => ["classes", "list", studentId ?? "own", "all"] as const;
const allClasses = (studentId: string | null) => async () => {
  const items: ClassListItem[] = [];
  let cursor: string | null = null;
  for (let page = 0; page < MAX_PAGES; page += 1) {
    const result: { items: ClassListItem[]; nextCursor?: string | null } = await call(
      api.GET("/me/classes", {
        params: { query: { limit: PAGE_LIMIT, ...(studentId ? { studentId } : {}), ...(cursor ? { cursor } : {}) } },
      }),
    );
    items.push(...result.items);
    cursor = result.nextCursor ?? null;
    if (!cursor) return { items };
  }
  throw new TooManyPagesError("listClasses has more pages than the app reads");
};

/** "Buổi sắp tới" of PH01 (one child) and GS01 (the tutor's own): every class with its next session. */
export function useAllClasses(studentId: string | null) {
  return useQuery({ queryKey: allClassesKey(studentId), queryFn: allClasses(studentId) });
}

/**
 * "Có {n} lớp đang học" of the switcher (Đính, #14 Q3): ACTIVE classes of each child, over all pages. A child
 * whose read is loading or failed, even with an older count cached, has no count (INV-06: a refresh answering
 * 403 must not leave the old number), and the switcher says only the grade.
 */
export function useActiveClassCounts(studentIds: readonly string[]): ReadonlyMap<string, number> {
  return useQueries({
    queries: studentIds.map((studentId) => ({ queryKey: allClassesKey(studentId), queryFn: allClasses(studentId) })),
    combine: (results) =>
      new Map(
        results.flatMap((result, i) =>
          result.data && !result.isError
            ? [[studentIds[i], result.data.items.filter((item) => item.class.state === "ACTIVE").length] as const]
            : [],
        ),
      ),
  });
}

/** Every session of the class: the week view needs all of them to number weeks and sessions. */
export function useSessions(classId: string) {
  return useQuery({
    queryKey: sessionsKey(classId),
    queryFn: async () => {
      const sessions: Session[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_PAGES; page += 1) {
        const result: { items: Session[]; nextCursor: string | null } = await call(
          api.GET("/classes/{classId}/sessions", {
            params: { path: { classId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        sessions.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) break;
      }
      return sessions;
    },
  });
}

/** The tutor's public name for the parent's view (getTutorPublic, PARENT only). */
export function useTutorName(tutorId: string | undefined) {
  return useQuery({
    queryKey: ["tutors", "public", tutorId] as const,
    queryFn: () => call(api.GET("/tutors/{tutorId}/public-profile", { params: { path: { tutorId: tutorId! } } })),
    enabled: tutorId !== undefined,
    select: (tutor) => tutor.displayName,
  });
}

/** `listScheduleChanges` paginated by cursor (`CL03.md`). */
export function useScheduleChanges(classId: string) {
  return useInfiniteQuery({
    queryKey: scheduleChangesKey(classId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/classes/{classId}/schedule-change-requests", {
          params: { path: { classId }, query: { limit: PAGE_LIMIT, ...(pageParam ? { cursor: pageParam } : {}) } },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
}

/** `getScheduleChange` with its strong `ETag` (`If-Match` for accept/reject/withdraw). */
export function useScheduleChange(requestId: string) {
  return useQuery({
    queryKey: scheduleChangeKey(requestId),
    queryFn: () => callWithEtag(api.GET("/schedule-change-requests/{requestId}", { params: { path: { requestId } } })),
  });
}

/** TX17: `proposeScheduleChange` (`If-Match` targets the original session's revision). */
export function useProposeScheduleChange(classId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, input }: { etag: string; input: ChangeInput }, key: string): Promise<{ data: ChangeRequest; etag: string }> =>
      callWithEtag(
        api.POST("/classes/{classId}/schedule-change-requests", {
          params: { path: { classId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: input,
        }),
      ),
    { commandType: "PROPOSE_SCHEDULE_CHANGE" },
  );
  const created = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!created) return;
    queryClient.setQueryData(scheduleChangeKey(created.data.id), created);
    void queryClient.invalidateQueries({ queryKey: scheduleChangesKey(classId) });
    void queryClient.invalidateQueries({ queryKey: sessionsKey(classId) });
  }, [created, classId, queryClient]);
  return command;
}

/** TX19: `cancelFutureSession` (`If-Match` targets the session's revision). */
export function useCancelFutureSession(classId: string, sessionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, reason }: { etag: string; reason: string }, key: string): Promise<SessionResult> =>
      call(
        api.POST("/sessions/{sessionId}/cancel", {
          params: { path: { sessionId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { reason },
        }),
      ),
    { commandType: "CANCEL_FUTURE_SESSION" },
  );
  const cancelled = command.state === "confirmed";
  useEffect(() => {
    if (!cancelled) return;
    void queryClient.invalidateQueries({ queryKey: sessionsKey(classId) });
    void queryClient.invalidateQueries({ queryKey: scheduleChangesKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classKey(classId) });
    void queryClient.invalidateQueries({ queryKey: ["classes", "list"] });
  }, [cancelled, classId, queryClient]);
  return command;
}

function useScheduleChangeInvalidate(
  classId: string,
  requestId: string,
  updated: { data: ChangeRequest; etag: string } | undefined,
) {
  const queryClient = useQueryClient();
  useEffect(() => {
    if (!updated) return;
    queryClient.setQueryData(scheduleChangeKey(requestId), updated);
    void queryClient.invalidateQueries({ queryKey: scheduleChangesKey(classId) });
    void queryClient.invalidateQueries({ queryKey: sessionsKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classKey(classId) });
    void queryClient.invalidateQueries({ queryKey: ["classes", "list"] });
  }, [updated, classId, requestId, queryClient]);
}

/** TX18: `acceptScheduleChange` (counterparty only, `If-Match` targets `ChangeRequest` ETag). */
export function useAcceptScheduleChange(classId: string, requestId: string) {
  const command = useCommand(
    ({ etag }: { etag: string }, key: string): Promise<{ data: ChangeRequest; etag: string }> =>
      callWithEtag(
        api.POST("/schedule-change-requests/{requestId}/accept", {
          params: { path: { requestId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { acceptUnchanged: true },
        }),
      ),
    { commandType: "ACCEPT_SCHEDULE_CHANGE" },
  );
  useScheduleChangeInvalidate(classId, requestId, command.state === "confirmed" ? command.result : undefined);
  return command;
}

/** TX18: `rejectScheduleChange` (counterparty only, `If-Match` targets `ChangeRequest` ETag). */
export function useRejectScheduleChange(classId: string, requestId: string) {
  const command = useCommand(
    ({ etag, reason }: { etag: string; reason: string }, key: string): Promise<{ data: ChangeRequest; etag: string }> =>
      callWithEtag(
        api.POST("/schedule-change-requests/{requestId}/reject", {
          params: { path: { requestId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { reason },
        }),
      ),
    { commandType: "REJECT_SCHEDULE_CHANGE" },
  );
  useScheduleChangeInvalidate(classId, requestId, command.state === "confirmed" ? command.result : undefined);
  return command;
}

/** TX18: `withdrawScheduleChange` (proposer only, `If-Match` targets `ChangeRequest` ETag). */
export function useWithdrawScheduleChange(classId: string, requestId: string) {
  const command = useCommand(
    ({ etag, reason }: { etag: string; reason: string }, key: string): Promise<{ data: ChangeRequest; etag: string }> =>
      callWithEtag(
        api.POST("/schedule-change-requests/{requestId}/cancel", {
          params: { path: { requestId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { reason },
        }),
      ),
    { commandType: "CANCEL_SCHEDULE_CHANGE" },
  );
  useScheduleChangeInvalidate(classId, requestId, command.state === "confirmed" ? command.result : undefined);
  return command;
}

/** TX20: `endClass` (`If-Match` targets the class revision). */
export function useEndClass(classId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, reason }: { etag: string; reason: string }, key: string): Promise<EndResult> =>
      call(
        api.POST("/classes/{classId}/end", {
          params: { path: { classId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { reason },
        }),
      ),
    { commandType: "END_CLASS" },
  );
  const ended = command.state === "confirmed";
  useEffect(() => {
    if (!ended) return;
    void queryClient.invalidateQueries({ queryKey: classKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classRevisionKey(classId) });
    void queryClient.invalidateQueries({ queryKey: sessionsKey(classId) });
    void queryClient.invalidateQueries({ queryKey: scheduleChangesKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classGoalsKey(classId) });
    void queryClient.invalidateQueries({ queryKey: ["classes", "list"] });
  }, [ended, classId, queryClient]);
  return command;
}

/** `listClassGoals` newest first (`UC04`, `AC-UC04-03`). */
export function useClassGoals(classId: string) {
  return useQuery({
    queryKey: classGoalsKey(classId),
    queryFn: () => call(api.GET("/classes/{classId}/goal-versions", { params: { path: { classId } } })),
  });
}

/** `proposeClassGoal` (`If-Match` targets the class revision). */
export function useProposeClassGoal(classId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, goal }: { etag: string; goal: string }, key: string): Promise<ClassGoalVersion> =>
      call(
        api.POST("/classes/{classId}/goal-versions", {
          params: { path: { classId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { goal },
        }),
      ),
    { commandType: "PROPOSE_CLASS_GOAL" },
  );
  const proposed = command.state === "confirmed";
  useEffect(() => {
    if (!proposed) return;
    void queryClient.invalidateQueries({ queryKey: classRevisionKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classGoalsKey(classId) });
  }, [proposed, classId, queryClient]);
  return command;
}

/** `decideClassGoal` (`If-Match` targets the class revision). */
export function useDecideClassGoal(classId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({
      etag,
      goalVersionId,
      decision,
    }: {
      etag: string;
      goalVersionId: string;
      decision: GoalDecision;
    }, key: string): Promise<ClassGoalVersion> =>
      call(
        api.POST("/classes/{classId}/goal-versions/{goalVersionId}/decision", {
          params: { path: { classId, goalVersionId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { decision },
        }),
      ),
    { commandType: "DECIDE_CLASS_GOAL" },
  );
  const decided = command.state === "confirmed";
  useEffect(() => {
    if (!decided) return;
    void queryClient.invalidateQueries({ queryKey: classRevisionKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classKey(classId) });
    void queryClient.invalidateQueries({ queryKey: classGoalsKey(classId) });
  }, [decided, classId, queryClient]);
  return command;
}

type Part = { isPending: boolean; isError: boolean; error: Error | null; refetch: () => unknown };

/** One frame state for the reads a class screen needs, so a failure of any shows the load error. */
export function combine<T>(parts: Part[], data: T | undefined): QueryState<T> {
  return {
    isPending: parts.some((part) => part.isPending),
    isError: parts.some((part) => part.isError),
    error: parts.find((part) => part.error)?.error ?? null,
    data,
    refetch: () => parts.forEach((part) => void part.refetch()),
  };
}
