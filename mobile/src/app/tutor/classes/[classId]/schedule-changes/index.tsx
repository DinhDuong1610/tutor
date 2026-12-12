// CL03 Danh sách đề nghị đổi, hủy và học bù, tutor side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScheduleChangesScreen } from "@/features/classes/screens/ScheduleChangesScreen";

export default function TutorScheduleChangesRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  return (
    <ScheduleChangesScreen
      classId={classId}
      role="TUTOR"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
      onOpenRequest={(requestId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/schedule-changes/[requestId]",
          params: { classId, requestId },
        })
      }
      onOpenSessions={(id) =>
        router.push({ pathname: "/tutor/classes/[classId]/sessions", params: { classId: id } })
      }
    />
  );
}
