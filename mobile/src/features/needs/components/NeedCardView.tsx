import { Pressable, StyleSheet, Text, View } from "react-native";
import type { IconName } from "@/shared/ui/Icon";
import { StatusLabel, type StatusTone } from "@/shared/ui/StatusLabel";
import { Button } from "@/shared/ui/Button";
import { TicketCard } from "@/shared/ui/TicketCard";
import { DayChipRow } from "@/shared/ui/DayChipRow";
import { addDays, type WeekPattern } from "@/features/calendar/weekly";
import { weekText } from "../review";
import { formatDate, formatVnd } from "@tutorbridge/shared";
import { colors, minTouchSize, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import type { Need, NeedAction, NeedCard } from "../summary";

// `03` "Nhãn trạng thái theo hợp đồng": Nháp and Đã đóng neutral, Đã xác nhận info. Icons as in PH03 Figma.
const LABELS: Record<Need["status"], { label: string; tone: StatusTone; icon: IconName }> = {
  DRAFT: { label: "Nháp", tone: "neutral", icon: "edit" },
  CONFIRMED: { label: "Đã xác nhận", tone: "info", icon: "schedule" },
  CLOSED: { label: "Đã đóng", tone: "neutral", icon: "edit" },
};

/**
 * A need's card, as PH03 lists them and PH01 shows a draft under "Việc đang chờ". v2 (Figma 142:1115,
 * 142:1150, #278): a paper card; a closed need stays on the plain surface, for reference only.
 */
export function NeedCardView({ card, onAction, draft, week, pending = 0 }: { card: NeedCard; onAction: (action: NeedAction) => void; draft?: Need["draft"]; week?: WeekPattern; pending?: number }) {
  if (card.status === "CONFIRMED" && draft) {
    return <TicketCard tone="info" stub={<>
      <StatusLabel {...LABELS.CONFIRMED} />
      {draft.cycleStartDate ? <Text style={styles.body}>{`${formatDate(draft.cycleStartDate)} – ${formatDate(addDays(draft.cycleStartDate, 27))}`}</Text> : null}
      <Text style={styles.title}>{card.title}</Text>
      <View style={styles.specs}>
        <Spec label="Nhịp học" value={draft.frequencyPer7Days ? `${draft.frequencyPer7Days} buổi/tuần` : "Chưa có"} />
        <Spec label="Thời lượng" value={draft.durationMinutes ? `${draft.durationMinutes} phút` : "Chưa có"} />
        <Spec label="Ngân sách" value={draft.budgetVndSession ? formatVnd(draft.budgetVndSession) : "Chưa có"} />
      </View>
      {week ? <><DayChipRow size="xs" days={(["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const).map((key, day) => ({key, state: week[day].length ? "selected" : "idle"}))} /><Text style={styles.body}>{weekText(week)}</Text></> : null}
    </>} body={<View style={styles.actions}>{card.actions.map((action) => <Button key={action.kind} size="md" style={{flex: 1}} variant={action.kind === "matches" ? "primary" : "secondary"} title={action.kind === "offers" && pending > 0 ? `Xem đề nghị (${pending})` : action.title} onPress={() => onAction(action)} />)}</View>} />;
  }
  if (card.status === "CLOSED") {
    return <View style={[styles.card, styles.closedCard]}>
      <View style={styles.historyHeading}><Text style={[styles.title, {flex: 1}]} numberOfLines={2}>{card.title}</Text><StatusLabel label={card.actions.some((action) => action.kind === "class") ? "Đã chốt" : "Đã đóng"} tone="info" icon="check_circle" /></View>
      <Text style={styles.specLabel}>{card.body}</Text>
      {card.actions.map((action) => <TextAction key={action.kind} title={action.title} onPress={() => onAction(action)} />)}
    </View>;
  }
  return (
    <View style={styles.card}>
      <StatusLabel {...LABELS[card.status]} />
      <Text style={styles.title} numberOfLines={2}>{card.title}</Text>
      <Text style={styles.body}>{card.body}</Text>
      {card.actions.map((action) => (
        <TextAction key={action.kind} title={action.title} onPress={() => onAction(action)} />
      ))}
    </View>
  );
}

function Spec({ label, value }: {label: string; value: string}) {
  return <View style={styles.spec}><Text style={styles.specLabel}>{label}</Text><Text style={styles.specValue}>{value}</Text></View>;
}

export function TextAction({ title, onPress, disabled = false }: { title: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
    >
      <Text style={styles.actionText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  historyHeading: {flexDirection: "row", alignItems: "center", gap: spacing.sm},
  specs: { flexDirection: "row", backgroundColor: colors.card, borderRadius: radius.md, paddingVertical: 7 },
  spec: { flex: 1, alignItems: "center", paddingHorizontal: 4, borderRightWidth: 1, borderRightColor: colors.rule },
  specLabel: { ...typography.meta, color: colors.textMuted },
  specValue: { ...typography.buttonSm, color: colors.text },
  actions: {flexDirection: "row", gap: 10},
  card: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
    boxShadow: shadows.paper,
  },
  // A closed need is for reference only; the frame sets it on the surface colour.
  closedCard: { backgroundColor: colors.card, boxShadow: "none", borderRadius: radius.sm, paddingVertical: spacing.sm, gap: 2 },
  title: { ...typography.bodyStrong, color: colors.text },
  body: { ...typography.body, color: colors.textMuted },
  // A text button as in the frames; the pressable area stays at least 48 tall (minTouchSize).
  action: { alignSelf: "flex-start", minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", borderRadius: radius.sm, marginLeft: -spacing.xs, paddingHorizontal: spacing.xs },
  actionPressed: { backgroundColor: colors.accentSurface },
  actionText: { ...typography.label, color: colors.primary },
});
