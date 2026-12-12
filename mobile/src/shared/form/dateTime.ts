import { formatDate, formatTime } from "@tutorbridge/shared";

// Asia/Ho_Chi_Minh is UTC+7 all year without daylight saving.
const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;
const TIME_PATTERN = /^([01]?\d|2[0-3]):([0-5]\d)$/;

const WEEKDAYS = ["Chủ nhật", "Thứ 2", "Thứ 3", "Thứ 4", "Thứ 5", "Thứ 6", "Thứ 7"] as const;
const HOUR_MS = 60 * 60 * 1000;
const FULL_DAY_MS = 24 * HOUR_MS;

/**
 * Parses `dd/mm/yyyy` (Vietnam calendar) to `"YYYY-MM-DD"`, or `null` if invalid (including Feb 30, etc.).
 */
export function parseVietnamDate(value: string): string | null {
  const match = DATE_PATTERN.exec(value.trim());
  if (!match) return null;
  const [, d, m, y] = match;
  const iso = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
  const parsed = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().startsWith(iso) ? iso : null;
}

/**
 * Parses 24-hour `"HH:mm"` (or `"H:mm"`) into minutes after midnight (`0..1439`), or `null` when invalid.
 */
export function parseVietnamTime(value: string): number | null {
  const match = TIME_PATTERN.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Converts a Vietnam date (`YYYY-MM-DD`) and minutes after midnight into an ISO-8601 UTC instant string.
 */
export function vietnamMinutesToIso(dateIso: string, minutes: number): string {
  const utcMs = Date.parse(`${dateIso}T00:00:00Z`) - VIETNAM_OFFSET_MS + minutes * 60 * 1000;
  return new Date(utcMs).toISOString().replace(".000Z", "Z");
}

/** Adds `durationMinutes` to an ISO-8601 instant and returns an ISO-8601 UTC string. */
export function addMinutesIso(startIso: string, durationMinutes: number): string {
  const utcMs = Date.parse(startIso) + durationMinutes * 60 * 1000;
  return new Date(utcMs).toISOString().replace(".000Z", "Z");
}

/** Splits an ISO instant into `{ date: "dd/mm/yyyy", time: "HH:mm" }` in Vietnam time. */
export function splitVietnamDateTime(instantIso: string): { date: string; time: string } {
  return { date: formatDate(instantIso), time: formatTime(instantIso) };
}

/** Day index in Vietnam time (`floor((ms + 7h) / 1d)`). */
function vietnamDayIndex(instantIso: string): number {
  return Math.floor((Date.parse(instantIso) + VIETNAM_OFFSET_MS) / DAY_MS);
}

/** Weekday name in Vietnam time (`Thứ 2`..`Chủ nhật`). */
function vietnamWeekday(instantIso: string): string {
  const day = vietnamDayIndex(instantIso);
  const utcDay = new Date(day * DAY_MS).getUTCDay();
  return WEEKDAYS[utcDay];
}

/**
 * Formats a window `[start, end)` in Vietnam 24-hour time. When `end` crosses midnight into another
 * Vietnam day, both dates are shown (`"Thứ 4, 25/11/2026, 22:30 – 00:30 26/11/2026"`).
 */
export function formatWindowVietnam(startIso: string, endIso: string): string {
  const sameDay = vietnamDayIndex(startIso) === vietnamDayIndex(endIso);
  const startDay = `${vietnamWeekday(startIso)}, ${formatDate(startIso)}`;
  if (sameDay) {
    return `${startDay}, ${formatTime(startIso)}–${formatTime(endIso)}`;
  }
  return `${startDay}, ${formatTime(startIso)} – ${formatTime(endIso)} ${formatDate(endIso)}`;
}

/**
 * Human-readable remaining duration until `expiresAtIso` ("còn 2 ngày", "còn 5 giờ", "còn dưới 1 giờ",
 * or "đã quá hạn" when `<= 0`).
 */
export function remainingDuration(expiresAtIso: string, now: Date): string {
  const left = Date.parse(expiresAtIso) - now.getTime();
  if (left <= 0) return "đã quá hạn";
  if (left >= FULL_DAY_MS) return `còn ${Math.floor(left / FULL_DAY_MS)} ngày`;
  if (left >= HOUR_MS) return `còn ${Math.floor(left / HOUR_MS)} giờ`;
  return "còn dưới 1 giờ";
}
