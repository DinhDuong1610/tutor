// CL03 Tạo đề nghị đổi lịch / học bù hoặc hủy buổi, parent side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { SessionChangeScreen } from "@/features/classes/screens/SessionChangeScreen";
import { useOpenClassList } from "@/features/classes/useOpenClassList";

export default function ParentSessionChangeRoute() {
  const router = useRouter();
  const { classId, sessionId } = useLocalSearchParams<{ classId: string; sessionId: string }>();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/parent/classes"));
  const otherChild = useOpenClassList();
  return (
    <SessionChangeScreen
      classId={classId}
      sessionId={sessionId}
      role="PARENT"
      onBack={leave}
      onProposed={(requestId) =>
        router.replace({
          pathname: "/parent/classes/[classId]/schedule-changes/[requestId]",
          params: { classId, requestId },
        })
      }
      onCancelled={leave}
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
