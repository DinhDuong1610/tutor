import { useRouter } from "expo-router";
import { TutorClassListScreen } from "@/features/classes/screens/TutorClassListScreen";

export default function TutorClassesRoute() {
  const router = useRouter();
  return (
    <TutorClassListScreen
      onCalendar={() => router.push("/tutor/calendar")}
      onOpenClass={(classId) =>
        router.push({
          pathname: "/tutor/classes/[classId]",
          params: { classId },
        })
      }
    />
  );
}
