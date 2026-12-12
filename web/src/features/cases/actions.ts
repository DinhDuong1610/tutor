"use server";

import { runCommand, type ActionResult } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import {
  appendMessageForm,
  approveAccessPayload,
  assignCaseForm,
  requestAccessPayload,
  revokeAccessPayload,
  transitionCaseInput,
  type AppendMessageForm,
  type ApproveAccessPayload,
  type AssignCaseForm,
  type RequestAccessPayload,
  type RevokeAccessPayload,
  type TransitionCaseInputForm,
} from "./schemas";
import type { MinimalReceipt, SupportAccessGrant, SupportCase, SupportGrantRequest, SupportMessage } from "./status";

export type AssignCaseInput = AssignCaseForm & { caseId: string; etag: string };
export type AssignCaseAnswer = ActionResult<{ id: string; state: SupportCase["state"]; revision: number }>;

export type TransitionCaseActionInput = TransitionCaseInputForm & { caseId: string; etag: string };
export type TransitionCaseAnswer = ActionResult<{
  id: string;
  state: SupportCase["state"];
  revision: number;
  resolution: string | null;
}>;

export type AppendMessageInput = AppendMessageForm & { caseId: string; etag: string };
export type AppendMessageAnswer = ActionResult<SupportMessage>;

export type RequestAccessInput = RequestAccessPayload & { caseId: string; etag: string };
export type RequestAccessAnswer = ActionResult<SupportGrantRequest>;

export type ApproveAccessInput = ApproveAccessPayload & { grantRequestId: string; etag: string };
export type ApproveAccessAnswer = ActionResult<{ grant: SupportAccessGrant; etag: string | null }>;

export type RevokeAccessInput = RevokeAccessPayload & { grantId: string; etag: string };
export type RevokeAccessAnswer = ActionResult<MinimalReceipt>;

const INVALID_ANSWER = { state: "failed", title: "Dữ liệu chưa hợp lệ.", fields: {} } as const;

async function runCommandWithEtag<T>(
  request: Promise<{ data?: T; error?: unknown; response: Response }>,
): Promise<ActionResult<{ item: T; etag: string | null }>> {
  let etag: string | null = null;
  const answer = await runCommand(
    request.then((res) => {
      etag = res.response.headers.get("ETag");
      return res;
    }),
  );
  return answer.state === "confirmed" ? { state: "confirmed", data: { item: answer.data, etag } } : answer;
}

/**
 * assignSupportCase (UC14, AD06/AD07): assigns a support case to an operator with SUPPORT capability.
 * Uses If-Match (INV-23) and Idempotency-Key (INV-20).
 */
export async function assignSupportCaseAction(
  input: AssignCaseInput,
  idempotencyKey: string,
): Promise<AssignCaseAnswer> {
  const parsed = assignCaseForm.safeParse(input);
  if (!parsed.success) return INVALID_ANSWER;
  const answer = await runCommand(
    (await adminApi()).POST("/admin/cases/{caseId}/assign", {
      params: {
        path: { caseId: input.caseId },
        header: { "Idempotency-Key": idempotencyKey, "If-Match": input.etag },
      },
      body: parsed.data,
    }),
  );
  return answer.state === "confirmed"
    ? { state: "confirmed", data: { id: answer.data.id, state: answer.data.state, revision: answer.data.revision } }
    : answer;
}

/**
 * transitionSupportCase (UC14, AD07): transitions case state along NEW -> IN_PROGRESS -> WAITING_INFO|RESOLVED -> CLOSED,
 * or reopens RESOLVED|CLOSED -> IN_PROGRESS while keeping history (AC-UC14-04).
 */
