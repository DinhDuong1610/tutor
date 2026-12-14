import type { UseQueryResult } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { StyleSheet, Text, View } from "react-native";
import { sessionWhen } from "@/features/classes/cycle";
import { CLASS_LABELS } from "@/features/classes/labels";
import { LinkButton } from "@/shared/ui/LinkButton";
import { PaperCard } from "@/shared/ui/PaperCard";
import { Notice } from "@/shared/ui/Notice";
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
  compact = false,
}: {
  query: UseQueryResult<{ items: ClassListItem[] }>;
  onOpenClass?: (classId: string) => void;
  compact?: boolean;
}) {
  if (!onOpenClass || isLostAccess(query.error) || !query.data) {
    return null;
  }
  // /me/classes is newest first: the demo's newer ended class used to push L1 below the viewport.
  // Keep the API order within each group while showing current teaching before class history.
  const rank = { ACTIVE: 0, WAITING: 1, ENDED: 2 } as const;
  const items = [...query.data.items].sort((a, b) => rank[a.class.state] - rank[b.class.state]);

  return (
    <View style={styles.section}>
      <SectionHeader title="Lớp đang phụ trách" />
      {query.data.items.length === 0 ? <Notice tone="info" message="Bạn chưa có lớp nào. Lớp sẽ hiện sau khi bạn chấp nhận đề nghị." /> : null}
      <View style={styles.cards}>
        {items.map((item) => {
          const { class: cls, nextSession } = item;
          const label = CLASS_LABELS[cls.state];
          const title = cls.studentDisplayName ? `Toán 8 · ${cls.studentDisplayName}` : "Toán 8";
          const details = <>
            <Text style={styles.muted}>{`${cls.durationMinutes} phút / buổi`}</Text>
            {cls.state !== "ENDED" && nextSession ? <Text style={styles.next}>{`Buổi tới: ${sessionWhen(nextSession)}`}</Text> : null}
          </>;
          const link = <LinkButton title="Xem lớp" align="start" onPress={() => onOpenClass(cls.id)} />;
          return (
            <PaperCard key={cls.id} style={styles.card}>
              {compact ? <>
                <View style={styles.heading}><Text style={styles.title}>{title}</Text>{label ? <StatusLabel {...label} /> : null}</View>
                <View style={styles.details}><View style={styles.detailCopy}>{details}</View>{link}</View>
              </> : <>
                {label ? <StatusLabel {...label} /> : null}
                <Text style={styles.title}>{title}</Text>
                {details}
                {link}
              </>}
            </PaperCard>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  details: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  detailCopy: { flex: 1, minWidth: 0 },
  section: { gap: spacing.xs },
  cards: { gap: spacing.sm },
  card: { gap: spacing.xs },
  title: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.body, color: colors.textMuted },
  next: { ...typography.body, color: colors.text },
});
