// AD10 Nhật ký kiểm toán (UC14, UC16; FR-40, FR-42; AC-UC14-03; NFR09). Thiết kế: docs/design/ui/screens/AD10.md
import { Suspense } from "react";
import { AuditLogView } from "@/features/audit/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Nhật ký kiểm toán | TutorBridge" };

// searchParams is request data, so it is read inside Suspense (cacheComponents).
export default function AuditPage({ searchParams }: PageProps<"/admin/audit">) {
  return (
    <AdminPage title="Nhật ký kiểm toán">
      <p className="text-muted-foreground">
        Dấu vết thao tác nhạy cảm của hệ thống và quản trị (lưu tối thiểu 180 ngày). Không chứa mật khẩu, mã xác thực hay nội dung học liệu nguyên văn.
      </p>
      <Suspense fallback={<p role="status" className="text-muted-foreground">Đang tải…</p>}>
        <AuditLog searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function AuditLog({ searchParams }: Pick<PageProps<"/admin/audit">, "searchParams">) {
  const params = await searchParams;
  return (
    <AuditLogView
      searchParams={{
        actorId: params.actorId,
        objectType: params.objectType,
        objectId: params.objectId,
        eventType: params.eventType,
        traceId: params.traceId,
        from: params.from,
        to: params.to,
        cursor: params.cursor,
      }}
    />
  );
}
