// COM04 Chi tiết theo dõi yêu cầu xóa dữ liệu (Gia sư). Thiết kế: docs/design/ui/screens/COM04.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { PrivacyRequestDetailScreen } from "@/features/privacy/screens/PrivacyRequestDetailScreen";

export default function TutorPrivacyRequestDetailRoute() {
  const router = useRouter();
  const { requestId } = useLocalSearchParams<{ requestId: string }>();
  return (
    <PrivacyRequestDetailScreen
      requestId={requestId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor/privacy"))}
    />
  );
}
