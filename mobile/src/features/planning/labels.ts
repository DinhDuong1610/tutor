import type { components } from "@tutorbridge/api-client";
import type { ChoiceOption } from "@/shared/ui/ChoiceGroup";
import type { IconName } from "@/shared/ui/Icon";
import type { StatusTone } from "@/shared/ui/StatusLabel";

export type Context = components["schemas"]["Context"];
export type ContextInput = components["schemas"]["ContextInput"];
export type AiAvailability = components["schemas"]["AiAvailability"];
export type AiJob = components["schemas"]["AiJob"];
export type AiJobInput = components["schemas"]["AiJobInput"];
export type Activity = components["schemas"]["Activity"];
export type ActivityKind = Activity["kind"];
export type Citation = components["schemas"]["Citation"];
export type PlanDraft = components["schemas"]["PlanDraft"];
export type PlanDraftInput = components["schemas"]["PlanDraftInput"];
export type Publication = components["schemas"]["Publication"];
export type ReviewInput = components["schemas"]["ReviewInput"];
export type PublishInput = components["schemas"]["PublishInput"];
export type CancelReasonCode = components["schemas"]["ReasonInput"]["reasonCode"];

export const ACTIVITY_KIND_LABELS: Record<ActivityKind, string> = {
  REVIEW: "Ôn lại",
  DISCOVERY: "Khám phá",
  PRACTICE: "Luyện tập",
  APPLICATION: "Vận dụng",
  SUMMARY: "Tổng kết",
};

export const ACTIVITY_KIND_OPTIONS: readonly ChoiceOption[] = (
  ["REVIEW", "DISCOVERY", "PRACTICE", "APPLICATION", "SUMMARY"] as const
).map((kind) => ({
  value: kind,
  label: ACTIVITY_KIND_LABELS[kind],
}));

export const ORIGIN_LABELS: Record<PlanDraft["origin"], string> = {
  AI: "Từ AI",
  MANUAL: "Tự soạn",
  MIXED: "AI · Đã chỉnh",
};

export const DRAFT_STATE_LABELS: Record<
  PlanDraft["state"],
  { label: string; tone: StatusTone; icon: IconName }
> = {
  DRAFT: { label: "Bản nháp", tone: "neutral", icon: "edit" },
  APPROVED: { label: "Đã duyệt", tone: "success", icon: "check_circle" },
};

export const PUBLISHED_STATE_LABEL: { label: string; tone: StatusTone; icon: IconName } = {
  label: "Đã công bố",
  tone: "success",
  icon: "check_circle",
};

export const PUBLICATION_ORIGIN_LABELS: Record<Publication["origin"], string> = {
  MANUAL: "Gia sư tự biên soạn",
  AI: "Có hỗ trợ AI",
  MIXED: "AI · Gia sư đã chỉnh",
};

export const AI_JOB_STATE_LABELS: Record<
  AiJob["state"],
  { label: string; tone: StatusTone; icon: IconName }
> = {
  QUEUED: { label: "Đang chờ AI", tone: "info", icon: "progress_activity" },
  RUNNING: { label: "AI đang soạn", tone: "info", icon: "progress_activity" },
  COMPLETED: { label: "Đã có bản AI", tone: "success", icon: "check_circle" },
  FAILED: { label: "AI không tạo được", tone: "danger", icon: "error" },
  CANCELLED: { label: "Đã hủy AI", tone: "neutral", icon: "close" },
  TIMED_OUT: { label: "AI quá thời gian", tone: "warning", icon: "warning" },
};

export function isAiJobPending(state: AiJob["state"]): boolean {
  return state === "QUEUED" || state === "RUNNING";
}

const AI_DISABLED_REASONS: Record<string, string> = {
  FEATURE_DISABLED: "Tính năng AI chưa bật ở giai đoạn này. Bạn vẫn soạn bài thủ công bình thường.",
  AI_DISABLED: "Tính năng AI đang tắt. Bạn vẫn soạn bài thủ công bình thường.",
  AI_NOT_CONFIGURED: "Chưa cấu hình trợ lý AI. Bạn có thể soạn bài thủ công ngay.",
  CLASS_QUOTA_EXCEEDED: "Lớp đã hết lượt tạo AI trong ngày hôm nay.",
  TUTOR_QUOTA_EXCEEDED: "Bạn đã dùng hết lượt tạo AI trong ngày hôm nay.",
  NO_AI_CAPABLE_SOURCE: "Nguồn đã chọn chưa có quyền dùng cho AI.",
};

export function aiDisabledMessage(reasonCode: string | null): string {
  if (!reasonCode) {
    return "Trợ lý AI hiện tạm tắt. Bạn vẫn có thể tự soạn thủ công với đầy đủ mục.";
  }
  return AI_DISABLED_REASONS[reasonCode] ?? "Trợ lý AI tạm thời không dùng được. Bạn vẫn có thể tự soạn thủ công.";
}

const AI_FAILURE_MESSAGES: Record<string, string> = {
  PROVIDER_ERROR: "AI tạm không dùng được. Bạn có thể thử lại hoặc chuyển sang tự soạn thủ công.",
  PROVIDER_TIMEOUT: "AI xử lý quá thời gian. Bạn có thể thử lại hoặc chuyển sang tự soạn thủ công.",
  INVALID_OUTPUT: "Kết quả từ AI chưa hợp lệ. Bạn có thể thử lại hoặc chuyển sang tự soạn thủ công.",
  AI_TIMEOUT: "Hệ thống AI xử lý quá thời gian cho phép. Thử lại hoặc tự soạn thủ công.",
  SOURCE_REVOKED: "Một học liệu trong ngữ cảnh vừa bị thu hồi. Cập nhật lại nguồn rồi thử lại.",
  CLASS_ENDED: "Lớp học đã kết thúc nên không tạo thêm nháp mới được.",
  SESSION_CANCELLED: "Buổi học này đã hủy.",
  QUOTA_EXCEEDED: "Đã hết lượt sử dụng AI trong ngày.",
  MODEL_UNAVAILABLE: "Dịch vụ AI tạm gián đoạn. Bạn có thể thử lại hoặc soạn thủ công.",
};

export function aiJobFailureMessage(failureCode: string | null): string {
  if (!failureCode) {
    return "Không tạo được bản nháp bằng AI. Bạn có thể thử lại hoặc chuyển sang tự soạn thủ công.";
  }
  return AI_FAILURE_MESSAGES[failureCode] ?? "Không tạo được bản nháp bằng AI. Thử lại hoặc tự soạn thủ công.";
}

export function sumActivityMinutes(activities: readonly Pick<Activity, "minutes">[]): number {
  return activities.reduce((total, item) => total + item.minutes, 0);
}
