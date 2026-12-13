// CL06 Bài soạn đã công bố, parent side. The role area's layout requires a PARENT session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useOpenClassList } from "@/features/classes/useOpenClassList";
import { PublishedLessonScreen } from "@/features/planning/screens/PublishedLessonScreen";

export default function ParentPublishedLessonRoute() {
  const router = useRouter();
  const { classId, sessionId } = useLocalSearchParams<{ classId: string; sessionId: string }>();
  const otherChild = useOpenClassList();

  return (
    <PublishedLessonScreen
      classId={classId}
      sessionId={sessionId}
      role="PARENT"
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/parent/classes/[classId]/sessions", params: { classId } })
      }
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
