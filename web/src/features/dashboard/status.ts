import type { components } from "@tutorbridge/api-client";
import { toVietnamDatetimeLocal, vietnamDatetimeLocalToIso } from "@/shared/lib/admin";
import type { StatusTone } from "@/shared/ui/status-label";

export type AggregateMetrics = components["schemas"]["AggregateMetrics"];
export type EvaluationRatio = components["schemas"]["Ratio"];
export type EvaluationMetric = AggregateMetrics["metric"];
export type EvaluationFunnelMode = AggregateMetrics["funnelMode"];
export type EvaluationCompleteness = AggregateMetrics["dataCompleteness"];

export const EVALUATION_METRICS = [
  { value: "MATCH_FUNNEL", label: "Phễu ghép lớp" },
  { value: "SESSION_CONFIRMATION", label: "Xác nhận buổi học" },
  { value: "PLAN_APPROVAL", label: "Duyệt bài soạn" },
] as const;

export const EVALUATION_FUNNEL_MODES = [
  { value: "ALL", label: "Tất cả (S và B)" },
  { value: "S", label: "Xếp hạng S" },
  { value: "B", label: "Đối chứng B" },
] as const;

export type EvaluationFilterQuery = {
  metric?: EvaluationMetric;
  funnelMode?: EvaluationFunnelMode;
  from?: string;
  to?: string;
};

export type EvaluationSearchInput = Partial<Record<keyof EvaluationFilterQuery, string | string[] | undefined>>;

const DEFINITION_LABELS: Record<string, string> = {
  "matching-seven-day-retention-v2": "Ghép lớp trong 7 ngày và duy trì lớp – phiên bản 2",
  "session-confirmation-v1": "Xác nhận buổi học – phiên bản 1",
  "planning-return-fourteen-day-v1": "Quay lại soạn bài trong 14 ngày – phiên bản 1",
  "unavailable-s-v1": "Chưa áp dụng đánh giá xếp hạng S – phiên bản 1",
};

export function definitionVersionLabel(version: string): string {
  return DEFINITION_LABELS[version] ?? "Định nghĩa đánh giá khác";
}

export function metricLabelOf(metric: EvaluationMetric): string {
  switch (metric) {
    case "MATCH_FUNNEL":
      return "Phễu ghép lớp";
    case "SESSION_CONFIRMATION":
      return "Xác nhận buổi học";
    case "PLAN_APPROVAL":
      return "Duyệt bài soạn";
  }
}

export function funnelModeLabelOf(mode: EvaluationFunnelMode): string {
  switch (mode) {
    case "ALL":
      return "Tất cả (S và B)";
    case "S":
      return "Xếp hạng S";
    case "B":
      return "Đối chứng B";
  }
}

export function completenessStatusOf(completeness: EvaluationCompleteness): { label: string; tone: StatusTone } {
  switch (completeness) {
    case "COMPLETE":
      return { label: "Dữ liệu đầy đủ", tone: "success" };
    case "PARTIAL":
      return { label: "Thiếu một phần dữ liệu", tone: "warning" };
    case "NO_DATA":
      return { label: "Chưa có dữ liệu", tone: "neutral" };
  }
}

const EVALUATION_STEP_LABELS: Record<string, string> = {
  NEED_CONFIRMED: "Nhu cầu đã xác nhận",
  B_RUN_COMPLETED: "Đã chạy đối sánh",
  OFFER_SENT: "Đã gửi đề nghị học thử",
  CLASS_CREATED_WITHIN_7_DAYS: "Tạo lớp trong 7 ngày",
  CLASS_STARTED_ELIGIBLE_28_DAYS: "Lớp đủ hạn theo dõi 28 ngày",
  CLASS_STARTED_NOT_YET_28_DAYS: "Lớp chưa đủ hạn 28 ngày",
  CLASS_COMPLETED_DAYS_22_TO_28: "Lớp hoàn tất từ ngày 22 đến 28",
  CLASS_ENDED_BEFORE_28_DAYS: "Lớp kết thúc trước 28 ngày",
  DUE: "Buổi học đến hạn xác nhận",
  COMPLETED: "Buổi học đã hoàn tất",
  ABSENT: "Buổi học vắng mặt",
  CANCELLED: "Buổi học đã hủy",
  AWAITING_PARENT: "Đang chờ phụ huynh xác nhận",
  DISPUTED: "Buổi học đang tranh chấp",
  AWAITING_TUTOR: "Đang chờ gia sư xác nhận",
  FIRST_APPROVAL_ELIGIBLE_14_DAYS: "Bài soạn duyệt lần đầu đủ hạn 14 ngày",
  APPROVED_AGAIN_DAYS_2_TO_14: "Bài soạn được duyệt lại trong 2 đến 14 ngày",
};

