// COM03 Theo dõi và phản hồi vụ việc hỗ trợ (Gia sư). Thiết kế: docs/design/ui/screens/COM03.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { SupportCaseDetailScreen } from "@/features/support/screens/SupportCaseDetailScreen";

export default function TutorSupportCaseDetailRoute() {
  const router = useRouter();
  const { caseId } = useLocalSearchParams<{ caseId: string }>();
  return (
    <SupportCaseDetailScreen
      caseId={caseId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor/support"))}
      onOpenGrantRequest={(grantRequestId) =>
        router.push({
          pathname: "/tutor/support/grant-requests/[grantRequestId]",
          params: { grantRequestId },
        })
      }
    />
  );
}
