// GS07 Cấp quyền học liệu. Thiết kế: docs/design/ui/screens/GS07.md & GS08.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { MaterialGrantScreen } from "@/features/materials/screens/MaterialGrantScreen";

export default function TutorMaterialGrantRoute() {
  const router = useRouter();
  const { classId, materialVersionId } = useLocalSearchParams<{ classId: string; materialVersionId: string }>();

  const leave = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace({
        pathname: "/tutor/classes/[classId]/materials/[materialVersionId]",
        params: { classId, materialVersionId },
      });
    }
  };

  return (
    <MaterialGrantScreen
      classId={classId}
      materialVersionId={materialVersionId}
      onBack={leave}
      onDone={leave}
    />
  );
}
