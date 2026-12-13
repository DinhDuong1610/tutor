// COM02 Danh sách yêu cầu hỗ trợ (Gia sư). Thiết kế: docs/design/ui/screens/COM02.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { SupportListScreen } from "@/features/support/screens/SupportListScreen";
import type { SupportSectionTab } from "@/features/support/labels";

export default function TutorSupportListRoute() {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab: SupportSectionTab = tab === "grants" ? "grants" : "cases";
  return (
    <SupportListScreen
      role="TUTOR"
      initialTab={initialTab}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor/account"))}
      onCreateCase={() => router.push("/tutor/support/new")}
      onOpenCase={(caseId) =>
        router.push({ pathname: "/tutor/support/[caseId]", params: { caseId } })
      }
      onOpenGrantRequest={(grantRequestId) =>
        router.push({
          pathname: "/tutor/support/grant-requests/[grantRequestId]",
          params: { grantRequestId },
        })
      }
    />
  );
}
