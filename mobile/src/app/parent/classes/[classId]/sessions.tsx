// CL02 Lịch lớp, parent side. The role area's layout already requires a PARENT session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ClassSessionsScreen } from "@/features/classes/screens/ClassSessionsScreen";
import { useOpenClassList } from "@/features/classes/useOpenClassList";

export default function ParentClassSessionsRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  // Opened from a link there is nothing to go back to, so the class list stands in (Đính, #73, 01/12/2026).
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/parent/classes"));
  // Another child: the choice is kept, and that child's classes are in the list (#260 review, #73 PR 3), with
  // the other child's class screens out of the history.
  const otherChild = useOpenClassList();
  return (
    <ClassSessionsScreen
      classId={classId}
      onOverview={() => router.replace({ pathname: "/parent/classes/[classId]", params: { classId } })}
      role="PARENT"
      onBack={leave}
      onScheduleChanges={(id) =>
        router.push({ pathname: "/parent/classes/[classId]/schedule-changes", params: { classId: id } })
      }
      onSessionChange={(sessionId) =>
        router.push({
          pathname: "/parent/classes/[classId]/sessions/[sessionId]/change",
          params: { classId, sessionId },
        })
      }
      onConfirmAttendance={(sessionId) =>
        router.push({
          pathname: "/parent/classes/[classId]/sessions/[sessionId]/confirm",
          params: { classId, sessionId },
        })
      }
      onViewLesson={(sessionId) =>
        router.push({
          pathname: "/parent/classes/[classId]/sessions/[sessionId]/lesson",
          params: { classId, sessionId },
        })
      }
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
