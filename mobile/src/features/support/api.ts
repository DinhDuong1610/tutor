import { useInfiniteQuery, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { ApiError, call, callWithEtag } from "@/shared/api/errors";
import type {
  ApproveSupportGrantInput,
  SupportAccessGrant,
  SupportCase,
  SupportCaseInput,
  SupportGrantRequest,
  SupportGrantRequestView,
  SupportMessage,
} from "./labels";

const PAGE_LIMIT = 50;

export const supportCasesKey = () => ["support", "cases"] as const;
export const supportCaseKey = (caseId: string) => ["support", "cases", caseId] as const;
export const caseMessagesKey = (caseId: string) => ["support", "cases", caseId, "messages"] as const;
export const caseGrantRequestsKey = (caseId: string) =>
  ["support", "cases", caseId, "grant-requests"] as const;
export const pendingGrantRequestsKey = () => ["support", "grant-requests", "pending"] as const;
export const supportGrantRequestKey = (grantRequestId: string) =>
  ["support", "grant-requests", grantRequestId] as const;
export const supportGrantKey = (grantId: string) => ["support", "grants", grantId] as const;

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

/** `getSupportCase` (COM03) with strong `ETag` (`If-Match` for `appendSupportMessage`). */
export function useSupportCase(caseId: string) {
  return useQuery({
    queryKey: supportCaseKey(caseId),
    queryFn: () =>
      callWithEtag(
        api.GET("/support/cases/{caseId}", {
          params: { path: { caseId } },
        }),
      ),
  });
}

/** `listCaseMessages` (COM03): cursor-paginated exchange history (`REPORTER_AND_SUPPORT` only). */
export function useCaseMessages(caseId: string) {
  return useInfiniteQuery({
    queryKey: caseMessagesKey(caseId),
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) =>
      call(
        api.GET("/support/cases/{caseId}/messages", {
          params: {
            path: { caseId },
            query: { limit: PAGE_LIMIT, ...(pageParam ? { cursor: pageParam } : {}) },
          },
        }),
      ),
    getNextPageParam: (page) => page.nextCursor,
  });
}

/**
 * `listCaseGrantRequests` (COM03): reads grant requests for a case where the caller is the source owner.
 * Gracefully treats 403/404 as empty so a reporter who does not own any cited material can still view their case.
 */
export function useOptionalCaseGrantRequests(caseId: string | undefined, enabled = true) {
  return useQuery({
    queryKey: caseGrantRequestsKey(caseId ?? ""),
    enabled: enabled && caseId !== undefined,
    queryFn: async (): Promise<SupportGrantRequestView[]> => {
      try {
        const page = await call(
          api.GET("/support/cases/{caseId}/grant-requests", {
            params: { path: { caseId: caseId! }, query: { limit: PAGE_LIMIT } },
          }),
        );
        return page.items;
      } catch (error) {
        if (error instanceof ApiError && (error.problem.status === 403 || error.problem.status === 404)) {
          return [];
        }
        throw error;
      }
    },
  });
}

/** `getSupportGrantRequest` (COM03) with strong `ETag` (`If-Match` for approve/reject). */
export function useSupportGrantRequest(grantRequestId: string) {
  return useQuery({
    queryKey: supportGrantRequestKey(grantRequestId),
    queryFn: () =>
      callWithEtag(
        api.GET("/support/grant-requests/{grantRequestId}", {
          params: { path: { grantRequestId } },
        }),
      ),
  });
}

/** `getSupportGrant` (COM03) with strong `ETag` (`If-Match` for `revokeSupportAccess`). */
export function useSupportGrant(grantId: string | null) {
  return useQuery({
    queryKey: supportGrantKey(grantId ?? ""),
    enabled: grantId !== null,
    queryFn: () =>
      callWithEtag(
        api.GET("/support/grants/{grantId}", {
          params: { path: { grantId: grantId! } },
        }),
      ),
  });
}

/** Best-effort lookup of material title for COM03 temporary access screen; falls back to null on 403/404. */
export function useOptionalMaterialTitle(materialVersionId: string | undefined) {
  return useQuery({
    queryKey: ["support", "material-title", materialVersionId ?? ""] as const,
    enabled: materialVersionId !== undefined,
    queryFn: async (): Promise<string | null> => {
      try {
        const version = await call(
          api.GET("/material-versions/{materialVersionId}", {
            params: { path: { materialVersionId: materialVersionId! } },
          }),
        );
        return version.title;
      } catch (error) {
        if (error instanceof ApiError && (error.problem.status === 403 || error.problem.status === 404)) {
          return null;
        }
        throw error;
      }
    },
  });
}

