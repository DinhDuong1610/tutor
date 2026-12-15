"use server";

import { runCommand, type ActionResult } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { decisionForm, type DecisionForm } from "./schemas";
import type { VerificationKind } from "./status";

export type DecisionInput = DecisionForm & { verificationId: string; profileVersionId: string; etag: string };
export type DecisionAnswer = ActionResult<{
  status: string;
  scope: string;
  verifiedKinds?: VerificationKind[];
}>;

/**
 * decideVerification (UC03) against the exact submitted version and the revision on screen: If-Match is
 * the record's ETag (INV-23) and the key comes from useServerCommand, so a retry reuses it (INV-20). The
 * server checks the assignment, VERIFY and self-review again (INV-05).
 */
export async function decideVerification(input: DecisionInput, idempotencyKey: string): Promise<DecisionAnswer> {
  const parsed = decisionForm.safeParse(input);
  if (!parsed.success) {
    return { state: "failed", title: "Dữ liệu chưa hợp lệ.", fields: {} };
  }
  const { result, scope, reason, verifiedKinds, criminalRecordIssuedOn } = parsed.data;
  const body = {
    profileVersionId: input.profileVersionId,
    result,
    scope,
    reason,
    ...(verifiedKinds && verifiedKinds.length > 0 ? { verifiedKinds } : {}),
    ...(verifiedKinds?.includes("CRIMINAL_RECORD") && criminalRecordIssuedOn ? { criminalRecordIssuedOn } : {}),
  };
  const answer = await runCommand(
    (await adminApi()).POST("/admin/verifications/{verificationId}/decision", {
      params: {
        path: { verificationId: input.verificationId },
        header: { "Idempotency-Key": idempotencyKey, "If-Match": input.etag },
      },
      body,
    }),
  );
  return answer.state === "confirmed"
    ? {
        state: "confirmed",
        data: {
          status: answer.data.status,
          scope: answer.data.scope,
          ...(answer.data.verifiedKinds !== undefined ? { verifiedKinds: answer.data.verifiedKinds } : {}),
        },
      }
    : answer;
}
