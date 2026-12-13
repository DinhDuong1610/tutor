"use server";

import { runCommand, type ActionResult } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { aiPolicyPayloadSchema } from "./schemas";
import type { AiPolicy, AiPolicyInput } from "./status";

export type UpdateAiPolicyInput = AiPolicyInput & { etag: string };
export type UpdateAiPolicyAnswer = ActionResult<AiPolicy>;

const INVALID_ANSWER = { state: "failed", title: "Dữ liệu chưa hợp lệ.", fields: {} } as const;

function normalizeNullableText(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/**
 * updateAiPolicy (UC11, UC14, AD08, INV-48, NFR08, NFR14): updates provider/model/cap/enabled
 * state with If-Match and Idempotency-Key. Never carries or accepts an API key.
 */
export async function updateAiPolicyAction(
  input: UpdateAiPolicyInput,
  idempotencyKey: string,
): Promise<UpdateAiPolicyAnswer> {
  if (input.etag.trim().length === 0) {
    return INVALID_ANSWER;
  }

  const parsed = aiPolicyPayloadSchema.safeParse({
    enabled: input.enabled,
    provider: normalizeNullableText(input.provider),
    model: normalizeNullableText(input.model),
    moneyCapVnd: input.moneyCapVnd,
    reason: input.reason,
  });

  if (!parsed.success) {
    return INVALID_ANSWER;
  }

  return runCommand(
    (await adminApi()).PUT("/admin/ai-policy", {
      params: {
        header: {
          "Idempotency-Key": idempotencyKey,
          "If-Match": input.etag.trim(),
        },
      },
      body: parsed.data,
    }),
  );
}
