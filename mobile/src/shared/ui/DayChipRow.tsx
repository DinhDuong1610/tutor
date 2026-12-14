import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, minTouchSize, radius } from "./theme";

type Day = {
  key: "T2" | "T3" | "T4" | "T5" | "T6" | "T7" | "CN";
  state: "selected" | "available" | "idle" | "disabled";
};
export type DayChipRowProps = {
  days: Day[];
  size: "xs" | "md";
  onToggle?: (key: Day["key"]) => void;
  readOnlyTone?: "card" | "muted";
};
export function DayChipRow({
  days,
  size,
  onToggle,
  readOnlyTone = "card",
}: DayChipRowProps) {
  const [focused, setFocused] = useState<string>();
  const diameter = size === "xs" ? 23 : 34;
  return (
    <View
      style={[styles.row, size === "md" && { justifyContent: "space-between" }]}
    >
      {days.map(({ key, state }) => {
        const selected = state === "selected";
        const label = `${key === "CN" ? "Chủ nhật" : `Thứ ${key.slice(1)}`}, ${{ selected: "đã chọn", available: "có thể chọn", idle: "chưa chọn", disabled: "không khả dụng" }[state]}`;
        const chip = (
          <Text
            style={{
              fontFamily: fonts.bold,
              fontSize: size === "xs" ? 9 : 11,
              lineHeight: size === "xs" ? 13 : 16,
              color: selected
                ? colors.onPrimary
                : state === "available"
                  ? colors.successStrong
                  : colors.textMuted,
            }}
          >
            {key}
          </Text>
        );
        const style = [
          styles.chip,
          {
            width: diameter,
            minHeight: diameter,
            backgroundColor: selected
              ? colors.successStrong
              : state === "available"
                ? colors.successSoft
                : onToggle
                  ? colors.field
                  : readOnlyTone === "muted"
                    ? colors.surface
                    : colors.card,
            borderColor: selected
              ? colors.successStrong
              : state === "available"
                ? colors.successBorder
                : colors.rule,
            opacity: state === "disabled" ? 0.5 : 1,
          },
          focused === key && styles.focus,
        ];
        return onToggle ? (
          <Pressable
            key={key}
            accessibilityRole="checkbox"
            accessibilityLabel={label}
            accessibilityState={{
              checked: selected,
              disabled: state === "disabled",
            }}
            disabled={state === "disabled"}
            hitSlop={(minTouchSize - diameter) / 2}
            onFocus={() => setFocused(key)}
            onBlur={() => setFocused(undefined)}
            onPress={() => onToggle(key)}
            style={({ pressed }) => [
              style,
              pressed && { transform: [{ scale: 0.96 }] },
            ]}
          >
            {chip}
          </Pressable>
        ) : (
          <View
            key={key}
            accessible
            accessibilityRole="text"
            accessibilityLabel={label}
            style={style}
          >
            {chip}
          </View>
        );
      })}
    </View>
  );
}
const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 4, alignItems: "center" },
  chip: {
    borderWidth: 1,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  focus: { borderWidth: 2, borderColor: colors.primary },
});
