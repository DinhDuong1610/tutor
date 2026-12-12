import type { components } from "@tutorbridge/api-client";
import { shortCode } from "@/shared/lib/short-code";
import type { StatusTone } from "@/shared/ui/status-label";

export { shortCode };

export type AssignedVerification = components["schemas"]["AssignedVerification"];
export type AssignedVerificationDetail = components["schemas"]["AssignedVerificationDetail"];
export type DecisionResult = components["schemas"]["VerificationDecisionInput"]["result"];

/** The stored status filter of AD03, in the frame's order; "Tất cả" sends none. */
export const FILTERS = [
  { value: "PENDING", label: "Đang chờ" },
  { value: "VERIFIED", label: "Đã xác minh" },
  { value: "REJECTED", label: "Đã từ chối" },
  { value: null, label: "Tất cả" },
] as const;

export type StatusFilter = (typeof FILTERS)[number]["value"];

/** The filter in the URL; anything else is the frame's default, "Đang chờ". */
export function filterOf(raw: string | string[] | undefined): StatusFilter {
  if (raw === "all") return null;
  return raw === "VERIFIED" || raw === "REJECTED" ? raw : "PENDING";
}

/**
 * The label of a record. NEEDS_INFO is PENDING with a reason (G3-D07-05) and a record whose profile version
 * was replaced can no longer be decided (OP-24): both are told apart from a plain wait (#68, agent's wording).
 */
export function statusOf(v: Pick<AssignedVerification, "status" | "reason" | "superseded">): { label: string; tone: StatusTone } {
  if (v.superseded) return { label: "Đã có phiên bản mới", tone: "warning" };
  switch (v.status) {
    case "VERIFIED":
      return { label: "Đã xác minh", tone: "success" };
    case "REJECTED":
      return { label: "Đã từ chối", tone: "danger" };
    case "PENDING":
      return v.reason ? { label: "Cần bổ sung", tone: "warning" } : { label: "Đang chờ", tone: "info" };
  }
}

/** Subjects as GS02 writes them; Lát 1 has one (r0a-scope). An unknown code is shown as it is. */
const SUBJECTS: Record<string, string> = { MATH8_ALGEBRA: "Toán 8, đại số" };
export const subjectName = (code: string) => SUBJECTS[code] ?? code;

/** The three results of AD04, with the frame's explanations. */
export const RESULTS: { value: DecisionResult; label: string; hint: string; done: string }[] = [
  { value: "VERIFIED", label: "Xác minh", hint: "Minh chứng đủ cho phạm vi ghi dưới đây.", done: "Xác minh" },
  { value: "NEEDS_INFO", label: "Yêu cầu bổ sung", hint: "Hồ sơ vẫn chờ; gia sư cần gửi thêm.", done: "Yêu cầu bổ sung" },
  { value: "REJECTED", label: "Từ chối", hint: "Minh chứng không đủ cho phạm vi xin xác minh.", done: "Từ chối" },
];

/** The "Đã ghi" line. A NEEDS_INFO record stays PENDING, so it does not leave the queue (agent's wording). */
export function recordedLine(result: DecisionResult, scope: string): string {
  const name = RESULTS.find((r) => r.value === result)?.done ?? result;
  return result === "NEEDS_INFO"
    ? `Đã ghi kết quả: ${name}, phạm vi ${scope}. Hồ sơ vẫn ở hàng chờ cho tới khi gia sư gửi thêm.`
    : `Đã ghi kết quả: ${name}, phạm vi ${scope}. Hồ sơ đã rời hàng chờ của bạn.`;
}

const MEDIA: Record<string, { name: string; extension: string }> = {
  "application/pdf": { name: "PDF", extension: "pdf" },
  "image/jpeg": { name: "Ảnh JPEG", extension: "jpg" },
  "image/png": { name: "Ảnh PNG", extension: "png" },
};
export const mediaOf = (type: string) => MEDIA[type] ?? { name: "Tệp", extension: "bin" };

/** "1,2 MB", "350 KB". */
export function sizeText(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toLocaleString("vi-VN", { maximumFractionDigits: 1 })} MB`;
  return `${Math.max(1, Math.round(bytes / 1024)).toLocaleString("vi-VN")} KB`;
}
