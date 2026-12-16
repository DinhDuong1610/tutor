import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { ApiError, call } from "@/shared/api/errors";

export type MatchingRun = components["schemas"]["MatchingRun"];
export type Candidate = components["schemas"]["Candidate"];
export type MatchInput = components["schemas"]["MatchInput"];

export const EMBEDDING_WAIT_MAX_MS = 2 * 60 * 1000;
export const DEFAULT_EMBEDDING_RETRY_SECONDS = 3;

export type EmbeddingWaitState = "idle" | "waiting" | "timed_out";

/** What PH06 searches from: the confirmed version on screen and the ETag of its revision. */
export type RunInput = {
  needId: string;
  needVersionId: string;
  etag: string;
  /** Defaults to `"B"` for current R0 screens; CR-017 AI screens pass `"S"`. */
  mode?: "S" | "B";
  fallbackExplicitlyChosen?: boolean;
};

export type HideTutorInput = {
  needId: string;
  tutorId: string;
};

export type CreateMatchingRunOptions = {
  /** Maximum time to keep retrying 409 EMBEDDING_PENDING before offering fallback B (defaults to 2 minutes). */
  maxEmbeddingWaitMs?: number;
  now?: () => number;
  sleep?: (ms: number, signal: AbortSignal) => Promise<void>;
};

class EmbeddingWaitAbortedError extends Error {
  constructor() {
    super("Embedding wait aborted");
    this.name = "EmbeddingWaitAbortedError";
  }
}

