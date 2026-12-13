// PH10 Tiến trình học của lớp (Gia sư). Thiết kế: docs/design/ui/screens/PH10.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { ProgressScreen } from "@/features/progress/screens/ProgressScreen";

export default function TutorClassProgressRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  return (
    <ProgressScreen
      classId={classId}
      role="TUTOR"
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/tutor/classes/[classId]", params: { classId } })
      }
      onOpenSession={(sessionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/sessions/[sessionId]/log",
          params: { classId, sessionId },
        })
      }
    />
  );
}
