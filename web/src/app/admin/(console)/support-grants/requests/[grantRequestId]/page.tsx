// AD07 Chi tiết và chấp thuận yêu cầu quyền tạm 24 giờ (UC14; CR-006; getSupportGrantRequest, approveSupportAccess).
import { Suspense } from "react";
import { GrantRequestDetailView } from "@/features/cases/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Yêu cầu quyền tạm | TutorBridge" };

export default function GrantRequestDetailPage({
  params,
}: PageProps<"/admin/support-grants/requests/[grantRequestId]">) {
  return (
    <Suspense
      fallback={
        <AdminPage title="Yêu cầu quyền tạm">
          <p role="status" className="text-muted-foreground">
            Đang tải…
          </p>
        </AdminPage>
      }
    >
      <GrantRequestDetail params={params} />
    </Suspense>
  );
}

async function GrantRequestDetail({
  params,
}: Pick<PageProps<"/admin/support-grants/requests/[grantRequestId]">, "params">) {
  const { grantRequestId } = await params;
  return <GrantRequestDetailView grantRequestId={grantRequestId} />;
}
