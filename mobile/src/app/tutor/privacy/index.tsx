// COM04 Quyền dữ liệu và yêu cầu xóa (Gia sư). Thiết kế: docs/design/ui/screens/COM04.md
import { useRouter } from "expo-router";
import { PrivacyScreen } from "@/features/privacy/screens/PrivacyScreen";

export default function TutorPrivacyRoute() {
  const router = useRouter();
  return (
    <PrivacyScreen
      role="TUTOR"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor/account"))}
      onOpenRequest={(requestId) =>
        router.push({ pathname: "/tutor/privacy/[requestId]", params: { requestId } })
      }
      onOpenMaterial={(classId, materialVersionId) =>
        router.push({
          pathname: "/tutor/classes/[classId]/materials/[materialVersionId]",
          params: { classId, materialVersionId },
        })
      }
    />
  );
}
