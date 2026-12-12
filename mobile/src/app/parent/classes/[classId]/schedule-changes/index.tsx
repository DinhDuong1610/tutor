// CL03 Danh sách đề nghị đổi, hủy và học bù, parent side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ScheduleChangesScreen } from "@/features/classes/screens/ScheduleChangesScreen";
import { useOpenClassList } from "@/features/classes/useOpenClassList";

export default function ParentScheduleChangesRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/parent/classes"));
  const otherChild = useOpenClassList();
  return (
    <ScheduleChangesScreen
      classId={classId}
      role="PARENT"
      onBack={leave}
      onOpenRequest={(requestId) =>
        router.push({
          pathname: "/parent/classes/[classId]/schedule-changes/[requestId]",
          params: { classId, requestId },
        })
      }
      onOpenSessions={(id) =>
        router.push({ pathname: "/parent/classes/[classId]/sessions", params: { classId: id } })
      }
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
