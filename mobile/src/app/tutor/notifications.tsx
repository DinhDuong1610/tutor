// COM01 Hộp thông báo. The role area's layout already requires a TUTOR session.
import { useRouter } from "expo-router";
import { NotificationsScreen } from "@/features/notifications/screens/NotificationsScreen";

export default function NotificationsRoute() {
  const router = useRouter();
  return (
    <NotificationsScreen
      role="TUTOR"
      onOpenClass={(classId) => router.push({ pathname: "/tutor/classes/[classId]", params: { classId } })}
      onOpenOffer={(offerId) => router.push({ pathname: "/tutor/offers/[offerId]", params: { offerId } })}
      onOpenScheduleChange={({ classId, requestId }) =>
        router.push({ pathname: "/tutor/classes/[classId]/schedule-changes/[requestId]", params: { classId, requestId } })
      }
      onOpenLessonLog={({ classId, sessionId }) =>
        router.push({ pathname: "/tutor/classes/[classId]/sessions/[sessionId]/log", params: { classId, sessionId } })
      }
      onOpenMaterial={({ classId, materialVersionId }) =>
        router.push({
          pathname: "/tutor/classes/[classId]/materials/[materialVersionId]",
          params: { classId, materialVersionId },
        })
      }
    />
  );
}
