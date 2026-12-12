// CL03 Tạo đề nghị đổi lịch / học bù hoặc hủy buổi, tutor side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { SessionChangeScreen } from "@/features/classes/screens/SessionChangeScreen";

export default function TutorSessionChangeRoute() {
  const router = useRouter();
  const { classId, sessionId } = useLocalSearchParams<{ classId: string; sessionId: string }>();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/tutor"));
  return (
    <SessionChangeScreen
      classId={classId}
      sessionId={sessionId}
      role="TUTOR"
      onBack={leave}
      onProposed={(requestId) =>
        router.replace({
          pathname: "/tutor/classes/[classId]/schedule-changes/[requestId]",
          params: { classId, requestId },
        })
      }
      onCancelled={leave}
    />
  );
}
