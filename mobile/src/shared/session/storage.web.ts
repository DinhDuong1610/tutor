import type { components } from "@tutorbridge/api-client";

/**
 * Expo web build only, used to run the app in a browser for demos and acceptance (PLAN-R0 W0-3).
 * expo-secure-store has no web implementation, so the session lives in sessionStorage: it is dropped
 * when the tab closes and is never shared with other tabs. Android keeps the OS secure store
 * (storage.ts, ADR-0004); this file is not a release path.
 */
export type Session = components["schemas"]["SessionCredential"] & { accessToken: string };
export type Role = Session["role"];

const KEY = "tb.session";
const ROLES: readonly Role[] = ["PARENT", "TUTOR", "STUDENT", "ADMIN"];

function isSession(value: unknown): value is Session {
  if (typeof value !== "object" || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.sessionId === "string" &&
    typeof v.accessToken === "string" &&
    v.accessToken.length >= 20 &&
    ROLES.includes(v.role as Role) &&
    typeof v.idleExpiresAt === "string" &&
    typeof v.absoluteExpiresAt === "string"
  );
}

export async function loadSession(now: Date = new Date()): Promise<Session | null> {
  const raw = globalThis.sessionStorage?.getItem(KEY) ?? null;
  if (raw === null) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (!isSession(parsed) || Date.parse(parsed.absoluteExpiresAt) <= now.getTime()) {
    await clearSession();
    return null;
  }
  return parsed;
}

export async function saveSession(session: Session): Promise<void> {
  globalThis.sessionStorage?.setItem(KEY, JSON.stringify(session));
}

export async function clearSession(): Promise<void> {
  globalThis.sessionStorage?.removeItem(KEY);
}
