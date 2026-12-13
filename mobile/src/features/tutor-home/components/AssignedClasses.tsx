import type { UseQueryResult } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { StyleSheet, Text, View } from "react-native";
import { sessionWhen } from "@/features/classes/cycle";
import { CLASS_LABELS } from "@/features/classes/labels";
import { LinkButton } from "@/shared/ui/LinkButton";
import { PaperCard } from "@/shared/ui/PaperCard";
import { isLostAccess } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { colors, spacing, typography } from "@/shared/ui/theme";

type ClassListItem = components["schemas"]["ClassListItem"];

/**
 * Block "Lớp đang phụ trách" on GS01: keeps CL01 reachable even when a class has no upcoming
 * session or has already ended (#205), reusing the shared useAllClasses query without extra reads.
 */
export function AssignedClasses({
  query,
  onOpenClass,
}: {
  query: UseQueryResult<{ items: ClassListItem[] }>;
  onOpenClass?: (classId: string) => void;
}) {
  if (!onOpenClass || isLostAccess(query.error) || !query.data || query.data.items.length === 0) {
    return null;
  }

  return (
    <View style={styles.section}>
      <SectionHeader title="Lớp đang phụ trách" />
      <View style={styles.cards}>
        {query.data.items.map((item) => {
          const { class: cls, nextSession } = item;
          const label = CLASS_LABELS[cls.state];
          const title = cls.studentDisplayName ? `Toán 8 · ${cls.studentDisplayName}` : "Toán 8";
          return (
            <PaperCard key={cls.id} style={styles.card}>
              {label ? <StatusLabel {...label} /> : null}
              <Text style={styles.title}>{title}</Text>
              <Text style={styles.muted}>{`${cls.durationMinutes} phút / buổi`}</Text>
              {cls.state !== "ENDED" && nextSession ? (
                <Text style={styles.next}>{`Buổi tới: ${sessionWhen(nextSession)}`}</Text>
              ) : null}
              <LinkButton title="Xem lớp" align="start" onPress={() => onOpenClass(cls.id)} />
            </PaperCard>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { gap: spacing.xs },
  cards: { gap: spacing.sm },
  card: { gap: spacing.xs },
  title: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
  next: { ...typography.body, color: colors.text },
});
