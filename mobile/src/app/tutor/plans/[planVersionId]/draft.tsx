// GS09 Chỉnh sửa bản nháp giáo án. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { DraftEditorScreen } from "@/features/planning/screens/DraftEditorScreen";

export default function TutorPlanDraftRoute() {
  const router = useRouter();
  const { planVersionId } = useLocalSearchParams<{ planVersionId: string }>();

  return (
    <DraftEditorScreen
      planVersionId={planVersionId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
      onEditActivity={(id, ordinal) =>
        router.push({
          pathname: "/tutor/plans/[planVersionId]/activities/[ordinal]",
          params: { planVersionId: id, ordinal: String(ordinal) },
        })
      }
      onAddActivity={(id) =>
        router.push({
          pathname: "/tutor/plans/[planVersionId]/activities/[ordinal]",
          params: { planVersionId: id, ordinal: "new" },
        })
      }
      onEditHomework={(id) =>
        router.push({ pathname: "/tutor/plans/[planVersionId]/homework", params: { planVersionId: id } })
      }
      onOpenCitation={(id, segmentId) =>
        router.push({
          pathname: "/tutor/plans/[planVersionId]/sources/[segmentId]",
          params: { planVersionId: id, segmentId },
        })
      }
      onDraftBranched={(newPlanVersionId) =>
        router.replace({ pathname: "/tutor/plans/[planVersionId]/draft", params: { planVersionId: newPlanVersionId } })
      }
      onReview={(id) =>
        router.push({ pathname: "/tutor/plans/[planVersionId]/review", params: { planVersionId: id } })
      }
    />
  );
}
