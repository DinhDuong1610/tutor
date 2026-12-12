// CL01 Mục tiêu lớp, tutor side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { ClassGoalsScreen } from "@/features/classes/screens/ClassGoalsScreen";

export default function TutorClassGoalsRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  return (
    <ClassGoalsScreen
      classId={classId}
      role="TUTOR"
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/tutor"))}
    />
  );
}
