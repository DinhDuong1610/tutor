import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, minTouchSize, radius } from "./theme";

export type TimeSlotChipProps = {
  label: string;
  variant: "removable" | "selected" | "tag";
  onRemove?: () => void;
  onPress?: () => void;
  stretch?: boolean;
};
export function TimeSlotChip({
  label,
  variant,
  onRemove,
  onPress,
  stretch,
}: TimeSlotChipProps) {
  const [focused, setFocused] = useState(false);
  const content = (
    <Text
      numberOfLines={1}
      style={[
        styles.label,
        {
          fontSize:
            variant === "tag" ? 9.5 : variant === "selected" ? 10.5 : 11,
        },
      ]}
    >
      {label}
    </Text>
  );
  const style = [
    styles.chip,
    variant === "tag" ? styles.tag : styles.outline,
    stretch && { flex: 1 },
    focused && styles.focus,
  ];
  if (variant === "removable")
    return (
      <View style={style}>
        {content}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Xóa khung ${label}`}
          hitSlop={16}
          style={({ pressed }) => ({
            width: 16,
            minHeight: 16,
            alignItems: "center",
            justifyContent: "center",
            opacity: pressed ? 0.6 : 1,
          })}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          onPress={onRemove}
          disabled={!onRemove}
        >
          <Text style={styles.label}>×</Text>
        </Pressable>
      </View>
    );
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: variant === "selected" }}
      hitSlop={(minTouchSize - 28) / 2}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onPress={onPress}
      style={({ pressed }) => [style, pressed && { opacity: 0.7 }]}
    >
      {content}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={style}
    >
      {content}
    </View>
  );
}
const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
    backgroundColor: colors.successSoft,
    paddingVertical: 5,
    paddingHorizontal: 9,
    borderRadius: radius.sm,
  },
  outline: { borderWidth: 1, borderColor: colors.successBorder },
  tag: { borderRadius: radius.xs, paddingVertical: 3, paddingHorizontal: 7 },
  label: {
    fontFamily: fonts.bold,
    lineHeight: 16,
    color: colors.successStrong,
  },
  focus: { borderWidth: 2, borderColor: colors.primary },
});
