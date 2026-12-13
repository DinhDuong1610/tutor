// COM03 Duyệt / thu hồi quyền tạm học liệu (Phụ huynh chủ nguồn). Thiết kế: docs/design/ui/screens/COM03.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { SupportGrantRequestScreen } from "@/features/support/screens/SupportGrantRequestScreen";

export default function ParentSupportGrantRequestRoute() {
  const router = useRouter();
  const { grantRequestId } = useLocalSearchParams<{ grantRequestId: string }>();
  return (
    <SupportGrantRequestScreen
      grantRequestId={grantRequestId}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/parent/support", params: { tab: "grants" } })
      }
    />
  );
}
