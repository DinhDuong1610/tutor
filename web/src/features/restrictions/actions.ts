"use server";

import { runCommand, type ActionResult } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { UUID_RE } from "@/shared/lib/admin";
import { restrictionPayloadSchema, type RestrictionPayload } from "./schemas";
import type { MinimalReceipt } from "./status";

export type RestrictionActionInput = RestrictionPayload & { accountId: string; etag: string };
export type RestrictionAnswer = ActionResult<MinimalReceipt>;

const INVALID_ANSWER = { state: "failed", title: "Dữ liệu chưa hợp lệ.", fields: {} } as const;

async function mutateRestriction(
  mode: "lock" | "unlock",
  input: RestrictionActionInput,
  idempotencyKey: string,
): Promise<RestrictionAnswer> {
  if (!UUID_RE.test(input.accountId) || input.etag.trim().length === 0) {
    return INVALID_ANSWER;
  }
  const parsed = restrictionPayloadSchema.safeParse({
    caseId: input.caseId ?? "",
    reason: input.reason,
  });
  if (!parsed.success) {
    return INVALID_ANSWER;
  }
  const caseId = parsed.data.caseId && parsed.data.caseId.length > 0 ? parsed.data.caseId : undefined;
  const body = { reason: parsed.data.reason, ...(caseId ? { caseId } : {}) };
  const headers = { "Idempotency-Key": idempotencyKey, "If-Match": input.etag.trim() };
  const api = await adminApi();

  return runCommand(
    mode === "lock"
      ? api.POST("/admin/accounts/{accountId}/lock", { params: { path: { accountId: input.accountId }, header: headers }, body })
      : api.POST("/admin/accounts/{accountId}/unlock", { params: { path: { accountId: input.accountId }, header: headers }, body }),
  );
}

/**
 * lockAccount (UC14, AD05, AC-UC14-02): revokes active sessions and excludes tutor profile from
 * matching without deleting classes or history. Uses If-Match (INV-23) and Idempotency-Key (INV-20).
 */
export async function lockAccountAction(
  input: RestrictionActionInput,
  idempotencyKey: string,
): Promise<RestrictionAnswer> {
  return mutateRestriction("lock", input, idempotencyKey);
}

/**
 * unlockAccount (UC14, AD05, AT11): restores account status to ACTIVE so the user can sign in
 * with a new session; sessions issued before locking stay revoked.
 */
export async function unlockAccountAction(
  input: RestrictionActionInput,
  idempotencyKey: string,
): Promise<RestrictionAnswer> {
  return mutateRestriction("unlock", input, idempotencyKey);
}
