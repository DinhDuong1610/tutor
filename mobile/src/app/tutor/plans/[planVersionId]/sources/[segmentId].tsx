// GS09 Chi tiết đoạn nguồn trích dẫn. The role area's layout requires a TUTOR session.
import { useLocalSearchParams, useRouter } from "expo-router";
import { SourceSegmentDetailScreen } from "@/features/planning/screens/SourceSegmentDetailScreen";

export default function TutorPlanSourceSegmentRoute() {
  const router = useRouter();
  const { planVersionId, segmentId } = useLocalSearchParams<{ planVersionId: string; segmentId: string }>();

  return (
    <SourceSegmentDetailScreen
      planVersionId={planVersionId}
      segmentId={segmentId}
      onBack={() =>
        router.canGoBack()
          ? router.back()
          : router.replace({ pathname: "/tutor/plans/[planVersionId]/draft", params: { planVersionId } })
      }
    />
  );
}
