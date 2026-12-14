// GS09 Chi tiết đoạn nguồn được trích dẫn trong giáo án (UC11).
// Thiết kế: docs/design/ui/screens/GS09.md
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { combine } from "@/features/classes/api";
import { Button } from "@/shared/ui/Button";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useOptionalSourceSegment, usePlanDraft } from "../api";
import { ACTIVITY_KIND_LABELS } from "../labels";

type Props = {
  planVersionId: string;
  segmentId: string;
  onBack: () => void;
};

export function SourceSegmentDetailScreen({ planVersionId, segmentId, onBack }: Props) {
  const draftQuery = usePlanDraft(planVersionId);
  const segmentQuery = useOptionalSourceSegment(segmentId);

  const ready = draftQuery.data !== undefined && segmentQuery.data !== undefined;
  const combinedData = ready
    ? { draft: draftQuery.data!.data, segmentResult: segmentQuery.data! }
    : undefined;

  const matchingCitation = draftQuery.data?.data.citations.find((c) => c.segmentId === segmentId);

  return (
    <QueryScreen
      title="Chi tiết đoạn nguồn"
      subtitle={matchingCitation?.materialTitle}
      onBack={onBack}
      query={combine([draftQuery, segmentQuery], combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const citation = loaded.draft.citations.find((c) => c.segmentId === segmentId);

        if (loaded.segmentResult.kind === "unavailable") {
          return (
            <ScrollView contentContainerStyle={styles.scroll}>
              {staleNotice}
              <Notice
                tone="warning"
                title="Không còn đọc được đoạn nguồn"
                message="Học liệu chứa đoạn nguồn này đã bị thu hồi hoặc không còn quyền truy cập. Quay lại bài soạn để bỏ nguồn nếu cần."
                action={<Button singleLine variant="secondary" title="Quay lại bài soạn" onPress={onBack} />}
              />
              {citation ? (
                <PaperCard style={styles.card}>
                  <Text style={styles.label}>{citation.materialTitle}</Text>
                  <Text style={styles.caption}>{citation.locator}</Text>
                  <Text style={styles.body}>{citation.excerpt}</Text>
                </PaperCard>
              ) : null}
            </ScrollView>
          );
        }

        const { segment } = loaded.segmentResult;
        const citingOrdinals = new Set(
          loaded.draft.citations
            .filter((c) => c.segmentId === segmentId && c.activityOrdinal !== undefined)
            .map((c) => c.activityOrdinal!),
        );
        const citingActivities = loaded.draft.activities.filter((a) => citingOrdinals.has(a.ordinal));
        return (
          <ScrollView contentContainerStyle={styles.scroll}>
            {staleNotice}
            <PaperCard style={styles.card}>
              {citation ? <Text style={styles.title}>{citation.materialTitle}</Text> : null}
              <Text style={styles.caption}>{`${segment.locator} · Đúng phiên bản đã dẫn`}</Text>
              <StatusLabel
                label={segment.usable ? "Đoạn đang dùng" : "Đã đánh dấu không dùng"}
                tone={segment.usable ? "success" : "neutral"}
                icon={segment.usable ? "check_circle" : "info"}
              />
              <Text style={styles.body}>{segment.text}</Text>
            </PaperCard>
            {citingActivities.length > 0 ? (
              <>
                <SectionHeader title="Hoạt động đang dẫn đoạn này" />
                <PaperCard style={styles.card}>
                  {citingActivities.map((activity, idx) => (
                    <View key={String(activity.ordinal)} style={idx > 0 ? styles.dividerTop : undefined}>
                      <Text style={styles.label}>
                        {`Hoạt động ${activity.ordinal} · ${ACTIVITY_KIND_LABELS[activity.kind]} · ${activity.minutes} phút · dẫn đoạn này`}
                      </Text>
                    </View>
                  ))}
                </PaperCard>
              </>
            ) : null}
            <Button singleLine variant="secondary" title="Quay lại bài soạn" onPress={onBack} />
          </ScrollView>
        );
      }}
    </QueryScreen>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.sm },
  dividerTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, paddingTop: spacing.sm },
  title: { ...typography.heading, color: colors.text },
  label: { ...typography.bodyStrong, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  body: { ...typography.body, color: colors.text },
});
