import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius } from "./theme";

export type MaterialRowProps = {
  tone: "success" | "attention" | "number" | "neutral" | "danger";
  title: string;
  description?: string;
  trailing?: string;
  symbol?: string;
  onPress?: () => void;
  disabled?: boolean;
};
export function MaterialRow({
  tone,
  title,
  description,
  trailing,
  symbol,
  onPress,
  disabled = false,
}: MaterialRowProps) {
  const [focused, setFocused] = useState(false);
  const palette = {
    success: [colors.successStrong, colors.onPrimary, "✓"],
    attention: [colors.primary, colors.onPrimary, "!"],
    number: [colors.accentSoft, colors.primary, ""],
    neutral: [colors.field, colors.textMuted, "…"],
    danger: [colors.danger, colors.onPrimary, "×"],
  }[tone];
  const textColor =
    tone === "danger"
      ? colors.danger
      : tone === "attention" || tone === "number"
        ? colors.primary
        : tone === "success"
          ? colors.successStrong
          : colors.textMuted;
  const status = {
    success: "Sẵn sàng",
    attention: "Cần chú ý",
    number: "Mục",
    neutral: "Chưa sẵn sàng",
    danger: "Lỗi",
  }[tone];
  const content = (
    <>
      <View
        style={[
          styles.badge,
          { backgroundColor: palette[0] },
          tone === "neutral" && { borderColor: colors.rule, borderWidth: 1 },
        ]}
      >
        <Text style={[styles.symbol, { color: palette[1] }]}>
          {symbol ?? palette[2]}
        </Text>
      </View>
      <View style={styles.copy}>
        <Text style={[styles.title, disabled && { color: colors.textMuted }]}>
          {title}
        </Text>
        {description ? (
          <Text
            style={[
              styles.description,
              {
                color:
                  tone === "danger" || tone === "attention"
                    ? textColor
                    : colors.textMuted,
              },
            ]}
          >
            {description}
          </Text>
        ) : null}
      </View>
      {trailing ? (
        <Text style={[styles.trailing, { color: textColor }]}>{trailing}</Text>
      ) : null}
    </>
  );
  const label = [title, status, description, trailing]
    .filter(Boolean)
    .join(", ");
  return onPress ? (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.row,
        focused && { borderColor: colors.primary },
        pressed && { backgroundColor: colors.field },
      ]}
    >
      {content}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={label}
      style={styles.row}
    >
      {content}
    </View>
  );
}
const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    borderWidth: 2,
    borderColor: colors.card,
    borderRadius: radius.sm,
  },
  badge: {
    width: 24,
    height: 24,
    borderRadius: radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  symbol: { fontFamily: fonts.extraBold, fontSize: 11, lineHeight: 16 },
  copy: { flex: 1, gap: 2, minWidth: 0 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: colors.text,
  },
  description: { fontFamily: fonts.regular, fontSize: 10.5, lineHeight: 15 },
  trailing: { fontFamily: fonts.bold, fontSize: 11, lineHeight: 16 },
});
