import { formatDateTime } from "@tutorbridge/shared";
import { Pressable, StyleSheet, Text, View } from "react-native";
import type { Offer } from "@/features/offers/api";
import { remaining, remainingHours, remainingRing, termsLine } from "@/features/offers/status";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { TicketCard } from "@/shared/ui/TicketCard";
import { ProgressRing } from "@/shared/ui/ProgressRing";
import { Button } from "@/shared/ui/Button";
import { colors, minTouchSize, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import type { Task, TaskTarget } from "../derive";

type Chip = { icon: IconName; label: string; color: string; surface: string };

// Every label has a word and an icon, never color alone (`03`, StatusLabel). Text on its surface:
// textMuted on surface 7.2:1, primary on infoSurface 5.85:1, the tone colors on their surfaces as in Notice.
function chipOf(task: Task): Chip {
  switch (task.kind) {
    case "step":
      return { icon: "edit", label: `Bước ${task.step}`, color: colors.textMuted, surface: colors.surface };
    case "waiting":
      return { icon: "schedule", label: "Đang chờ xác minh", color: colors.info, surface: colors.infoSurface };
    case "needsInfo":
      return { icon: "warning", label: "Cần bổ sung", color: colors.warning, surface: colors.warningSurface };
    case "rejected":
      return { icon: "error", label: "Chưa được duyệt", color: colors.danger, surface: colors.dangerSurface };
    case "done":
      return { icon: "check_circle", label: "Xong", color: colors.success, surface: colors.successSurface };
  }
}

/**
 * A card of "Việc cần làm" (GS01): label, title, detail and a text action. v2 "Xưởng hình giấy" (Figma
 * 90:580, #278): a paper card; a finished step stays on the plain surface.
 */
export function TaskCard({ task, onOpen }: { task: Task; onOpen: (target: TaskTarget) => void }) {
  const chip = chipOf(task);
  const done = task.kind === "done";
  return (
    <View style={[styles.card, done && styles.doneCard]}>
      <View style={[styles.chip, { backgroundColor: chip.surface }]}>
        <Icon name={chip.icon} color={chip.color} size={16} />
        <Text style={[styles.chipText, { color: chip.color }]}>{chip.label}</Text>
      </View>
      <Text style={styles.title}>{task.title}</Text>
      {task.kind === "step" || task.kind === "waiting" ? <Text style={styles.body}>{task.body}</Text> : null}
      {task.kind === "needsInfo" || task.kind === "rejected" ? (
        // The verifier's reason, verbatim (OP-23).
        <Text style={styles.body}>{`Lý do: ${task.reason}`}</Text>
      ) : null}
      {"action" in task ? <TextAction title={task.action} onPress={() => onOpen(task.target)} /> : null}
    </View>
  );
}

/**
 * A received offer waiting for the tutor, first in "Việc cần làm" (GS01 frame "Đang nhận lớp", Đính, #14 Q2,
 * 01/12/2026). No student name: an offer carries none before the class (OP-25).
 */
export function OfferTaskCard({ offer, now, onOpen }: { offer: Offer; now: Date; onOpen: (offerId: string) => void }) {
  const hours = remainingHours(offer.expiresAt, now);
  return (
    <TicketCard tone="accent" emphasized stub={<View style={styles.offerRow}>
      <ProgressRing size={40} progress={hours / 48} label={remainingRing(offer.expiresAt, now)} tone="accent" accessibilityLabel={`${remaining(offer.expiresAt, now)} trả lời`} />
      <View style={styles.offerCopy}>
      <Text style={styles.title}>Đề nghị nhận lớp mới, Toán 8 đại số</Text>
      <Text style={styles.body}>{`${termsLine(offer)}. Hết hạn lúc ${formatDateTime(offer.expiresAt)} (${remaining(offer.expiresAt, now)}).`}</Text>
      </View>
    </View>} body={<Button singleLine title="Xem & Trả lời đề nghị ›" onPress={() => onOpen(offer.id)} />} />
  );
}

/** GS01 frame "Chưa có lớp": nothing to do and no offer waiting. */
export function NoTaskCard() {
  return (
    <View style={styles.card}>
      <View style={[styles.chip, { backgroundColor: colors.successSurface }]}>
        <Icon name="check_circle" color={colors.success} size={16} />
        <Text style={[styles.chipText, { color: colors.success }]}>Không có việc chờ</Text>
      </View>
      <Text style={styles.title}>Chưa có đề nghị mới</Text>
      <Text style={styles.body}>Đề nghị từ phụ huynh sẽ hiện ở đây và trong Thông báo.</Text>
    </View>
  );
}

function TextAction({ title, onPress }: { title: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => [styles.action, pressed && styles.actionPressed]}
    >
      <Text style={styles.actionText}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  offerRow: { flexDirection: "row", alignItems: "center", gap: 11 },
  offerCopy: { flex: 1, gap: 4 },
  card: {
    gap: spacing.xs,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
    boxShadow: shadows.paper,
  },
  doneCard: { backgroundColor: colors.surface, boxShadow: "none" },
  chip: { flexDirection: "row", alignItems: "center", gap: spacing.xs, alignSelf: "flex-start", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs, borderRadius: radius.full },
  chipText: { ...typography.caption, flexShrink: 1 },
  title: { ...typography.cardTitle, color: colors.text },
  body: { ...typography.meta, color: colors.textMuted },
  // A text button as in the frames; the pressable area stays at least 48 tall (minTouchSize).
  action: { alignSelf: "flex-start", minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", borderRadius: radius.sm, marginLeft: -spacing.xs, paddingHorizontal: spacing.xs },
  actionPressed: { backgroundColor: colors.accentSurface },
  actionText: { ...typography.label, color: colors.primary },
});
