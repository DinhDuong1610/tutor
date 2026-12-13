// GS08 Ngữ cảnh soạn bài cho buổi học. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { PlanningContextScreen } from "@/features/planning/screens/PlanningContextScreen";

export default function TutorPlanContextRoute() {
  const router = useRouter();
  const { classId, sessionId } = useLocalSearchParams<{ classId: string; sessionId?: string }>();

  const leave = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: "/tutor/classes/[classId]/sessions", params: { classId } });

  return (
    <PlanningContextScreen
      classId={classId}
      sessionId={sessionId}
      onBack={leave}
      onOpenDraft={(planVersionId) =>
        router.push({ pathname: "/tutor/plans/[planVersionId]/draft", params: { planVersionId } })
      }
      onOpenMaterials={() =>
        router.push({ pathname: "/tutor/classes/[classId]/materials", params: { classId } })
      }
      onOpenMaterial={(materialVersionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/materials/[materialVersionId]",
          params: { classId, materialVersionId },
        })
      }
    />
  );
}
