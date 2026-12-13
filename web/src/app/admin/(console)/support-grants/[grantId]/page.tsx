// AD07 Quyền tạm đọc học liệu: xem nội dung gốc (readSupportOriginal) và thu hồi (revokeSupportAccess).
import { Suspense } from "react";
import { SupportGrantView } from "@/features/cases/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Quyền tạm đọc học liệu | TutorBridge" };

export default function SupportGrantPage({ params }: PageProps<"/admin/support-grants/[grantId]">) {
  return (
    <Suspense
      fallback={
        <AdminPage title="Quyền tạm đọc học liệu">
          <p role="status" className="text-muted-foreground">
            Đang tải…
          </p>
        </AdminPage>
      }
    >
      <SupportGrant params={params} />
    </Suspense>
  );
}

async function SupportGrant({ params }: Pick<PageProps<"/admin/support-grants/[grantId]">, "params">) {
  const { grantId } = await params;
  return <SupportGrantView grantId={grantId} />;
}
