// AD02 Tổng quan vận hành và đánh giá (UC13, UC14; FR-38, FR-40; INV-63, INV-70, INV-73). Thiết kế: docs/design/ui/screens/AD02.md
import { Suspense } from "react";
import { EvaluationOverviewView } from "@/features/dashboard/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Tổng quan vận hành và đánh giá | TutorBridge" };

// searchParams is request data, so it is read inside Suspense (cacheComponents).
export default function EvaluationOverviewPage({ searchParams }: PageProps<"/admin/overview">) {
  return (
    <AdminPage title="Tổng quan vận hành và đánh giá">
      <p className="text-muted-foreground">
        Số liệu tổng hợp ẩn danh theo kỳ và nhóm đủ thời gian theo dõi. Không hiển thị tên trẻ, liên hệ hoặc nội dung học tập cá nhân.
      </p>
      <Suspense fallback={<p role="status" className="text-muted-foreground">Đang tải…</p>}>
        <EvaluationOverview searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function EvaluationOverview({ searchParams }: Pick<PageProps<"/admin/overview">, "searchParams">) {
  const params = await searchParams;
  return (
    <EvaluationOverviewView
      searchParams={{
        metric: params.metric,
        funnelMode: params.funnelMode,
        from: params.from,
        to: params.to,
      }}
    />
  );
}
