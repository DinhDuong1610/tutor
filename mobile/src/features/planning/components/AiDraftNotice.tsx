import { Notice } from "@/shared/ui/Notice";
import type { PlanDraft } from "../labels";

/** AI assistance remains visible after the tutor edits the generated draft. */
export function AiDraftNotice({ origin }: { origin: PlanDraft["origin"] }) {
  if (origin === "MANUAL") return null;
  return (
    <Notice
      tone="warning"
      title="Do AI tạo nháp, cần rà soát và đối chiếu nguồn"
      message="Hãy kiểm tra nội dung, đối chiếu nguồn và chỉnh sửa trước khi duyệt."
    />
  );
}
