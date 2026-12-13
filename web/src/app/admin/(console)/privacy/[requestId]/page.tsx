// AD09 Chi tiết và xử lý yêu cầu xóa dữ liệu (UC16; FR-42; INV-62; BR08). Thiết kế: docs/design/ui/screens/AD09.md
import { Suspense } from "react";
import { PrivacyRequestDetailView } from "@/features/privacy/views";

export const metadata = { title: "Xử lý yêu cầu xóa dữ liệu | TutorBridge" };

export default function PrivacyRequestDetailPage({ params }: PageProps<"/admin/privacy/[requestId]">) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted-foreground">Đang tải…</p>}>
      <PrivacyRequestDetail params={params} />
    </Suspense>
  );
}

async function PrivacyRequestDetail({ params }: Pick<PageProps<"/admin/privacy/[requestId]">, "params">) {
  const { requestId } = await params;
  return <PrivacyRequestDetailView requestId={requestId} />;
}
