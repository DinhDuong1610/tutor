// AD05 Tra cứu tài khoản bị hạn chế theo mã (UC14; FR-40; DECISIONS S0/S7). Thiết kế: docs/design/ui/screens/AD05.md
import { Suspense } from "react";
import { AccountLookupView } from "@/features/restrictions/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Hạn chế tài khoản | TutorBridge" };

export default function AccountsLookupPage({ searchParams }: PageProps<"/admin/accounts">) {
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
      <AccountsLookup searchParams={searchParams} />
    </Suspense>
  );
}

async function AccountsLookup({ searchParams }: Pick<PageProps<"/admin/accounts">, "searchParams">) {
  const query = await searchParams;
  const caseId = typeof query.caseId === "string" ? query.caseId : undefined;
  return <AccountLookupView caseIdParam={caseId} />;
}
