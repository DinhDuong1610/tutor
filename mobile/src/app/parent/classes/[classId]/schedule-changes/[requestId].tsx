// CL03 Chi tiết và phản hồi đề nghị đổi lịch / học bù, parent side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScheduleChangeDetailScreen } from "@/features/classes/screens/ScheduleChangeDetailScreen";
import { useOpenClassList } from "@/features/classes/useOpenClassList";

export default function ParentScheduleChangeDetailRoute() {
  const router = useRouter();
  const { classId, requestId } = useLocalSearchParams<{ classId: string; requestId: string }>();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/parent/classes"));
  const otherChild = useOpenClassList();
  return (
    <ScheduleChangeDetailScreen
      classId={classId}
      requestId={requestId}
      role="PARENT"
      onBack={leave}
      onOpenSessions={(id) =>
        router.push({ pathname: "/parent/classes/[classId]/sessions", params: { classId: id } })
      }
      onProposeAnother={(sessionId) =>
        router.push({
          pathname: "/parent/classes/[classId]/sessions/[sessionId]/change",
          params: { classId, sessionId },
        })
      }
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
