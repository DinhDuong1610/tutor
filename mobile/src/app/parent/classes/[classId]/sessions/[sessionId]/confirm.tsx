// CL05 Xác nhận tham gia buổi học. The role area's layout requires a PARENT session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { useOpenClassList } from "@/features/classes/useOpenClassList";
import { ConfirmAttendanceScreen } from "@/features/session-logs/screens/ConfirmAttendanceScreen";

export default function ParentConfirmAttendanceRoute() {
  const router = useRouter();
  const { classId, sessionId } = useLocalSearchParams<{ classId: string; sessionId: string }>();
  const otherChild = useOpenClassList();
  return (
    <ConfirmAttendanceScreen
      classId={classId}
      sessionId={sessionId}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/parent/classes/[classId]/sessions", params: { classId } })
      }
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
      onSupport={() =>
        router.push({
          pathname: "/parent/support/new",
          params: { category: "Tranh chấp buổi học", classId },
        })
      }
    />
  );
}
