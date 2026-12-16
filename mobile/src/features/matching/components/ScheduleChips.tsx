import { StyleSheet, Text, View } from "react-native";
import { formatTime } from "@tutorbridge/shared";
import { weekdayOf, vietnamDate } from "@/features/calendar/weekly";
import { DayChipRow } from "@/shared/ui/DayChipRow";
import { colors, radius, spacing, typography } from "@/shared/ui/theme";
import type { Window } from "../text";

const DAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"] as const;

/** Read-only: the offer must retain every session of the matching run. */
export function ScheduleChips({ windows }: { windows: readonly Window[] }) {
  const slots = new Map<string, { day: number; time: string }>();
  for (const window of windows) {
    const day = weekdayOf(vietnamDate(new Date(window.start)));
    const time = `${formatTime(window.start)}–${formatTime(window.end)}`;
    slots.set(`${day}-${time}`, { day, time });
  }
  return <View style={styles.content}>
    <DayChipRow size="md" days={DAYS.map((key, day) => ({ key, state: [...slots.values()].some((slot) => slot.day === day) ? "selected" : "idle" }))} />
    <View style={styles.times}>{[...slots.entries()].sort((a, b) => a[1].day - b[1].day).map(([key, slot]) => <Text key={key} style={styles.time}>{`${DAYS[slot.day]} · ${slot.time}`}</Text>)}</View>
  </View>;
}
const styles = StyleSheet.create({
  content: { gap: spacing.sm },
  times: { flexDirection: "row", flexWrap: "wrap", gap: spacing.xs },
  time: { ...typography.caption, color: colors.successStrong, backgroundColor: colors.successSoft, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs },
});
