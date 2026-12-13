// GS09 Thêm hoặc chỉnh sửa hoạt động học. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ActivityEditorScreen } from "@/features/planning/screens/ActivityEditorScreen";

export default function TutorPlanActivityRoute() {
  const router = useRouter();
  const { planVersionId, ordinal } = useLocalSearchParams<{ planVersionId: string; ordinal: string }>();

  const parsedOrdinal =
    ordinal === "new" ? null : /^\d+$/.test(ordinal ?? "") ? Number(ordinal) : 0;

  const backToDraft = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/tutor/plans/[planVersionId]/draft", params: { planVersionId } });

  return (
    <ActivityEditorScreen
      planVersionId={planVersionId}
      ordinal={parsedOrdinal}
      onBack={backToDraft}
      onSaved={(savedPlanVersionId) => {
        if (savedPlanVersionId !== planVersionId) {
          router.replace({
            pathname: "/tutor/plans/[planVersionId]/draft",
            params: { planVersionId: savedPlanVersionId },
          });
          return;
        }
        backToDraft();
      }}
      onOpenCitation={(id, segmentId) =>
        router.push({
          pathname: "/tutor/plans/[planVersionId]/sources/[segmentId]",
          params: { planVersionId: id, segmentId },
        })
      }
    />
  );
}
