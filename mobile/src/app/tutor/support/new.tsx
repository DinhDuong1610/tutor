// COM03 Tạo vụ việc hỗ trợ (Gia sư). Thiết kế: docs/design/ui/screens/COM03.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { CreateSupportCaseScreen } from "@/features/support/screens/CreateSupportCaseScreen";

export default function TutorNewSupportCaseRoute() {
  const router = useRouter();
  const { category, classId } = useLocalSearchParams<{ category?: string; classId?: string }>();
  return (
    <CreateSupportCaseScreen
      role="TUTOR"
      initialCategory={category}
      initialClassId={classId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor/support"))}
      onCreated={(caseId) =>
        router.replace({ pathname: "/tutor/support/[caseId]", params: { caseId } })
      }
    />
  );
}
