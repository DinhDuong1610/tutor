import type { components } from "@tutorbridge/api-client";
import type { ChoiceOption } from "@/shared/ui/ChoiceGroup";
import type { IconName } from "@/shared/ui/Icon";
import type { StatusTone } from "@/shared/ui/StatusLabel";

export type LogVersion = components["schemas"]["LogVersion"];
export type LogInput = components["schemas"]["LogInput"];
export type AttendanceDecision = components["schemas"]["AttendanceDecision"];
export type AttendanceInput = components["schemas"]["AttendanceInput"];

export const LOG_STATUS_LABELS: Record<
  LogVersion["status"],
  { label: string; tone: StatusTone; icon: IconName }
> = {
  DRAFT: { label: "Bản nháp", tone: "neutral", icon: "edit" },
  PUBLISHED: { label: "Đã công bố", tone: "success", icon: "check_circle" },
};

export const ATTENDANCE_STATE_LABELS: Record<
  LogVersion["attendanceState"],
  { label: string; tone: StatusTone; icon: IconName }
> = {
  NOT_REQUESTED: { label: "Chưa yêu cầu xác nhận", tone: "neutral", icon: "schedule" },
  PENDING: { label: "Chờ phụ huynh xác nhận", tone: "info", icon: "schedule" },
  AGREED: { label: "Phụ huynh đã xác nhận", tone: "success", icon: "check_circle" },
  DISPUTED: { label: "Phụ huynh báo khác biệt", tone: "warning", icon: "warning" },
};

export const DECISION_LABELS: Record<AttendanceDecision["decision"], string> = {
  AGREE: "Phụ huynh đã xác nhận tham gia",
  DISPUTE: "Phụ huynh báo khác biệt",
};

export const REPORTED_ATTENDANCE_OPTIONS: readonly ChoiceOption[] = [
  { value: "PRESENT", label: "Có mặt" },
  { value: "ABSENT", label: "Vắng" },
];
