// COM03 Tạo vụ việc hỗ trợ (Phụ huynh). Thiết kế: docs/design/ui/screens/COM03.md
import { useLocalSearchParams, useRouter } from "expo-router";
import { CreateSupportCaseScreen } from "@/features/support/screens/CreateSupportCaseScreen";

export default function ParentNewSupportCaseRoute() {
  const router = useRouter();
  const { category, classId } = useLocalSearchParams<{ category?: string; classId?: string }>();
  return (
    <CreateSupportCaseScreen
      role="PARENT"
      initialCategory={category}
      initialClassId={classId}
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/parent/support"))}
      onCreated={(caseId) =>
        router.replace({ pathname: "/parent/support/[caseId]", params: { caseId } })
      }
    />
  );
}
