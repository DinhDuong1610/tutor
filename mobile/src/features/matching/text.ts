import { formatDate, formatTime } from "@tutorbridge/shared";

/** A session the run proposes, as `Window` of the contract: start and end instants. */
export type Window = { start: string; end: string };

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
/** Monday first, as the approved frames list days. */
const DAY_NAMES = ["Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7", "Chủ nhật"] as const;

/** 0 for Monday .. 6 for Sunday, in Vietnam time. */
function vietnamWeekday(instant: string): number {
  const day = new Date(new Date(instant).getTime() + VIETNAM_OFFSET_MS).getUTCDay();
  return (day + 6) % 7;
}

/** "Thứ 2", "Thứ 2 và Thứ 4", "Thứ 2, Thứ 4 và Thứ 6". */
function joinDays(days: readonly number[]): string {
  const names = days.map((day) => DAY_NAMES[day]);
  return names.length <= 1 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} và ${names[names.length - 1]}`;
}

/**
 * The card's common time, as the approved frame writes it: "Giờ chung: đủ 8 buổi, Thứ 2 và Thứ 4,
 * 18:00–19:30". Sessions that share a time are grouped by weekday; groups of different times are joined
 * by "; ", earliest weekday first.
 */
export function commonScheduleText(windows: readonly Window[]): string {
  return `Giờ chung: đủ ${windows.length} buổi, ${scheduleGroups(windows)}`;
}

/**
 * PH07 "Giờ chung trong chu kỳ": "Đủ 8 buổi: Thứ 2 và Thứ 4, 18:00–19:30, từ 18/11 đến 14/12/2026. Giờ này
 * chưa giữ chỗ." The first day drops its year when the last one is in the same year.
 */
export function detailScheduleText(windows: readonly Window[]): string {
  return `Đủ ${windows.length} buổi: ${scheduleGroups(windows)}, ${dayRange(windows)}. Giờ này chưa giữ chỗ.`;
}

/** PH09 CycleStrip heading of an offer: "8 buổi, Thứ 2 và Thứ 4, 18:00–19:30, từ 18/11 đến 14/12/2026". */
export function cycleScheduleText(windows: readonly Window[]): string {
  return `${windows.length} buổi, ${scheduleGroups(windows)}, ${dayRange(windows)}`;
}

/** "từ 18/11 đến 14/12/2026": the first day drops its year when the last one is in the same year. */
function dayRange(windows: readonly Window[]): string {
  const starts = windows.map((w) => w.start).sort((a, b) => new Date(a).getTime() - new Date(b).getTime());
  const first = formatDate(starts[0]);
  const last = formatDate(starts[starts.length - 1]);
  return `từ ${first.slice(6) === last.slice(6) ? first.slice(0, 5) : first} đến ${last}`;
}

/**
 * "Thứ 4 và Thứ 2, 18:00–19:30; Thứ 6, 19:30–21:00": days grouped by time, in the order of their first
 * session, as the approved frames name them (Đính, 29/11/2026: a cycle starting on Thứ 4 reads "Thứ 4 và Thứ 2").
 */
function scheduleGroups(windows: readonly Window[]): string {
  const days = new Map<string, Set<number>>();
  // Chronological, so the Map and each Set keep the order of first appearance.
  const sorted = [...windows].sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime());
  for (const w of sorted) {
    const time = `${formatTime(w.start)}–${formatTime(w.end)}`;
    const set = days.get(time) ?? new Set<number>();
    set.add(vietnamWeekday(w.start));
    days.set(time, set);
  }
  return [...days.entries()].map(([time, set]) => `${joinDays([...set])}, ${time}`).join("; ");
}

const SHORT_DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

/** The date block of a session card, Vietnam time: { weekday: "T4", day: "18" }. */
export function sessionDate(instant: string): { weekday: string; day: string } {
  const local = new Date(new Date(instant).getTime() + VIETNAM_OFFSET_MS);
  return { weekday: SHORT_DAYS[(local.getUTCDay() + 6) % 7], day: String(local.getUTCDate()) };
}

/** "18:00–19:30", Vietnam time. */
export function sessionTime(window: Window): string {
  return `${formatTime(window.start)}–${formatTime(window.end)}`;
}

/** Scope codes the server sends in `verificationScopes`, by the name the approved frame shows. */
const SCOPE_NAMES: Record<string, string> = { MATH8_ALGEBRA: "Toán 8, đại số" };

/** "Đã xác minh: Toán 8, đại số" for the scopes the app knows; a scope it does not know shows nothing. */
export function verifiedText(scopes: readonly string[]): string | null {
  const names = scopes.map((scope) => SCOPE_NAMES[scope]).filter((name): name is string => name !== undefined);
  return names.length === 0 ? null : `Đã xác minh: ${names.join("; ")}`;
}

/** PH07 lists each verified scope on its own line: the first two, then "và n phạm vi khác" (worst-case frame). */
export function verifiedLabels(scopes: readonly string[]): { labels: string[]; more: string | null } {
  const names = scopes.map((scope) => SCOPE_NAMES[scope]).filter((name): name is string => name !== undefined);
  const labels = names.slice(0, 2).map((name) => `Đã xác minh: ${name}`);
  const rest = names.length - labels.length;
  return { labels, more: rest > 0 ? `và ${rest} phạm vi khác` : null };
}

export const MAX_REASONS = 3;

export type ReasonSourceTag = "verified" | "self" | null;
export type ReasonItemView = { text: string; sourceTag: ReasonSourceTag };

const REASON_SOURCE_TAG: Record<"VERIFIED" | "SELF_DECLARED" | "SYSTEM", ReasonSourceTag> = {
  VERIFIED: "verified",
  SELF_DECLARED: "self",
  SYSTEM: null,
};

/** The reasons the card lists: the first three, then "và n lý do khác" (PH06.md, Hành vi). */
export function shownReasons<T>(reasons: readonly T[]): { lines: T[]; more: string | null } {
  const lines = reasons.slice(0, MAX_REASONS);
  const rest = reasons.length - lines.length;
  return { lines, more: rest > 0 ? `và ${rest} lý do khác` : null };
}

/**
 * Resolves candidate reasons with their source tag, using structured `reasonItems` when the server
 * provides them and falling back to `reasons` + `reasonSourceTag` for older payloads.
 */
export function candidateReasons(candidate: {
  reasons: readonly string[];
  reasonItems?: readonly { text: string; source: "VERIFIED" | "SELF_DECLARED" | "SYSTEM" }[];
  tutor: { verifiedKinds?: readonly ("DEGREE" | "EXPERIENCE" | "CRIMINAL_RECORD")[] };
}): ReasonItemView[] {
  if (candidate.reasonItems && candidate.reasonItems.length > 0) {
    return candidate.reasonItems.map((item) => ({
      text: item.text,
      sourceTag: REASON_SOURCE_TAG[item.source] ?? null,
    }));
  }
  return candidate.reasons.map((text) => ({
    text,
    sourceTag: reasonSourceTag(text, candidate.tutor.verifiedKinds),
  }));
}

/** Formats ward-centroid distance in km with one Vietnamese decimal (`2,4`). */
export function formatDistanceKm(distanceKm: number): string {
  return (Math.round(distanceKm * 10) / 10).toFixed(1).replace(".", ",");
}

/** User-facing distance shared by PH06, PH07 and PH08. */
export function distanceText(distanceKm: number): string {
  return distanceKm < 1 ? "dưới 1 km (ước lượng)" : `khoảng ${formatDistanceKm(distanceKm)} km (ước lượng)`;
}

/**
 * Classifies a candidate matching reason as verified vs self-declared (INV-37, PH06.md).
 * Explicit "tự khai" always wins over verified keywords so self-declared experience is never
 * mislabeled as verified.
 */
export function reasonSourceTag(
  reason: string,
  verifiedKinds?: readonly ("DEGREE" | "EXPERIENCE" | "CRIMINAL_RECORD")[],
): "verified" | "self" | null {
  if (/tự khai/i.test(reason)) return "self";
  if (/đã xác minh|đã kiểm/i.test(reason)) return "verified";
  if (verifiedKinds?.includes("DEGREE") && /\bbằng\b/i.test(reason)) return "verified";
  if (verifiedKinds?.includes("EXPERIENCE") && /kinh nghiệm/i.test(reason)) return "verified";
  if (/mục tiêu|bộ sách|cách dạy|phong cách|phương pháp|công cụ|nghề nghiệp|\bdạy bộ\b/i.test(reason)) {
    return "self";
  }
  return null;
}