/** `createSupportCase` (COM03): creates a support case with `Idempotency-Key`. */
export function useCreateSupportCase() {
  const queryClient = useQueryClient();
  const command = useCommand(
    (input: SupportCaseInput, key: string): Promise<{ data: SupportCase; etag?: string }> =>
      api
        .POST("/support/cases", {
          params: { header: { "Idempotency-Key": key } },
          body: input,
        })
        .then(async (res) => {
          const data = await call(Promise.resolve(res));
          const etag = res.response.headers.get("ETag") ?? undefined;
          return { data, etag };
        }),
  );

  const created = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!created) return;
    if (created.etag) {
      queryClient.setQueryData(supportCaseKey(created.data.id), {
        data: created.data,
        etag: created.etag,
      });
    }
    void queryClient.invalidateQueries({ queryKey: supportCasesKey() });
  }, [created, queryClient]);

  return command;
}

/** `appendSupportMessage` (COM03): appends a reporter message (`If-Match` + `Idempotency-Key`). */
export function useAppendSupportMessage(caseId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, text }: { etag: string; text: string }, key: string): Promise<SupportMessage> =>
      call(
        api.POST("/support/cases/{caseId}/messages", {
          params: { path: { caseId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { text, audience: "REPORTER_AND_SUPPORT" },
        }),
      ),
  );

  const sent = command.state === "confirmed";
  useEffect(() => {
    if (!sent) return;
    void queryClient.invalidateQueries({ queryKey: caseMessagesKey(caseId) });
    void queryClient.invalidateQueries({ queryKey: supportCaseKey(caseId) });
    void queryClient.invalidateQueries({ queryKey: supportCasesKey() });
  }, [sent, caseId, queryClient]);

  return command;
}

/** `approveSupportAccess` (COM03 / CR-006): source owner grants `VIEW_ORIGINAL` ≤ 24h (`If-Match`). */
export function useApproveSupportAccess(grantRequestId: string, caseId?: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    (
      { etag, expiresAt }: { etag: string; expiresAt: ApproveSupportGrantInput["expiresAt"] },
      key: string,
    ): Promise<{ data: SupportAccessGrant; etag: string }> =>
      callWithEtag(
        api.POST("/support/grant-requests/{grantRequestId}/approve", {
          params: {
            path: { grantRequestId },
            header: { "Idempotency-Key": key, "If-Match": etag },
          },
          body: { expiresAt, capability: "VIEW_ORIGINAL" },
        }),
      ),
  );

  const approved = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!approved) return;
    queryClient.setQueryData(supportGrantKey(approved.data.id), approved);
    void queryClient.invalidateQueries({ queryKey: supportGrantRequestKey(grantRequestId) });
    void queryClient.invalidateQueries({ queryKey: pendingGrantRequestsKey() });
    if (caseId) {
      void queryClient.invalidateQueries({ queryKey: caseGrantRequestsKey(caseId) });
    }
  }, [approved, grantRequestId, caseId, queryClient]);

  return command;
}

/** `rejectSupportAccess` (COM03): source owner rejects a temporary access request (`If-Match`). */
export function useRejectSupportAccess(grantRequestId: string, caseId?: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    (
      { etag, reason }: { etag: string; reason: string },
      key: string,
    ): Promise<{ data: SupportGrantRequest; etag: string }> =>
      callWithEtag(
        api.POST("/support/grant-requests/{grantRequestId}/reject", {
          params: {
            path: { grantRequestId },
            header: { "Idempotency-Key": key, "If-Match": etag },
          },
          body: { reason },
        }),
      ),
  );

  const rejected = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!rejected) return;
    queryClient.setQueryData(supportGrantRequestKey(grantRequestId), rejected);
    void queryClient.invalidateQueries({ queryKey: pendingGrantRequestsKey() });
    if (caseId) {
      void queryClient.invalidateQueries({ queryKey: caseGrantRequestsKey(caseId) });
    }
  }, [rejected, grantRequestId, caseId, queryClient]);

  return command;
}

/** `revokeSupportAccess` (COM03 / INV-04): revokes an active temporary access grant immediately (`If-Match`). */
export function useRevokeSupportAccess(
  grantId: string | null,
  grantRequestId: string,
  caseId?: string,
) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, reason }: { etag: string; reason: string }, key: string) => {
      if (!grantId) {
        throw new Error("Missing grantId for revokeSupportAccess.");
      }
      return call(
        api.DELETE("/support/grants/{grantId}", {
          params: { path: { grantId }, header: { "Idempotency-Key": key, "If-Match": etag } },
          body: { reason },
        }),
      );
    },
  );

  const revoked = command.state === "confirmed";
  useEffect(() => {
    if (!revoked) return;
    if (grantId) {
      void queryClient.invalidateQueries({ queryKey: supportGrantKey(grantId) });
    }
    void queryClient.invalidateQueries({ queryKey: supportGrantRequestKey(grantRequestId) });
    void queryClient.invalidateQueries({ queryKey: pendingGrantRequestsKey() });
    if (caseId) {
      void queryClient.invalidateQueries({ queryKey: caseGrantRequestsKey(caseId) });
    }
  }, [revoked, grantId, grantRequestId, caseId, queryClient]);

  return command;
}
