// GS09 Chỉnh sửa bài tập về nhà và đáp án riêng tư. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { HomeworkEditorScreen } from "@/features/planning/screens/HomeworkEditorScreen";

export default function TutorPlanHomeworkRoute() {
  const router = useRouter();
  const { planVersionId } = useLocalSearchParams<{ planVersionId: string }>();

  const backToDraft = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/tutor/plans/[planVersionId]/draft", params: { planVersionId } });

  return (
    <HomeworkEditorScreen
      planVersionId={planVersionId}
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
    />
  );
}
