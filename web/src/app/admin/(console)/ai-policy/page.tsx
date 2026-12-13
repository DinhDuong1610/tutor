// AD08 Cấu hình AI và hạn mức (UC11, UC14; FR-26, FR-40; NFR08, NFR13, NFR14). Thiết kế: docs/design/ui/screens/AD08.md
import { Suspense } from "react";
import { AiPolicyView } from "@/features/ai-policy/views";

export const metadata = { title: "Cấu hình AI và hạn mức | TutorBridge" };

export default function AiPolicyPage() {
  return (
    <Suspense fallback={<p className="px-4 py-8 text-muted-foreground">Đang tải…</p>}>
      <AiPolicyView />
    </Suspense>
  );
}