export function stepLabelOf(name: string): string {
  return EVALUATION_STEP_LABELS[name] ?? name;
}

/**
 * Formats Ratio per INV-70: N = 0 or NOT_APPLICABLE is always shown as "Không áp dụng (N = 0)",
 * never 0%.
 */
export function formatRatioDisplay(ratio: EvaluationRatio): {
  applicable: boolean;
  valueText: string;
  fractionText: string;
} {
  const fractionText = `${ratio.numerator.toLocaleString("vi-VN")} / ${ratio.denominator.toLocaleString("vi-VN")}`;
  if (ratio.status === "NOT_APPLICABLE" || ratio.denominator === 0 || ratio.value === null) {
    return {
      applicable: false,
      valueText: "Không áp dụng (N = 0)",
      fractionText,
    };
  }
  const percent = (ratio.value * 100).toLocaleString("vi-VN", { maximumFractionDigits: 1 });
  return {
    applicable: true,
    valueText: `${percent}%`,
    fractionText,
  };
}

function singleParam(raw: string | string[] | undefined): string {
  return typeof raw === "string" ? raw.trim() : "";
}

export function parseEvaluationInstant(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(trimmed)) {
    return vietnamDatetimeLocalToIso(trimmed);
  }
  const ms = Date.parse(trimmed);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toISOString();
}

export function evaluationLocalFromInstant(instant?: string): string {
  if (!instant) return "";
  try {
    return toVietnamDatetimeLocal(instant);
  } catch {
    return "";
  }
}

function parseMetric(raw: string): EvaluationMetric | null {
  switch (raw) {
    case "MATCH_FUNNEL":
    case "SESSION_CONFIRMATION":
    case "PLAN_APPROVAL":
      return raw;
    default:
      return null;
  }
}

function parseFunnelMode(raw: string): EvaluationFunnelMode | null {
  switch (raw) {
    case "S":
    case "B":
    case "ALL":
      return raw;
    default:
      return null;
  }
}

export function parseEvaluationSearchParams(
  input: EvaluationSearchInput,
): { ok: true; filters: EvaluationFilterQuery } | { ok: false; message: string; filters: EvaluationFilterQuery } {
  const metricRaw = singleParam(input.metric);
  const funnelRaw = singleParam(input.funnelMode);
  const fromRaw = singleParam(input.from);
  const toRaw = singleParam(input.to);

  const partial: EvaluationFilterQuery = {};

  if (metricRaw) {
    const metric = parseMetric(metricRaw);
    if (!metric) {
      return { ok: false, message: "Chỉ số đánh giá trên đường dẫn chưa hợp lệ.", filters: partial };
    }
    partial.metric = metric;
  }

  if (funnelRaw) {
    const funnelMode = parseFunnelMode(funnelRaw);
    if (!funnelMode) {
      return { ok: false, message: "Chế độ phễu trên đường dẫn chưa hợp lệ.", filters: partial };
    }
    partial.funnelMode = funnelMode;
  }

  let fromIso: string | undefined;
  if (fromRaw) {
    const parsed = parseEvaluationInstant(fromRaw);
    if (!parsed) {
      return { ok: false, message: "Thời điểm bắt đầu chưa đúng định dạng.", filters: partial };
    }
    fromIso = parsed;
    partial.from = parsed;
  }

  let toIso: string | undefined;
  if (toRaw) {
    const parsed = parseEvaluationInstant(toRaw);
    if (!parsed) {
      return { ok: false, message: "Thời điểm kết thúc chưa đúng định dạng.", filters: partial };
    }
    toIso = parsed;
    partial.to = parsed;
  }

  if (fromIso && toIso && Date.parse(fromIso) > Date.parse(toIso)) {
    return { ok: false, message: "Thời điểm bắt đầu không được sau thời điểm kết thúc.", filters: partial };
  }

  return { ok: true, filters: partial };
}

export function hasActiveEvaluationFilters(filters: EvaluationFilterQuery): boolean {
  return Boolean(filters.metric || filters.funnelMode || filters.from || filters.to);
}

export function evaluationHref(filters: EvaluationFilterQuery): string {
  const query = new URLSearchParams();
  if (filters.metric) query.set("metric", filters.metric);
  if (filters.funnelMode) query.set("funnelMode", filters.funnelMode);
  if (filters.from) query.set("from", filters.from);
  if (filters.to) query.set("to", filters.to);
  const qs = query.toString();
  return qs ? `/admin/overview?${qs}` : "/admin/overview";
}
