// CL01 Chi tiết lớp, tutor side. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ClassDetailScreen } from "@/features/classes/screens/ClassDetailScreen";

export default function TutorClassRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  return (
    <ClassDetailScreen
      classId={classId}
      role="TUTOR"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
      onSessions={(id) => router.push({ pathname: "/tutor/classes/[classId]/sessions", params: { classId: id } })}
      onMaterials={(id) => router.replace({ pathname: "/tutor/classes/[classId]/materials", params: { classId: id } })}
      onScheduleChanges={(id) =>
        router.push({ pathname: "/tutor/classes/[classId]/schedule-changes", params: { classId: id } })
      }
      onGoals={(id) => router.push({ pathname: "/tutor/classes/[classId]/goals", params: { classId: id } })}
      onProgress={(id) => router.push({ pathname: "/tutor/classes/[classId]/progress", params: { classId: id } })}
      onEndClass={(id) => router.push({ pathname: "/tutor/classes/[classId]/end", params: { classId: id } })}
    />
  );
}