function defaultSleep(ms: number, signal: AbortSignal): Promise<void> {
  if (signal.aborted) {
    return Promise.reject(new EmbeddingWaitAbortedError());
  }
  return new Promise((resolve, reject) => {
    const onAbort = () => {
      clearTimeout(timer);
      reject(new EmbeddingWaitAbortedError());
    };
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

function isEmbeddingPendingError(error: unknown): error is ApiError {
  return error instanceof ApiError && error.problem.status === 409 && error.code === "EMBEDDING_PENDING";
}

/**
 * createMatchingRun (UC05, TX03, CR-017): defaults to mode B (`fallbackExplicitlyChosen: true`) for
 * current callers, and supports mode S with automatic `Retry-After` polling using the same
 * `Idempotency-Key` when the server answers 409 `EMBEDDING_PENDING` (PLAN-MATCHING-AI K10). Once
 * waiting exceeds 2 minutes, stops and reports `embeddingTimedOut: true` so the screen can offer B.
 */
export function useCreateMatchingRun(options: CreateMatchingRunOptions = {}) {
  const maxWaitMs = options.maxEmbeddingWaitMs ?? EMBEDDING_WAIT_MAX_MS;
  const now = options.now ?? (() => Date.now());
  const sleep = options.sleep ?? defaultSleep;

  const [embeddingState, setEmbeddingState] = useState<EmbeddingWaitState>("idle");
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);
  const [abortedByReset, setAbortedByReset] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  const command = useCommand(
    async (input: RunInput, key: string): Promise<MatchingRun> => {
      const mode = input.mode ?? "B";
      const body: MatchInput =
        mode === "S"
          ? {
              mode: "S",
              needVersionId: input.needVersionId,
              ...(input.fallbackExplicitlyChosen !== undefined
                ? { fallbackExplicitlyChosen: input.fallbackExplicitlyChosen }
                : {}),
            }
          : {
              mode: "B",
              needVersionId: input.needVersionId,
              fallbackExplicitlyChosen: input.fallbackExplicitlyChosen ?? true,
            };

      setAbortedByReset(false);

      if (mode === "B") {
        setEmbeddingState("idle");
        setRetryAttempt(0);
        setRetryAfterSeconds(null);
        return call(
          api.POST("/needs/{needId}/matching-runs", {
            params: { path: { needId: input.needId }, header: { "Idempotency-Key": key, "If-Match": input.etag } },
            body,
          }),
        );
      }

      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      const startedAt = now();
      let attempts = 0;

      while (true) {
        if (controller.signal.aborted) {
          throw new EmbeddingWaitAbortedError();
        }
        try {
          const run = await call(
            api.POST("/needs/{needId}/matching-runs", {
              params: { path: { needId: input.needId }, header: { "Idempotency-Key": key, "If-Match": input.etag } },
              body,
            }),
          );
          if (!controller.signal.aborted) {
            setEmbeddingState("idle");
            setRetryAfterSeconds(null);
          }
          return run;
        } catch (error) {
          if (isEmbeddingPendingError(error)) {
            const waitSeconds = error.retryAfterSeconds ?? DEFAULT_EMBEDDING_RETRY_SECONDS;
            const waitMs = waitSeconds * 1000;
            const elapsedMs = Math.max(0, now() - startedAt);
            if (elapsedMs >= maxWaitMs || elapsedMs + waitMs > maxWaitMs) {
              if (!controller.signal.aborted) {
                setEmbeddingState("timed_out");
                setRetryAfterSeconds(null);
              }
              throw error;
            }
            attempts += 1;
            if (!controller.signal.aborted) {
              setEmbeddingState("waiting");
              setRetryAttempt(attempts);
              setRetryAfterSeconds(waitSeconds);
            }
            await sleep(waitMs, controller.signal);
            continue;
          }
          if (!controller.signal.aborted && !(error instanceof EmbeddingWaitAbortedError)) {
            setEmbeddingState("idle");
            setRetryAfterSeconds(null);
          }
          throw error;
        }
      }
    },
    { commandType: "CREATE_MATCHING_RUN" },
  );

  const reset = useCallback(() => {
    setAbortedByReset(true);
    abortRef.current?.abort();
    abortRef.current = null;
    setEmbeddingState("idle");
    setRetryAttempt(0);
    setRetryAfterSeconds(null);
    command.reset();
  }, [command]);

  const maskingAbortedFailure = abortedByReset && command.state === "failed" && command.error === null;

  useEffect(() => {
    if (maskingAbortedFailure) {
      command.reset();
    }
  }, [maskingAbortedFailure, command]);

  return {
    ...command,
    state: maskingAbortedFailure ? ("idle" as const) : command.state,
    reset,
    embeddingState,
    embeddingTimedOut: embeddingState === "timed_out",
    retryAttempt,
    retryAfterSeconds,
  };
}

/**
 * hideTutorForNeed (CR-017 E1, TX03): hides a tutor from future matching runs of one need.
 * Idempotent with `Idempotency-Key`; repeating for the same tutor answers 204.
 */
export function useHideTutorForNeed() {
  const queryClient = useQueryClient();
  const command = useCommand(
    async ({ needId, tutorId }: HideTutorInput, key: string): Promise<boolean> => {
      await call(
        api.POST("/needs/{needId}/hidden-tutors", {
          params: { path: { needId }, header: { "Idempotency-Key": key } },
          body: { tutorId },
        }),
      );
      return true;
    },
    { commandType: "HIDE_TUTOR_FOR_NEED" },
  );

  const hidden = command.state === "confirmed";
  useEffect(() => {
    if (!hidden) return;
    void queryClient.invalidateQueries({ queryKey: ["matching-runs"] });
  }, [hidden, queryClient]);

  return command;
}

/** getMatchingRun: a stored run reads the same every time (INV-37). The server checks the need's owner. */
export function useMatchingRun(runId: string) {
  return useQuery({
    queryKey: ["matching-runs", runId] as const,
    queryFn: () => call(api.GET("/matching-runs/{runId}", { params: { path: { runId } } })),
  });
}

/** getTutorPublic: the tutor's current approved public profile, never contacts or evidence (BR07). */
export function useTutorPublic(tutorId: string, runId?: string) {
  const normalizedRunId = runId?.trim() || undefined;
  return useQuery({
    queryKey: normalizedRunId
      ? (["tutors", "public", tutorId, normalizedRunId] as const)
      : (["tutors", "public", tutorId] as const),
    queryFn: () =>
      call(
        api.GET("/tutors/{tutorId}/public-profile", {
          params: {
            path: { tutorId },
            ...(normalizedRunId ? { query: { runId: normalizedRunId } } : {}),
          },
        }),
      ),
  });
}
