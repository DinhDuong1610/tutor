import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

export type StepperProps = {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
};
export function Stepper({
  value,
  min,
  max,
  onChange,
  label,
  hint,
  disabled = false,
}: StepperProps) {
  const [focused, setFocused] = useState<string>();
  const change = (delta: number) => {
    if (disabled) return;
    const next = Math.max(min, Math.min(max, value + delta));
    if (next !== value) onChange(next);
  };
  return (
    <View style={styles.frame}>
      {[-1, 0, 1].map((delta) =>
        delta === 0 ? (
          <View
            key={delta}
            accessible
            accessibilityRole="adjustable"
            accessibilityLabel={label}
            accessibilityState={{ disabled }}
            accessibilityValue={{ min, max, now: value }}
            accessibilityActions={
              disabled ? [] : [{ name: "increment" }, { name: "decrement" }]
            }
            onAccessibilityAction={({ nativeEvent }) => {
              if (disabled) return;
              if (nativeEvent.actionName === "increment") change(1);
              if (nativeEvent.actionName === "decrement") change(-1);
            }}
            style={styles.center}
          >
            <Text style={styles.value}>{label}</Text>
            {hint ? <Text style={styles.hint}>{hint}</Text> : null}
          </View>
        ) : (
          <Pressable
            key={delta}
            accessibilityRole="button"
            accessibilityLabel={delta < 0 ? "Giảm" : "Tăng"}
            accessibilityState={{
              disabled: disabled || (delta < 0 ? value <= min : value >= max),
            }}
            disabled={disabled || (delta < 0 ? value <= min : value >= max)}
            hitSlop={12}
            onFocus={() => setFocused(String(delta))}
            onBlur={() => setFocused(undefined)}
            onPress={() => change(delta)}
            style={({ pressed }) => [
              styles.button,
              (disabled || (delta < 0 ? value <= min : value >= max)) && {
                backgroundColor: colors.field,
              },
              focused === String(delta) && {
                borderColor: colors.primary,
                borderWidth: 2,
              },
              pressed && !disabled && { backgroundColor: colors.surface },
            ]}
          >
            <Text
              style={{
                fontFamily: fonts.bold,
                fontSize: 13,
                lineHeight: 19,
                color:
                  disabled || (delta < 0 ? value <= min : value >= max)
                    ? colors.textMuted
                    : delta > 0
                      ? colors.primary
                      : colors.text,
              }}
            >
              {delta < 0 ? "−" : "+"}
            </Text>
          </Pressable>
        ),
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  frame: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexShrink: 1,
    paddingVertical: 7,
    paddingHorizontal: 8,
    backgroundColor: colors.field,
    borderColor: colors.rule,
    borderWidth: 1,
    borderRadius: radius.field,
  },
  button: {
    width: 24,
    minHeight: 24,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.xs,
  },
  center: { alignItems: "center", flexShrink: 1 },
  value: {
    fontFamily: fonts.extraBold,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.text,
  },
  hint: {
    fontFamily: fonts.medium,
    fontSize: 9,
    lineHeight: 13,
    color: colors.successStrong,
  },
});
