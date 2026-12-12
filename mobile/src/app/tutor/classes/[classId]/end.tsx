// CL01 Kết thúc lớp, tutor side.
import { useLocalSearchParams, useRouter } from "expo-router";
import { EndClassScreen } from "@/features/classes/screens/EndClassScreen";

export default function TutorEndClassRoute() {
  const router = useRouter();
  const { classId } = useLocalSearchParams<{ classId: string }>();
  const leave = () => (router.canGoBack() ? router.back() : router.replace("/tutor"));
  return <EndClassScreen classId={classId} role="TUTOR" onBack={leave} onDone={leave} />;
}
