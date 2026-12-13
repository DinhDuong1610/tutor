"use server";

import { runCommand, type ActionResult } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { UUID_RE } from "@/shared/lib/admin";
import {
  holdMinimalPayloadSchema,
  releaseHoldSchema,
  retryStoresSchema,
  type HoldMinimalPayload,
  type ReleaseHoldForm,
  type RetryStoresForm,
} from "./schemas";
import type { PrivacyHold, PrivacyRequest } from "./status";

export type HoldMinimalActionInput = HoldMinimalPayload & { requestId: string; etag: string };
export type HoldMinimalAnswer = ActionResult<PrivacyHold>;

export type ReleaseHoldActionInput = ReleaseHoldForm & {
  requestId: string;
  holdId: string;
  etag: string;
};
export type ReleaseHoldAnswer = ActionResult<PrivacyHold>;

export type RetryStoresActionInput = RetryStoresForm & { requestId: string; etag: string };
export type RetryStoresAnswer = ActionResult<PrivacyRequest>;

const INVALID_ANSWER = { state: "failed", title: "Dữ liệu chưa hợp lệ.", fields: {} } as const;

/**
 * holdMinimalPrivacyData (UC16, AD09, BR08): places a minimal-scope dispute hold with review date
 * <= 30 days and notifies the requester without restoring user access.
 */
export async function holdMinimalPrivacyDataAction(
  input: HoldMinimalActionInput,
  idempotencyKey: string,
): Promise<HoldMinimalAnswer> {
  if (!UUID_RE.test(input.requestId) || input.etag.trim().length === 0) {
    return INVALID_ANSWER;
  }
  const parsed = holdMinimalPayloadSchema.safeParse({
    minimalScope: input.minimalScope,
    reason: input.reason,
    reviewAt: input.reviewAt,
  });
  if (!parsed.success) {
    return INVALID_ANSWER;
  }

  return runCommand(
    (await adminApi()).POST("/admin/privacy/{requestId}/hold", {
      params: {
        path: { requestId: input.requestId },
        header: {
          "Idempotency-Key": idempotencyKey,
          "If-Match": input.etag.trim(),
        },
      },
      body: parsed.data,
    }),
  );
}

/**
 * retryPrivacyStores (UC16, AD09, INV-62): re-queues FAILED store tasks for a privacy request;
 * never marks deletion complete while any store remains unfinished or access remains.
 */
export async function retryPrivacyStoresAction(
  input: RetryStoresActionInput,
  idempotencyKey: string,
): Promise<RetryStoresAnswer> {
  if (!UUID_RE.test(input.requestId) || input.etag.trim().length === 0) {
    return INVALID_ANSWER;
  }
  const parsed = retryStoresSchema.safeParse({ reason: input.reason });
  if (!parsed.success) {
    return INVALID_ANSWER;
  }

  return runCommand(
    (await adminApi()).POST("/admin/privacy/{requestId}/retry", {
      params: {
        path: { requestId: input.requestId },
        header: {
          "Idempotency-Key": idempotencyKey,
          "If-Match": input.etag.trim(),
        },
      },
      body: parsed.data,
    }),
  );
}

/**
 * releaseMinimalPrivacyHold (UC16, AD09, FK-15): releases a minimal-scope hold after review
 * with required reason, Idempotency-Key, and If-Match; purge of the held part resumes.
 */
export async function releaseMinimalPrivacyHoldAction(
  input: ReleaseHoldActionInput,
  idempotencyKey: string,
): Promise<ReleaseHoldAnswer> {
  if (!UUID_RE.test(input.requestId) || !UUID_RE.test(input.holdId) || input.etag.trim().length === 0) {
    return INVALID_ANSWER;
  }
  const parsed = releaseHoldSchema.safeParse({ reason: input.reason });
  if (!parsed.success) {
    return INVALID_ANSWER;
  }

  return runCommand(
    (await adminApi()).POST("/admin/privacy/{requestId}/holds/{holdId}/release", {
      params: {
        path: { requestId: input.requestId, holdId: input.holdId },
        header: {
          "Idempotency-Key": idempotencyKey,
          "If-Match": input.etag.trim(),
        },
      },
      body: parsed.data,
    }),
  );
}
