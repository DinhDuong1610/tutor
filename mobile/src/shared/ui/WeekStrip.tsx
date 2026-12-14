import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius, shadows } from "./theme";

export type WeekStripProps = {
  label: string;
  sessionLabel?: string;
  days: { key: string; weekday: string; day: string; hasSession?: boolean }[];
  value: string;
  onChange: (key: string) => void;
  onPrevious?: () => void;
  onNext?: () => void;
};
export function WeekStrip({
  label,
  sessionLabel,
  days,
  value,
  onChange,
  onPrevious,
  onNext,
}: WeekStripProps) {
  const [focused, setFocused] = useState<string>();
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.bar}>
        {[onPrevious, onNext].map((callback, index) => (
          <View
            key={index}
            style={
              index === 0
                ? {
                    flexDirection: "row",
                    alignItems: "center",
                    flex: 1,
                    gap: 8,
                  }
                : undefined
            }
          >
            {index === 1 ? null : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tuần trước"
                disabled={!callback}
                accessibilityState={{ disabled: !callback }}
                hitSlop={12}
                onPress={callback}
                onFocus={() => setFocused("previous")}
                onBlur={() => setFocused(undefined)}
                style={({ pressed }) => [
                  styles.arrow,
                  focused === "previous" && styles.focus,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.arrowText}>‹</Text>
              </Pressable>
            )}
            {index === 0 ? (
              <View style={styles.barTitle}>
                <Text style={styles.title}>{label}</Text>
                {sessionLabel ? (
                  <Text style={styles.badge}>{sessionLabel}</Text>
                ) : null}
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Tuần sau"
                disabled={!callback}
                accessibilityState={{ disabled: !callback }}
                hitSlop={12}
                onPress={callback}
                onFocus={() => setFocused("next")}
                onBlur={() => setFocused(undefined)}
                style={({ pressed }) => [
                  styles.arrow,
                  focused === "next" && styles.focus,
                  pressed && styles.pressed,
                ]}
              >
                <Text style={styles.arrowText}>›</Text>
              </Pressable>
            )}
          </View>
        ))}
      </View>
      <View style={styles.days}>
        {days.map((day) => {
          const selected = day.key === value;
          return (
            <Pressable
              key={day.key}
              accessibilityRole="button"
              accessibilityLabel={`${day.weekday}, ngày ${day.day}${day.hasSession ? ", có buổi học" : ""}`}
              accessibilityState={{ selected }}
              onPress={() => onChange(day.key)}
              onFocus={() => setFocused(day.key)}
              onBlur={() => setFocused(undefined)}
              style={({ pressed }) => [
                styles.day,
                selected && styles.selected,
                focused === day.key && styles.focus,
                pressed && styles.pressed,
              ]}
            >
              <Text
                style={[
                  styles.weekday,
                  selected && styles.selectedWeekday,
                  !selected &&
                    day.hasSession && { color: colors.successStrong },
                ]}
              >
                {day.weekday}
              </Text>
              <View
                style={[
                  styles.date,
                  !selected && day.hasSession && styles.sessionDate,
                ]}
              >
                <Text
                  style={[
                    styles.dateText,
                    selected && { fontSize: 16 },
                    !selected &&
                      day.hasSession && { color: colors.successStrong },
                  ]}
                >
                  {day.day}
                </Text>
              </View>
              {selected ? <View style={styles.underline} /> : null}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: 8 },
  barTitle: {
    flex: 1,
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  title: {
    fontFamily: fonts.extraBold,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
  },
  badge: {
    fontFamily: fonts.bold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.successStrong,
    backgroundColor: colors.successSoft,
    borderRadius: radius.full,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  arrow: {
    width: 24,
    minHeight: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
  },
  arrowText: {
    fontFamily: fonts.bold,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
  },
  days: { flexDirection: "row", gap: 4 },
  day: {
    flex: 1,
    minHeight: 54,
    alignItems: "center",
    borderRadius: radius.field,
    overflow: "hidden",
  },
  selected: {
    borderWidth: 1.5,
    borderColor: colors.accent,
    boxShadow: shadows.paper,
    backgroundColor: colors.card,
  },
  weekday: {
    fontFamily: fonts.semiBold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.textMuted,
    paddingVertical: 2.5,
    textAlign: "center",
    alignSelf: "stretch",
  },
  selectedWeekday: {
    backgroundColor: colors.primary,
    color: colors.onPrimary,
    fontFamily: fonts.bold,
    fontSize: 9.5,
  },
  date: {
    minWidth: 28,
    minHeight: 28,
    justifyContent: "center",
    alignItems: "center",
    borderRadius: radius.full,
  },
  sessionDate: {
    backgroundColor: colors.successSoft,
    borderColor: colors.successBorder,
    borderWidth: 1.2,
  },
  dateText: {
    fontFamily: fonts.extraBold,
    fontSize: 13,
    lineHeight: 23,
    color: colors.text,
  },
  underline: {
    width: 14,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: colors.successAccent,
  },
  focus: { borderColor: colors.primary, borderWidth: 2 },
  pressed: { opacity: 0.7 },
});
