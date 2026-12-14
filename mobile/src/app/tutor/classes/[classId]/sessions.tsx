// CL02 Lịch lớp, tutor side. The role area's layout already requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ClassSessionsScreen } from "@/features/classes/screens/ClassSessionsScreen";

export default function TutorClassSessionsRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  return (
    <ClassSessionsScreen
      classId={classId}
      onOverview={() => router.replace({ pathname: "/tutor/classes/[classId]", params: { classId } })}
      role="TUTOR"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
      onScheduleChanges={(id) =>
        router.push({ pathname: "/tutor/classes/[classId]/schedule-changes", params: { classId: id } })
      }
      onSessionChange={(sessionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/sessions/[sessionId]/change",
          params: { classId, sessionId },
        })
      }
      onSessionLog={(sessionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/sessions/[sessionId]/log",
          params: { classId, sessionId },
        })
      }
      onPreparePlan={(sessionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/plans/new",
          params: { classId, sessionId },
        })
      }
      onViewLesson={(sessionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/sessions/[sessionId]/lesson",
          params: { classId, sessionId },
        })
      }
    />
  );
}
