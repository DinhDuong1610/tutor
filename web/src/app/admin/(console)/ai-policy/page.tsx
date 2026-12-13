// AD08 Cấu hình AI và hạn mức (UC11, UC14; FR-26, FR-40; NFR08, NFR13, NFR14). Thiết kế: docs/design/ui/screens/AD08.md
import { Suspense } from "react";
import { AiPolicyView } from "@/features/ai-policy/views";
import { AdminPage } from "@/shared/ui/admin-page";

export const metadata = { title: "Cấu hình AI và hạn mức | TutorBridge" };

export default function AiPolicyPage() {
  return (
    <Suspense
      fallback={
        <AdminPage title="Cấu hình AI và hạn mức">
          <p role="status" className="text-muted-foreground">
            Đang tải…
          </p>
        </AdminPage>
      }
    >
      <AiPolicyView />
    </Suspense>
  );
}
