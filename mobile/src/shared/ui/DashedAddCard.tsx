import { useState } from "react";
import { Pressable, StyleSheet, Text } from "react-native";
import { colors, fonts, radius } from "./theme";

export type DashedAddCardProps = {
  label: string;
  size: "lg" | "sm";
  onPress: () => void;
  disabled?: boolean;
};
export function DashedAddCard({
  label,
  size,
  onPress,
  disabled = false,
}: DashedAddCardProps) {
  const [focused, setFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      hitSlop={size === "sm" ? { top: 9, bottom: 9 } : { top: 2, bottom: 2 }}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.card,
        {
          minHeight: size === "lg" ? 44 : 30,
          backgroundColor: pressed
            ? colors.accentSoft
            : size === "lg"
              ? colors.warnSoft
              : colors.field,
          borderColor: disabled
            ? colors.rule
            : size === "lg"
              ? colors.accent
              : colors.cardBorder,
          borderWidth: size === "lg" ? 1.2 : 1,
          borderRadius: size === "lg" ? radius.button : radius.sm,
          paddingVertical: size === "lg" ? 12 : 6,
        },
        focused && styles.focus,
      ]}
    >
      <Text
        style={{
          fontFamily: size === "lg" ? fonts.extraBold : fonts.bold,
          fontSize: size === "lg" ? 12.5 : 11,
          lineHeight: size === "lg" ? 18 : 16,
          color: disabled ? colors.textMuted : colors.primary,
          textAlign: "center",
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
const styles = StyleSheet.create({
  card: {
    borderStyle: "dashed",
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 9,
  },
  focus: { borderStyle: "solid", borderWidth: 2, borderColor: colors.primary },
});
