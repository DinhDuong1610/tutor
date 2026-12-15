// COM04 Quyền dữ liệu và yêu cầu xóa (Phụ huynh). Thiết kế: docs/design/ui/screens/COM04.md
import { useRouter } from "expo-router";
import { PrivacyScreen } from "@/features/privacy/screens/PrivacyScreen";

export default function ParentPrivacyRoute() {
  const router = useRouter();
  return (
    <PrivacyScreen
      role="PARENT"
      onSupport={() => router.push({ pathname: "/parent/support/new", params: { category: "PRIVACY" } })}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/parent/account"))}
      onOpenRequest={(requestId) =>
        router.push({ pathname: "/parent/privacy/[requestId]", params: { requestId } })
      }
    />
  );
}
