// CL01 Kết thúc lớp, parent side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { EndClassScreen } from "@/features/classes/screens/EndClassScreen";
import { useOpenClassList } from "@/features/classes/useOpenClassList";

export default function ParentEndClassRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/parent/classes"));
  const otherChild = useOpenClassList();
  return (
    <EndClassScreen
      classId={classId}
      role="PARENT"
      onBack={leave}
      onDone={leave}
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
