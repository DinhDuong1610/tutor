// AD07 Xử lý vụ việc và quyền tạm 24 giờ (UC14; FR-40). Mẫu theo AD04 verifications/[verificationId]/page.tsx.
import { Suspense } from "react";
import { CaseDetailView } from "@/features/cases/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Xử lý vụ việc | TutorBridge" };

export default function CaseDetailPage({ params, searchParams }: PageProps<"/admin/cases/[caseId]">) {
  return (
    <Suspense
      fallback={
        <AdminPage title="Xử lý vụ việc">
          <p role="status" className="text-muted-foreground">
            Đang tải…
          </p>
        </AdminPage>
      }
    >
      <CaseDetail params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function CaseDetail({ params, searchParams }: Pick<PageProps<"/admin/cases/[caseId]">, "params" | "searchParams">) {
  const { caseId } = await params;
  const query = await searchParams;
  const msgCursor = typeof query.msgCursor === "string" ? query.msgCursor : undefined;
  const grantCursor = typeof query.grantCursor === "string" ? query.grantCursor : undefined;
  return <CaseDetailView caseId={caseId} msgCursor={msgCursor} grantCursor={grantCursor} />;
}
