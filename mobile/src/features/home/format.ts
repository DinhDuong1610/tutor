import { formatDate, formatTime } from "@tutorbridge/shared";

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;

const WEEKDAYS_FULL = [
  "Chủ nhật",
  "Thứ 2",
  "Thứ 3",
  "Thứ 4",
  "Thứ 5",
  "Thứ 6",
  "Thứ 7",
] as const;

const WEEKDAYS_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"] as const;

export function vietnamDayIndex(instant: string | Date): number {
  const ms = typeof instant === "string" ? Date.parse(instant) : instant.getTime();
  return Math.floor((ms + VIETNAM_OFFSET_MS) / DAY_MS);
}

function vietnamParts(instant: string | Date) {
  const dayIndex = vietnamDayIndex(instant);
  const d = new Date(dayIndex * DAY_MS);
  return {
    dayIndex,
    day: d.getUTCDate(),
    month: d.getUTCMonth() + 1,
    year: d.getUTCFullYear(),
    weekday: d.getUTCDay(),
  };
}

/** "Thứ 5, 19 Tháng 11" in Vietnam calendar for BrandHeader greeting eyebrow (PH01). */
export function formatEditorialDate(date: Date): string {
  const p = vietnamParts(date);
  return `${WEEKDAYS_FULL[p.weekday]}, ${p.day} Tháng ${p.month}`;
}

/** Uppercase weekday badge ("THỨ 5", "CHỦ NHẬT") and day number ("19") for MiniPaperCal. */
export function miniCalParts(instantIso: string): { weekday: string; day: string; shortWeekday: string; dayMonth: string } {
  const p = vietnamParts(instantIso);
  const two = (n: number) => String(n).padStart(2, "0");
  return {
    weekday: WEEKDAYS_FULL[p.weekday].toUpperCase(),
    day: String(p.day),
    shortWeekday: WEEKDAYS_SHORT[p.weekday],
    dayMonth: `${two(p.day)}/${two(p.month)}`,
  };
}

/** Header summary pill for the nearest session: "Hôm nay 18:00" or "T5 19/11 · 18:00". */
export function formatUpcomingTag(startIso: string, now: Date): string {
  const startDay = vietnamDayIndex(startIso);
  const todayDay = vietnamDayIndex(now);
  const time = formatTime(startIso);
  if (startDay === todayDay) return `Hôm nay ${time}`;
  const { shortWeekday, dayMonth } = miniCalParts(startIso);
  return `${shortWeekday} ${dayMonth} · ${time}`;
}

/** Compact clock/date meta on the right of InboxRow ("09:15", "Hôm qua", or "15/11"). */
export function formatInboxMeta(createdAtIso: string, now: Date): string {
  const createdDay = vietnamDayIndex(createdAtIso);
  const todayDay = vietnamDayIndex(now);
  if (createdDay === todayDay) return formatTime(createdAtIso);
  if (createdDay === todayDay - 1) return "Hôm qua";
  const two = (n: number) => String(n).padStart(2, "0");
  const p = vietnamParts(createdAtIso);
  return `${two(p.day)}/${two(p.month)}`;
}

/** Capitalized remaining label for BentoStat / OfferTicket ("Còn 2 ngày", "Còn 42 giờ", "Đã quá hạn"). */
export function formatRemainingTitle(expiresAtIso: string, now: Date): string {
  const left = Date.parse(expiresAtIso) - now.getTime();
  if (left <= 0) return "Đã quá hạn";
  if (left >= 2 * DAY_MS) return `Còn ${Math.floor(left / DAY_MS)} ngày`;
  if (left >= HOUR_MS) return `Còn ${Math.floor(left / HOUR_MS)} giờ`;
  return "Còn dưới 1 giờ";
}

/** Ring label inside ProgressRing 40/42 for an offer countdown ("42h", "2ng", "<1h", "0h"). */
export function formatRemainingRing(expiresAtIso: string, now: Date): string {
  const left = Date.parse(expiresAtIso) - now.getTime();
  if (left <= 0) return "0h";
  const hours = Math.floor(left / HOUR_MS);
  if (hours >= 48) return `${Math.floor(hours / 24)}ng`;
  if (hours >= 1) return `${hours}h`;
  return "<1h";
}

/** Short date range "dd/mm – dd/mm" from ISO date strings or Date numbers. */
export function formatShortCycleRange(cycleStartDate: string, days = 27): string {
  const startMs = Date.parse(`${cycleStartDate}T00:00:00Z`);
  if (Number.isNaN(startMs)) return cycleStartDate;
  const endMs = startMs + days * DAY_MS;
  const fmt = (ms: number) => {
    const d = new Date(ms);
    return `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  return `${fmt(startMs)} – ${fmt(endMs)}`;
}

/** Formats "18/11/2026" from "YYYY-MM-DD". */
export function formatIsoDateVn(dateIso: string): string {
  const parts = dateIso.split("-");
  if (parts.length !== 3) return dateIso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export { formatDate, formatTime };
