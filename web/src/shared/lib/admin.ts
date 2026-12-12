import type { components } from "@tutorbridge/api-client";

const VIETNAM_OFFSET_MS = 7 * 60 * 60 * 1000;

export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type AdminCapability = components["schemas"]["AdminSessionView"]["capabilities"][number];

/** Checks whether the verified admin session holds a given capability. */
export function hasCapability(
  session: { capabilities?: readonly AdminCapability[] } | null | undefined,
  capability: AdminCapability,
): boolean {
  return Array.isArray(session?.capabilities) && session.capabilities.includes(capability);
}

/** Formats an instant into `YYYY-MM-DDTHH:mm` in fixed Asia/Ho_Chi_Minh (+07:00) for `<input type="datetime-local">`. */
export function toVietnamDatetimeLocal(instant: string | number | Date): string {
  const date = typeof instant === "string" || typeof instant === "number" ? new Date(instant) : instant;
  const time = date.getTime();
  if (Number.isNaN(time)) throw new RangeError(`Invalid instant: ${String(instant)}`);
  const local = new Date(time + VIETNAM_OFFSET_MS);
  const two = (n: number) => String(n).padStart(2, "0");
  return `${local.getUTCFullYear()}-${two(local.getUTCMonth() + 1)}-${two(local.getUTCDate())}T${two(local.getUTCHours())}:${two(local.getUTCMinutes())}`;
}

/** Converts a `YYYY-MM-DDTHH:mm` Asia/Ho_Chi_Minh value to a UTC ISO string, or null if malformed. */
export function vietnamDatetimeLocalToIso(localValue: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(localValue.trim());
  if (!match) return null;
  const [, y, m, d, hh, mm] = match;
  const date = new Date(`${y}-${m}-${d}T${hh}:${mm}:00+07:00`);
  if (Number.isNaN(date.getTime())) return null;
  // Guard against rolled-over calendar dates such as 2026-02-31.
  if (toVietnamDatetimeLocal(date) !== `${y}-${m}-${d}T${hh}:${mm}`) return null;
  return date.toISOString();
}
