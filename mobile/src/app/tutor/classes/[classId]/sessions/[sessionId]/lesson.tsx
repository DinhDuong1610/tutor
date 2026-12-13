// CL06 Bài soạn đã công bố, tutor side. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { PublishedLessonScreen } from "@/features/planning/screens/PublishedLessonScreen";

export default function TutorPublishedLessonRoute() {
  const router = useRouter();
  const { classId, sessionId } = useLocalSearchParams<{ classId: string; sessionId: string }>();

  return (
    <PublishedLessonScreen
      classId={classId}
      sessionId={sessionId}
      role="TUTOR"
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/tutor/classes/[classId]/sessions", params: { classId } })
      }
    />
  );
}
