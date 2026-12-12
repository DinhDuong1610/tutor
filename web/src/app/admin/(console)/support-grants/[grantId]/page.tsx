// AD07 Quyền tạm đọc học liệu: xem nội dung gốc (readSupportOriginal) và thu hồi (revokeSupportAccess).
import { Suspense } from "react";
import { SupportGrantView } from "@/features/cases/views";

export const metadata = { title: "Quyền tạm đọc học liệu | TutorBridge" };

export default function SupportGrantPage({ params }: PageProps<"/admin/support-grants/[grantId]">) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted-foreground">Đang tải…</p>}>
      <SupportGrant params={params} />
    </Suspense>
  );
}

async function SupportGrant({ params }: Pick<PageProps<"/admin/support-grants/[grantId]">, "params">) {
  const { grantId } = await params;
  return <SupportGrantView grantId={grantId} />;
}
