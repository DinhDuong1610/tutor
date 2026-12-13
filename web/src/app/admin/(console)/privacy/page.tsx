// AD09 Xử lý thu hồi và xóa dữ liệu (UC16; FR-42; AC-UC16-01..04; INV-62). Thiết kế: docs/design/ui/screens/AD09.md
import { Suspense } from "react";
import { PrivacyQueueView } from "@/features/privacy/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Thu hồi và xóa dữ liệu | TutorBridge" };

// searchParams is request data, so it is read inside Suspense (cacheComponents).
export default function PrivacyRequestsPage({ searchParams }: PageProps<"/admin/privacy">) {
  return (
    <AdminPage title="Thu hồi và xóa dữ liệu">
      <p className="text-muted-foreground">
        Hàng chờ yêu cầu thu hồi và xóa dữ liệu thuộc phạm vi xử lý quyền riêng tư (PRIVACY). Mọi thao tác đều được ghi nhật ký kiểm toán.
      </p>
      <Suspense fallback={<p role="status" className="text-muted-foreground">Đang tải…</p>}>
        <PrivacyQueue searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function PrivacyQueue({ searchParams }: Pick<PageProps<"/admin/privacy">, "searchParams">) {
  const params = await searchParams;
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  return <PrivacyQueueView stateParam={params.state} scopeParam={params.scope} cursor={cursor} />;
}
