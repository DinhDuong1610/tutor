// CL01 Mục tiêu lớp, parent side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ClassGoalsScreen } from "@/features/classes/screens/ClassGoalsScreen";
import { useOpenClassList } from "@/features/classes/useOpenClassList";

export default function ParentClassGoalsRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/parent/classes"));
  const otherChild = useOpenClassList();
  return (
    <ClassGoalsScreen
      classId={classId}
      role="PARENT"
      onBack={leave}
      onOtherChild={otherChild}
      onManageStudents={() => router.push("/parent/account/students")}
    />
  );
}
