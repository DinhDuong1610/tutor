// AD07 Chi tiết và chấp thuận yêu cầu quyền tạm 24 giờ (UC14; CR-006; getSupportGrantRequest, approveSupportAccess).
import { Suspense } from "react";
import { GrantRequestDetailView } from "@/features/cases/views";

export const metadata = { title: "Yêu cầu quyền tạm | TutorBridge" };

export default function GrantRequestDetailPage({
  params,
}: PageProps<"/admin/support-grants/requests/[grantRequestId]">) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted-foreground">Đang tải…</p>}>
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
