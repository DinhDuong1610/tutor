import Link from "next/link";
import { hasCapability } from "@/shared/lib/admin";
import { getAdminSessionView, type AdminSession } from "./verify";

/** First console destination allowed by the admin session capabilities. */
export function defaultAdminHomePath(session: Pick<AdminSession, "capabilities">): string {
  if (hasCapability(session, "VERIFY")) return "/admin/verifications";
  if (hasCapability(session, "SUPPORT") || hasCapability(session, "MANAGE_SUPPORT")) return "/admin/cases";
  if (hasCapability(session, "AUDIT")) return "/admin/audit";
  return "/admin/verifications";
}

/** Capability-gated navigation links per 03-man-hinh.md and AD10.md; server endpoints still enforce auth. */
export async function AdminConsoleNav() {
  const session = await getAdminSessionView();
  const canVerify = hasCapability(session, "VERIFY");
  const canSupport = hasCapability(session, "SUPPORT") || hasCapability(session, "MANAGE_SUPPORT");
  const canAudit = hasCapability(session, "AUDIT");

  return (
    <>
      {canVerify ? (
        <Link href="/admin/verifications" className="text-primary underline-offset-4 hover:underline">
          Xác minh gia sư
        </Link>
      ) : null}
      {canSupport ? (
        <Link href="/admin/cases" className="text-primary underline-offset-4 hover:underline">
          Vụ việc hỗ trợ
        </Link>
      ) : null}
      {canAudit ? (
        <Link href="/admin/audit" className="text-primary underline-offset-4 hover:underline">
          Nhật ký kiểm toán
        </Link>
      ) : null}
    </>
  );
}
