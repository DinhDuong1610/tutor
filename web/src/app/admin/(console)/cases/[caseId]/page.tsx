// AD07 Xử lý vụ việc và quyền tạm 24 giờ (UC14; FR-40). Mẫu theo AD04 verifications/[verificationId]/page.tsx.
import { Suspense } from "react";
import { CaseDetailView } from "@/features/cases/views";

export const metadata = { title: "Xử lý vụ việc | TutorBridge" };

export default function CaseDetailPage({ params, searchParams }: PageProps<"/admin/cases/[caseId]">) {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted-foreground">Đang tải…</p>}>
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
