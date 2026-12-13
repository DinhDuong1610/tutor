// CL01 Chi tiết lớp, parent side; PH03 "Xem lớp" opens it (#70 Q1). The role area's layout requires a PARENT session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ClassDetailScreen } from "@/features/classes/screens/ClassDetailScreen";
import { useOpenClassList } from "@/features/classes/useOpenClassList";

export default function ParentClassRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  // Opened from a link there is nothing to go back to, so the class list stands in (Đính, #73, 01/12/2026).
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/parent/classes"));
  // Another child: the choice is kept, and that child's classes are in the list (#260 review, #73 PR 3), with
  // the other child's class screens out of the history.
  const otherChild = useOpenClassList();
  return (
    <ClassDetailScreen
      classId={classId}
      role="PARENT"
      onBack={leave}
      onSessions={(id) => router.push({ pathname: "/parent/classes/[classId]/sessions", params: { classId: id } })}
      onScheduleChanges={(id) =>
        router.push({ pathname: "/parent/classes/[classId]/schedule-changes", params: { classId: id } })
      }
      onGoals={(id) => router.push({ pathname: "/parent/classes/[classId]/goals", params: { classId: id } })}
      onProgress={(id) => router.push({ pathname: "/parent/classes/[classId]/progress", params: { classId: id } })}
      onEndClass={(id) => router.push({ pathname: "/parent/classes/[classId]/end", params: { classId: id } })}
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
