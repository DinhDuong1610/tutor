// AD05 Tài khoản và hồ sơ bị hạn chế (UC01, UC14; FR-39, FR-40; AC-UC14-02, AT11). Thiết kế: docs/design/ui/screens/AD05.md
import { Suspense } from "react";
import { AccountRestrictionView } from "@/features/restrictions/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Hạn chế tài khoản | TutorBridge" };

export default function AccountRestrictionPage({
  params,
  searchParams,
}: PageProps<"/admin/accounts/[accountId]">) {
  return (
    <Suspense
      fallback={
        <AdminPage title="Hạn chế tài khoản">
          <p role="status" className="text-muted-foreground">
            Đang tải…
          </p>
        </AdminPage>
      }
    >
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
