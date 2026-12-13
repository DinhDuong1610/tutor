import type { components } from "@tutorbridge/api-client";
import { formatVnd } from "@tutorbridge/shared";
import type { StatusTone } from "@/shared/ui/status-label";

export type AiPolicy = components["schemas"]["AiPolicy"];
export type AiPolicyInput = components["schemas"]["AiPolicyInput"];

export function aiEnabledStatusOf(enabled: boolean): { label: string; tone: StatusTone } {
  return enabled ? { label: "Đang bật", tone: "success" } : { label: "Đang tắt", tone: "warning" };
}

/** Parses a positive whole-number VND amount (>= 1), returning null when blank or "invalid" otherwise. */
export function parsePositiveIntInput(raw: string): number | null | "invalid" {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (!/^[0-9]+$/.test(trimmed)) return "invalid";
  const parsed = Number(trimmed);
  if (!Number.isSafeInteger(parsed) || parsed < 1) return "invalid";
  return parsed;
}

/** Formats a positive integer VND string for live preview while typing; null if blank or invalid. */
export function formatMoneyPreview(raw: string): string | null {
  const parsed = parsePositiveIntInput(raw);
  if (parsed === null || parsed === "invalid") return null;
  return formatVnd(parsed);
}

export function budgetRemainingVnd(policy: Pick<AiPolicy, "moneyCapVnd" | "spentVnd">): number | null {
  if (policy.moneyCapVnd === null) return null;
  return Math.max(0, policy.moneyCapVnd - policy.spentVnd);
}
