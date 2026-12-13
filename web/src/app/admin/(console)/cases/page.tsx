// AD06 Danh sách và phân công vụ việc (UC14; FR-40). Mẫu theo AD03 verifications/page.tsx.
import { Suspense } from "react";
import { CasesQueueView } from "@/features/cases/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Vụ việc hỗ trợ | TutorBridge" };

// searchParams is request data, so it is read inside Suspense (cacheComponents).
export default function CasesPage({ searchParams }: PageProps<"/admin/cases">) {
  return (
    <AdminPage title="Vụ việc hỗ trợ">
      <p className="text-muted-foreground">
        Danh sách vụ việc thuộc phạm vi xử lý của bạn. Mở từng vụ việc để phân công, trao đổi và xin quyền tạm đọc học liệu.
      </p>
      <Suspense fallback={<p role="status" className="text-muted-foreground">Đang tải…</p>}>
        <CasesQueue searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function CasesQueue({ searchParams }: Pick<PageProps<"/admin/cases">, "searchParams">) {
  const params = await searchParams;
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  return (
    <CasesQueueView
      queueParam={params.queue}
      stateParam={params.state}
      assigneeIdParam={params.assigneeId}
      cursor={cursor}
    />
  );
}
