// COM02 Danh sách yêu cầu hỗ trợ (Phụ huynh). Thiết kế: docs/design/ui/screens/COM02.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { SupportListScreen } from "@/features/support/screens/SupportListScreen";
import type { SupportSectionTab } from "@/features/support/labels";

export default function ParentSupportListRoute() {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const initialTab: SupportSectionTab = tab === "grants" ? "grants" : "cases";
  return (
    <SupportListScreen
      role="PARENT"
      initialTab={initialTab}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/parent/account"))}
      onCreateCase={() => router.push("/parent/support/new")}
      onOpenCase={(caseId) =>
        router.push({ pathname: "/parent/support/[caseId]", params: { caseId } })
      }
      onOpenGrantRequest={(grantRequestId) =>
        router.push({
          pathname: "/parent/support/grant-requests/[grantRequestId]",
          params: { grantRequestId },
        })
      }
    />
  );
}
