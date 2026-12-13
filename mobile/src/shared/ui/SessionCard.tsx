import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { colors, minTouchSize, radius, shadows, spacing, typography } from "./theme";

/** Variants of `03` "Thẻ lịch buổi học" that a class shows. An offer's sessions use `ProposedSessionCard` (PH08). */
export type SessionCardVariant = "scheduled" | "past" | "cancelled";

type Props = {
  variant: SessionCardVariant;
  /** The date block: "T4", "18", "Th11". */
  date: { weekday: string; day: string; month: string };
  /** "18:00–19:30", Vietnam time. */
  time: string;
  /** "Buổi 1 trên 8. 90 phút, Toán 8 với Nguyễn Thị Lan". */
  detail: string;
  /** Opens the session's details. */
  onPress?: () => void;
};

// Every variant differs by more than colour (`03`): a word, and the block's fill or the struck time.
const LABELS: Record<SessionCardVariant, { text: string; color: string }> = {
  scheduled: { text: "Đã chốt", color: colors.success },
  past: { text: "Đã qua", color: colors.textMuted },
  cancelled: { text: "Đã hủy", color: colors.textMuted },
};

/** Size of the round notches cut into both sides of the perforation (Figma 118:759). */
const NOTCH = 16;

/**
 * v2 `SessionTicketCard` (Figma 87:18, #278): a two-part paper ticket. The stub on `infoSurface` holds
 * a small tear-off calendar, the time and the status; a perforated line with round notches separates
 * it from the body with the details. A session that has passed or was cancelled has a plain stub and
 * calendar, so it differs by more than colour: the word, the fill and, when cancelled, the struck
 * time (`03`). The calendar band is `primary`, not Figma's `accent`, because it carries white text.
 * Figma's "Xem chi tiết" button is left out: the whole ticket opens the details, as before.
 */
export function SessionCard({ variant, date, time, detail, onPress }: Props) {
  const label = LABELS[variant];
  const live = variant === "scheduled";
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${date.weekday} ${date.day} ${date.month}, ${time}. ${detail}. ${label.text}`}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={[styles.stub, !live && styles.stubPlain]}>
        <View style={[styles.calendar, !live && styles.calendarPlain]}>
          <Text style={[styles.calendarBand, live ? styles.calendarBandLive : styles.calendarBandPlain]}>{date.weekday}</Text>
          <Text style={styles.calendarDay}>{date.day}</Text>
          <Text style={styles.calendarMonth}>{date.month}</Text>
        </View>
        <View style={styles.stubText}>
          <Text style={[styles.time, variant === "past" && styles.muted, variant === "cancelled" && styles.struck]}>{time}</Text>
          <View style={styles.label}>
            <Icon name="event" color={label.color} size={16} />
            <Text style={[styles.labelText, { color: label.color }]}>{label.text}</Text>
          </View>
        </View>
      </View>
      <View style={styles.perforation}>
        <View style={[styles.notch, styles.notchLeft]} />
        <View style={styles.tear} />
        <View style={[styles.notch, styles.notchRight]} />
      </View>
      <Text style={styles.detail}>{detail}</Text>
    </Pressable>
  );
}

/**
 * Figma `SessionCard` Compact Proposed (4:71): a session in an offer that is not booked yet (PH08). Dashed
 * edges and the words "Trong đề nghị, chưa chốt", so it never looks like a scheduled session (`03`).
 */
export function ProposedSessionCard({ date, time }: { date: { weekday: string; day: string }; time: string }) {
  return (
    <View
      accessible
      accessibilityLabel={`${date.weekday} ${date.day}, ${time}. Trong đề nghị, chưa chốt`}
      style={styles.proposed}
    >
      <View style={styles.proposedBlock}>
        <Text style={styles.proposedSmall}>{date.weekday}</Text>
        <Text style={styles.proposedDay}>{date.day}</Text>
      </View>
      <View style={styles.body}>
        <Text style={styles.proposedTime}>{time}</Text>
        <View style={styles.label}>
          <Icon name="schedule" color={colors.primary} size={20} />
          <Text style={[styles.labelText, { color: colors.primary }]}>Trong đề nghị, chưa chốt</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  proposed: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  proposedBlock: {
    alignItems: "center",
    minWidth: 48,
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.primary,
    backgroundColor: colors.background,
  },
  proposedSmall: { ...typography.caption, color: colors.primary },
  proposedDay: { ...typography.heading, color: colors.primary, fontVariant: ["tabular-nums"] },
  proposedTime: { ...typography.heading, color: colors.text, fontVariant: ["tabular-nums"] },
  card: {
    minHeight: minTouchSize,
    overflow: "hidden",
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
    boxShadow: shadows.stackedPaper,
  },
  pressed: { backgroundColor: colors.surface },
  stub: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.sm, backgroundColor: colors.infoSurface },
  stubPlain: { backgroundColor: colors.surface },
  // No fixed height: the calendar grows with the text at 200% (`03`, chữ 200%).
  calendar: { alignSelf: "flex-start", minWidth: 48, overflow: "hidden", borderRadius: radius.md, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.card },
  calendarPlain: { backgroundColor: colors.surface },
  calendarBand: { ...typography.badge, textAlign: "center", paddingVertical: spacing.xs / 2, paddingHorizontal: spacing.xs },
  // onPrimary on primary: 5.37:1.
  calendarBandLive: { backgroundColor: colors.primary, color: colors.onPrimary },
  calendarBandPlain: { backgroundColor: colors.divider, color: colors.text },
  calendarDay: { ...typography.dateNumeral, color: colors.text, textAlign: "center" },
  calendarMonth: { ...typography.caption, color: colors.textMuted, textAlign: "center", paddingBottom: spacing.xs },
  stubText: { flex: 1, gap: spacing.xs },
  time: { ...typography.heading, color: colors.text, fontVariant: ["tabular-nums"] },
  muted: { color: colors.textMuted },
  struck: { color: colors.textMuted, textDecorationLine: "line-through" },
  perforation: { flexDirection: "row", alignItems: "center", height: NOTCH },
  notch: { width: NOTCH, height: NOTCH, borderRadius: radius.full, borderWidth: 1, borderColor: colors.divider, backgroundColor: colors.background },
  notchLeft: { marginLeft: -NOTCH / 2 },
  notchRight: { marginRight: -NOTCH / 2 },
  tear: { flex: 1, marginHorizontal: spacing.sm, borderTopWidth: 1.5, borderStyle: "dashed", borderColor: colors.divider },
  detail: { ...typography.body, color: colors.textMuted, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.md },
  body: { flex: 1, gap: spacing.xs },
  label: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  labelText: { ...typography.label },
});
