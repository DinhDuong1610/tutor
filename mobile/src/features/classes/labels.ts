import type { components } from "@tutorbridge/api-client";
import type { IconName } from "@/shared/ui/Icon";
import type { StatusTone } from "@/shared/ui/StatusLabel";

export type Class = components["schemas"]["Class"];
export type ChangeRequest = components["schemas"]["ChangeRequest"];
export type ClassGoalVersion = components["schemas"]["ClassGoalVersion"];
export type EndResult = components["schemas"]["EndResult"];
export type SessionResult = components["schemas"]["SessionResult"];

/** `03` "Nhãn trạng thái theo hợp đồng", on CL01, CL03 and the class list. */
export const CLASS_LABELS: Record<Class["state"], { label: string; tone: StatusTone; icon: IconName }> = {
  WAITING: { label: "Chưa bắt đầu", tone: "info", icon: "schedule" },
  ACTIVE: { label: "Đang học", tone: "success", icon: "check_circle" },
  ENDED: { label: "Đã kết thúc", tone: "neutral", icon: "event" },
};

/** `CL03.md` "Nhãn ChangeRequest.state". */
export const CHANGE_REQUEST_STATE_LABELS: Record<
  ChangeRequest["state"],
  { label: string; tone: StatusTone; icon: IconName }
> = {
  PENDING: { label: "Đang chờ phản hồi", tone: "info", icon: "schedule" },
  APPLIED: { label: "Đã áp dụng", tone: "success", icon: "check_circle" },
  REJECTED: { label: "Đã từ chối", tone: "neutral", icon: "edit" },
  CANCELLED: { label: "Đã rút", tone: "neutral", icon: "close" },
  EXPIRED: { label: "Đã hết hạn", tone: "warning", icon: "warning" },
  NOT_APPLICABLE: { label: "Không còn hiệu lực", tone: "warning", icon: "warning" },
};

export const CHANGE_KIND_LABELS: Record<ChangeRequest["kind"], string> = {
  RESCHEDULE: "Đổi lịch",
  MAKEUP: "Học bù",
};

/** Status labels for `ClassGoalVersion.status` (`UC04`, `CL01`). */
export const GOAL_STATUS_LABELS: Record<
  ClassGoalVersion["status"],
  { label: string; tone: StatusTone; icon: IconName }
> = {
  PROPOSED: { label: "Đang chờ đồng ý", tone: "info", icon: "schedule" },
  EFFECTIVE: { label: "Đang hiệu lực", tone: "success", icon: "check_circle" },
  SUPERSEDED: { label: "Bản trước đây", tone: "neutral", icon: "edit" },
  REJECTED: { label: "Đã từ chối", tone: "neutral", icon: "close" },
};

const CHANGE_FAILURE_REASONS: Record<string, string> = {
  REQUEST_EXPIRED: "Đề nghị đã hết hạn trả lời.",
  SESSION_CHANGED: "Buổi gốc đã thay đổi hoặc bị hủy trước khi áp dụng.",
  CLASS_ENDED: "Lớp học đã kết thúc.",
  SCHEDULE_CONFLICT: "Khung giờ đề xuất trùng lịch học sinh hoặc gia sư.",
};

export function changeFailureReason(code: string | null): string | null {
  if (!code) return null;
  return CHANGE_FAILURE_REASONS[code] ?? null;
}

/** Strong ETag for `Session.revision` when `listSessions` does not emit per-item ETag headers (`CL03.md`). */
export function sessionRevisionEtag(revision: number): string {
  return `"${revision}"`;
}
