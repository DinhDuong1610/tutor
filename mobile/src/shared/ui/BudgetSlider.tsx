import { useState } from "react";
import { Platform, StyleSheet, Text, View } from "react-native";
import type { ViewProps } from "react-native";
import { colors, fonts, minTouchSize, radius } from "./theme";

export type BudgetSliderProps = {
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  unitLabel: string;
  aside?: string;
  ticks: { label: string; emphasized?: boolean }[];
};
export function BudgetSlider({
  value,
  min,
  max,
  step,
  onChange,
  unitLabel,
  aside,
  ticks,
}: BudgetSliderProps) {
  const [width, setWidth] = useState(0);
  const [focused, setFocused] = useState(false);
  const clamp = (next: number) =>
    Math.max(min, Math.min(max, min + Math.round((next - min) / step) * step));
  const change = (next: number) => {
    const clamped = clamp(next);
    if (clamped !== value) onChange(clamped);
  };
  const range = Math.max(0, max - min);
  const ratio = range ? (Math.max(min, Math.min(max, value)) - min) / range : 0;
  const changeAt = (locationX: number) => {
    if (width > 18)
      change(
        min + Math.max(0, Math.min(1, (locationX - 9) / (width - 18))) * range,
      );
  };
  // RN Web forwards DOM keyboard events; native uses accessibilityActions.
  const keyboardProps =
    Platform.OS === "web"
      ? ({
          tabIndex: 0,
          onKeyDown: (event: { key: string; preventDefault: () => void }) => {
            const next =
              event.key === "Home"
                ? min
                : event.key === "End"
                  ? max
                  : ["ArrowRight", "ArrowUp"].includes(event.key)
                    ? value + step
                    : ["ArrowLeft", "ArrowDown"].includes(event.key)
                      ? value - step
                      : undefined;
            if (next !== undefined) {
              event.preventDefault();
              change(next);
            }
          },
        } as unknown as ViewProps)
      : {};
  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.priceRow}>
          <Text style={styles.price}>{value.toLocaleString("vi-VN")} ₫</Text>
          <Text style={styles.unit}>{unitLabel}</Text>
        </View>
        {aside ? <Text style={styles.aside}>{aside}</Text> : null}
      </View>
      <View
        {...keyboardProps}
        hitSlop={(minTouchSize - 18) / 2}
        onStartShouldSetResponder={() => range > 0}
        onResponderGrant={(event) => changeAt(event.nativeEvent.locationX)}
        onResponderMove={(event) => changeAt(event.nativeEvent.locationX)}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Ngân sách mỗi buổi"
        accessibilityValue={{
          min,
          max,
          now: value,
          text:
            value % 1000 === 0
              ? `${value / 1000} nghìn đồng mỗi buổi`
              : `${value.toLocaleString("vi-VN")} đồng mỗi buổi`,
        }}
        accessibilityActions={[{ name: "increment" }, { name: "decrement" }]}
        onAccessibilityAction={({ nativeEvent }) => {
          if (nativeEvent.actionName === "increment") change(value + step);
          if (nativeEvent.actionName === "decrement") change(value - step);
        }}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={[styles.touch, focused && { borderColor: colors.primary }]}
      >
        <View pointerEvents="none" style={styles.track}>
          <View style={[styles.fill, { width: `${ratio * 100}%` }]} />
        </View>
        <View
          pointerEvents="none"
          style={[styles.thumb, { left: Math.max(0, width - 18) * ratio }]}
        />
      </View>
      <View style={styles.row}>
        {ticks.map((tick, index) => (
          <Text
            key={index}
            style={[
              styles.tick,
              tick.emphasized && {
                fontFamily: fonts.bold,
                color: colors.primary,
              },
            ]}
          >
            {tick.label}
          </Text>
        ))}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  card: { gap: 8 },
  row: {
    flexDirection: "row",
    alignItems: "flex-end",
    justifyContent: "space-between",
    gap: 4,
  },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: 4,
    flexWrap: "wrap",
    flexShrink: 1,
  },
  price: {
    fontFamily: fonts.extraBold,
    fontSize: 18,
    lineHeight: 26,
    color: colors.primary,
  },
  unit: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
  },
  aside: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.successStrong,
  },
  touch: {
    height: 18,
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.background,
    borderRadius: radius.xs,
  },
  track: {
    height: 5,
    marginHorizontal: 9,
    backgroundColor: colors.rule,
    borderRadius: 3,
  },
  fill: { height: 5, backgroundColor: colors.accent, borderRadius: 3 },
  thumb: {
    position: "absolute",
    width: 18,
    height: 18,
    borderRadius: radius.full,
    borderWidth: 2.5,
    borderColor: colors.accent,
    backgroundColor: colors.card,
  },
  tick: {
    fontFamily: fonts.medium,
    fontSize: 9.5,
    lineHeight: 14,
    color: colors.textMuted,
  },
});
