// COM01 Hộp thông báo. The role area's layout already requires a PARENT session.
import { useRouter } from "expo-router";
import { NotificationsScreen } from "@/features/notifications/screens/NotificationsScreen";
import { ParentStudentHeaderChip } from "@/features/students/components/ParentStudentHeaderChip";

export default function NotificationsRoute() {
  const router = useRouter();
  return (
    <NotificationsScreen
      role="PARENT"
      headerRight={
        <ParentStudentHeaderChip
          onManageStudents={() => router.push("/parent/account/students")}
          onAddStudent={() => router.push("/parent/account/students/new")}
        />
      }
      onOpenClass={(classId) => router.push({ pathname: "/parent/classes/[classId]", params: { classId } })}
      onOpenOffer={(offerId) => router.push({ pathname: "/parent/offers/[offerId]", params: { offerId } })}
      onOpenScheduleChange={({ classId, requestId }) =>
        router.push({ pathname: "/parent/classes/[classId]/schedule-changes/[requestId]", params: { classId, requestId } })
      }
      onOpenLessonLog={({ classId, sessionId }) =>
        router.push({ pathname: "/parent/classes/[classId]/sessions/[sessionId]/confirm", params: { classId, sessionId } })
      }
      onOpenSupportCase={(caseId) => router.push({ pathname: "/parent/support/[caseId]", params: { caseId } })}
      onOpenSupportGrantRequest={(grantRequestId) =>
        router.push({ pathname: "/parent/support/grant-requests/[grantRequestId]", params: { grantRequestId } })
      }
      onOpenPrivacyRequest={(requestId) =>
        router.push({ pathname: "/parent/privacy/[requestId]", params: { requestId } })
      }
    />
  );
}
