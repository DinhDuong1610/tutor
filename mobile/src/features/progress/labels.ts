import type { components } from "@tutorbridge/api-client";
import type { Session } from "@/features/classes/weeks";
import type { IconName } from "@/shared/ui/Icon";
import type { SegmentTab } from "@/shared/ui/SegmentTabs";
import type { StatusTone } from "@/shared/ui/StatusLabel";

export type Progress = components["schemas"]["Progress"];
export type Ratio = components["schemas"]["Ratio"];
export type ArrivedSessionCounts = Progress["arrivedSessionCounts"];
export type ArrivedCountKey = keyof ArrivedSessionCounts;

export const SESSION_RESULT_LABELS: Record<Session["resultState"], string> = {
  UPCOMING: "Chưa đến hạn",
  AWAITING_TUTOR: "Chờ gia sư ghi nhật ký",
  AWAITING_PARENT: "Chờ phụ huynh xác nhận",
  DISPUTED: "Đang có khác biệt",
  COMPLETED: "Đã hoàn thành",
  ABSENT: "Vắng (đã xác nhận)",
  CANCELLED: "Đã hủy",
};

export type ProgressPeriod = "7d" | "28d" | "all";

export const PROGRESS_PERIOD_TABS: readonly SegmentTab<ProgressPeriod>[] = [
  { key: "7d", label: "7 ngày qua" },
  { key: "28d", label: "28 ngày qua" },
  { key: "all", label: "Toàn lớp" },
];

export const ARRIVED_COUNT_ROWS: readonly {
  key: ArrivedCountKey;
  label: string;
  badge: string;
  tone: StatusTone;
  icon: IconName;
}[] = [
  {
    key: "completed",
    label: "Đã hoàn thành (đủ 2 bên xác nhận)",
    badge: "Hoàn thành",
    tone: "success",
    icon: "check_circle",
  },
  {
    key: "absent",
    label: "Vắng (đã xác nhận)",
    badge: "Vắng",
    tone: "neutral",
    icon: "event",
  },
  {
    key: "cancelled",
    label: "Đã hủy",
    badge: "Đã hủy",
    tone: "neutral",
    icon: "close",
  },
  {
    key: "awaitingTutor",
    label: "Chờ gia sư ghi nhật ký",
    badge: "Chờ nhật ký",
    tone: "info",
    icon: "edit",
  },
  {
    key: "awaitingParent",
    label: "Chờ phụ huynh xác nhận",
    badge: "Chờ xác nhận",
    tone: "warning",
    icon: "schedule",
  },
  {
    key: "disputed",
    label: "Đang có khác biệt",
    badge: "Khác biệt",
    tone: "danger",
    icon: "warning",
  },
];

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

function toUtcIso(ms: number): string {
  return new Date(ms).toISOString().replace(".000Z", "Z");
}

/**
 * Computes `[from, to)` on Asia/Ho_Chi_Minh calendar boundaries and `asOf` for `getClassProgress` (TX29).
 */
export function computeProgressRange(
  period: ProgressPeriod,
  sessions: readonly { during: { start: string; end: string } }[],
  now: Date,
): { from: string; to: string; asOf: string } {
  const nowMs = now.getTime();
  const todayIndex = Math.floor((nowMs + VIETNAM_OFFSET_MS) / DAY_MS);
  const todayStartMs = todayIndex * DAY_MS - VIETNAM_OFFSET_MS;
  const tomorrowStartMs = todayStartMs + DAY_MS;
  const asOf = toUtcIso(nowMs);

  if (period === "7d") {
    return {
      from: toUtcIso(todayStartMs - 6 * DAY_MS),
      to: toUtcIso(tomorrowStartMs),
      asOf,
    };
  }
  if (period === "28d") {
    return {
      from: toUtcIso(todayStartMs - 27 * DAY_MS),
      to: toUtcIso(tomorrowStartMs),
      asOf,
    };
  }
  if (sessions.length === 0) {
    return {
      from: toUtcIso(todayStartMs - 27 * DAY_MS),
      to: toUtcIso(tomorrowStartMs),
      asOf,
    };
  }
  const starts = sessions.map((s) => Date.parse(s.during.start)).filter((n) => !Number.isNaN(n));
  const ends = sessions.map((s) => Date.parse(s.during.end)).filter((n) => !Number.isNaN(n));
  const minStart = starts.length > 0 ? Math.min(...starts, todayStartMs) : todayStartMs;
  const maxEnd = ends.length > 0 ? Math.max(...ends, tomorrowStartMs) : tomorrowStartMs;
  return {
    from: toUtcIso(minStart),
    to: toUtcIso(maxEnd + 1000),
    asOf,
  };
}

/** INV-70: Formats confirmation ratio; never renders 0% when denominator is 0 / NOT_APPLICABLE. */
export function formatUpdateRatio(ratio: Ratio): { headline: string; detail: string } {
  if (ratio.status === "NOT_APPLICABLE" || ratio.denominator === 0 || ratio.value === null) {
    return {
      headline: "Không áp dụng",
      detail: "0 buổi đã đến hạn",
    };
  }
  return {
    headline: `${Math.round(ratio.value * 100)}%`,
    detail: `${ratio.numerator}/${ratio.denominator} buổi đã đến hạn`,
  };
}