export async function transitionSupportCaseAction(
  input: TransitionCaseActionInput,
  idempotencyKey: string,
): Promise<TransitionCaseAnswer> {
  const parsed = transitionCaseInput.safeParse(input);
  if (!parsed.success) return INVALID_ANSWER;
  const { state, reason, result } = parsed.data;
  const answer = await runCommand(
    (await adminApi()).POST("/admin/cases/{caseId}/transition", {
      params: {
        path: { caseId: input.caseId },
        header: { "Idempotency-Key": idempotencyKey, "If-Match": input.etag },
      },
      body: { state, reason, ...(result ? { result } : {}) },
    }),
  );
  return answer.state === "confirmed"
    ? {
        state: "confirmed",
        data: {
          id: answer.data.id,
          state: answer.data.state,
          revision: answer.data.revision,
          resolution: answer.data.resolution,
        },
      }
    : answer;
}

/**
 * appendSupportMessage (UC14, AD07): appends a reply to the case thread; never silently changes case state.
 */
export async function appendSupportMessageAction(
  input: AppendMessageInput,
  idempotencyKey: string,
): Promise<AppendMessageAnswer> {
  const parsed = appendMessageForm.safeParse(input);
  if (!parsed.success) return INVALID_ANSWER;
  return runCommand(
    (await adminApi()).POST("/support/cases/{caseId}/messages", {
      params: {
        path: { caseId: input.caseId },
        header: { "Idempotency-Key": idempotencyKey, "If-Match": input.etag },
      },
      // Visible to the reporter until AD07 offers internal notes (contract SupportMessageInput.audience).
      body: { ...parsed.data, audience: "REPORTER_AND_SUPPORT" },
    }),
  );
}

/**
 * requestSupportAccess (UC14, AD07, INV-04): creates a VIEW_ORIGINAL access request (max 24h).
 * Creating a request grants no content access until the source owner approves.
 */
export async function requestSupportAccessAction(
  input: RequestAccessInput,
  idempotencyKey: string,
): Promise<RequestAccessAnswer> {
  const parsed = requestAccessPayload.safeParse(input);
  if (!parsed.success) return INVALID_ANSWER;
  return runCommand(
    (await adminApi()).POST("/admin/cases/{caseId}/grant-requests", {
      params: {
        path: { caseId: input.caseId },
        header: { "Idempotency-Key": idempotencyKey, "If-Match": input.etag },
      },
      body: { ...parsed.data, capability: "VIEW_ORIGINAL" },
    }),
  );
}

/**
 * approveSupportAccess (UC14, CR-006): approves a pending VIEW_ORIGINAL request for up to 24h.
 * Captures the new grant's ETag from the response header so the caller can revoke it safely with If-Match.
 */
export async function approveSupportAccessAction(
  input: ApproveAccessInput,
  idempotencyKey: string,
): Promise<ApproveAccessAnswer> {
  const parsed = approveAccessPayload.safeParse(input);
  if (!parsed.success) return INVALID_ANSWER;
  const answer = await runCommandWithEtag(
    (await adminApi()).POST("/support/grant-requests/{grantRequestId}/approve", {
      params: {
        path: { grantRequestId: input.grantRequestId },
        header: { "Idempotency-Key": idempotencyKey, "If-Match": input.etag },
      },
      body: { ...parsed.data, capability: "VIEW_ORIGINAL" },
    }),
  );
  return answer.state === "confirmed"
    ? { state: "confirmed", data: { grant: answer.data.item, etag: answer.data.etag } }
    : answer;
}

/**
 * revokeSupportAccess (UC14, AD07, INV-04): revokes a temporary grant immediately at commit.
 */
export async function revokeSupportAccessAction(
  input: RevokeAccessInput,
  idempotencyKey: string,
): Promise<RevokeAccessAnswer> {
  const parsed = revokeAccessPayload.safeParse(input);
  if (!parsed.success || input.etag.trim().length === 0) return INVALID_ANSWER;
  return runCommand(
    (await adminApi()).DELETE("/support/grants/{grantId}", {
      params: {
        path: { grantId: input.grantId },
        header: { "Idempotency-Key": idempotencyKey, "If-Match": input.etag.trim() },
      },
      body: parsed.data,
    }),
  );
}
