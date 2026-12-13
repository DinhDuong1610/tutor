// GS10 Duyệt và công bố bài soạn. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { PlanReviewScreen } from "@/features/planning/screens/PlanReviewScreen";

export default function TutorPlanReviewRoute() {
  const router = useRouter();
  const { planVersionId } = useLocalSearchParams<{ planVersionId: string }>();

  const goDraft = (id: string) =>
    router.replace({ pathname: "/tutor/plans/[planVersionId]/draft", params: { planVersionId: id } });

  return (
    <PlanReviewScreen
      planVersionId={planVersionId}
      onBack={() => (router.canGoBack() ? router.back() : goDraft(planVersionId))}
      onEditDraft={(id) =>
        router.push({ pathname: "/tutor/plans/[planVersionId]/draft", params: { planVersionId: id } })
      }
      onEditActivity={(id, ordinal) =>
        router.push({
          pathname: "/tutor/plans/[planVersionId]/activities/[ordinal]",
          params: { planVersionId: id, ordinal: String(ordinal) },
        })
      }
      onOpenDraft={goDraft}
      onOpenPublication={(classId, sessionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/sessions/[sessionId]/lesson",
          params: { classId, sessionId },
        })
      }
    />
  );
}
