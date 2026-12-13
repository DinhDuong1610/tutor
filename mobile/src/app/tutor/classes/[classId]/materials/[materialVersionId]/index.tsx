// GS07 Nguồn và quyền học liệu. Thiết kế: docs/design/ui/screens/GS07.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { MaterialDetailScreen } from "@/features/materials/screens/MaterialDetailScreen";

export default function TutorMaterialDetailRoute() {
  const router = useRouter();
  const { classId, materialVersionId } = useLocalSearchParams<{ classId: string; materialVersionId: string }>();

  return (
    <MaterialDetailScreen
      classId={classId}
      materialVersionId={materialVersionId}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/tutor/classes/[classId]/materials", params: { classId } })
      }
      onOpenGrant={() =>
        router.push({
          pathname: "/tutor/classes/[classId]/materials/[materialVersionId]/grant",
          params: { classId, materialVersionId },
        })
      }
      onOpenPlan={(planVersionId) =>
        router.push({
          pathname: "/tutor/plans/[planVersionId]/draft",
          params: { planVersionId },
        })
      }
    />
  );
}
