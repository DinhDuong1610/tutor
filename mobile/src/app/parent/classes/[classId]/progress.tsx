// PH10 Tiến trình học của con. Thiết kế: docs/design/ui/screens/PH10.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { useOpenClassList } from "@/features/classes/useOpenClassList";
import { ProgressScreen } from "@/features/progress/screens/ProgressScreen";

export default function ParentClassProgressRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const otherChild = useOpenClassList();
  return (
    <ProgressScreen
      classId={classId}
      role="PARENT"
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/parent/classes/[classId]", params: { classId } })
      }
      onOpenSession={(sessionId) =>
        router.push({
          pathname: "/parent/classes/[classId]/sessions/[sessionId]/confirm",
          params: { classId, sessionId },
        })
      }
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
