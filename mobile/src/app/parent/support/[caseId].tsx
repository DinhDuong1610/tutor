// COM03 Theo dõi và phản hồi vụ việc hỗ trợ (Phụ huynh). Thiết kế: docs/design/ui/screens/COM03.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { SupportCaseDetailScreen } from "@/features/support/screens/SupportCaseDetailScreen";

export default function ParentSupportCaseDetailRoute() {
  const router = useRouter();
  const { caseId } = useLocalSearchParams<{ caseId: string }>();
  return (
    <SupportCaseDetailScreen
      caseId={caseId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/parent/support"))}
      onOpenGrantRequest={(grantRequestId) =>
        router.push({
          pathname: "/parent/support/grant-requests/[grantRequestId]",
          params: { grantRequestId },
        })
      }
    />
  );
}
