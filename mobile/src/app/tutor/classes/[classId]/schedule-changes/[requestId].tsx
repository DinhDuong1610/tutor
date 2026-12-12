// CL03 Chi tiết và phản hồi đề nghị đổi lịch / học bù, tutor side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScheduleChangeDetailScreen } from "@/features/classes/screens/ScheduleChangeDetailScreen";

export default function TutorScheduleChangeDetailRoute() {
  const router = useRouter();
  const { classId, requestId } = useLocalSearchParams<{ classId: string; requestId: string }>();
  return (
    <ScheduleChangeDetailScreen
      classId={classId}
      requestId={requestId}
      role="TUTOR"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
      onOpenSessions={(id) =>
        router.push({ pathname: "/tutor/classes/[classId]/sessions", params: { classId: id } })
      }
      onProposeAnother={(sessionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/sessions/[sessionId]/change",
          params: { classId, sessionId },
        })
      }
    />
  );
}
