// CL04 Nhật ký chuyên môn của gia sư. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { SessionLogScreen } from "@/features/session-logs/screens/SessionLogScreen";

export default function TutorSessionLogRoute() {
  const router = useRouter();
  const { classId, sessionId } = useLocalSearchParams<{ classId: string; sessionId: string }>();
  return (
    <SessionLogScreen
      classId={classId}
      sessionId={sessionId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
    />
  );
}
