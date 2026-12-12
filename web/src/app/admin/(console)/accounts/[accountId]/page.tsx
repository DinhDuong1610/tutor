// AD05 Tài khoản và hồ sơ bị hạn chế (UC01, UC14; FR-39, FR-40; AC-UC14-02, AT11). Thiết kế: docs/design/ui/screens/AD05.md
import { Suspense } from "react";
import { AccountRestrictionView } from "@/features/restrictions/views";

export const metadata = { title: "Hạn chế tài khoản | TutorBridge" };

export default function AccountRestrictionPage({
  params,
  searchParams,
}: PageProps<"/admin/accounts/[accountId]">) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted-foreground">Đang tải…</p>}>
      <AccountRestriction params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountRestriction({
  params,
  searchParams,
}: Pick<PageProps<"/admin/accounts/[accountId]">, "params" | "searchParams">) {
  const { accountId } = await params;
  const query = await searchParams;
  const caseId = typeof query.caseId === "string" ? query.caseId : undefined;
  return <AccountRestrictionView accountId={accountId} caseIdParam={caseId} />;
}
