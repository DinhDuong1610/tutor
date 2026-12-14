import type { ComponentProps, ReactNode } from "react";
import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { colors, fonts, minTouchSize, radius } from "./theme";

export type IconTileRowProps = {
  icon?: ComponentProps<typeof Icon>["name"];
  tileTone: "accent" | "success" | "info" | "neutral";
  title: string;
  subtitle?: string;
  meta?: string;
  unread?: boolean;
  trailing?: ReactNode;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};
export function IconTileRow({
  icon,
  tileTone,
  title,
  subtitle,
  meta,
  unread,
  trailing,
  onPress,
  disabled = false,
  accessibilityLabel,
}: IconTileRowProps) {
  const [focused, setFocused] = useState(false);
  const palette = {
    accent: [colors.accentSoft, colors.primary],
    success: [colors.successSoft, colors.successStrong],
    info: [colors.infoSurface, colors.info],
    neutral: [colors.field, colors.textMuted],
  }[tileTone];
  const content = (
    <>
      {icon ? (
        <View style={[styles.tile, { backgroundColor: palette[0] }]}>
          <Icon name={icon} size={18} color={palette[1]} />
        </View>
      ) : null}
      <View style={styles.copy}>
        <View style={styles.titleRow}>
          <Text
            style={[
              styles.title,
              unread === false && {
                fontFamily: fonts.medium,
                color: colors.textMuted,
              },
            ]}
          >
            {title}
          </Text>
          {unread ? <View style={styles.dot} /> : null}
        </View>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {meta ? <Text style={styles.meta}>{meta}</Text> : null}
      {trailing}
    </>
  );
  const label =
    accessibilityLabel ??
    [title, subtitle, meta, unread ? "Chưa đọc" : undefined]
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
        pressed && !disabled && { backgroundColor: colors.field },
        disabled && { opacity: 0.6 },
        focused && styles.focus,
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
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingVertical: 11,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: colors.card,
  },
  tile: {
    width: 35,
    height: 35,
    borderRadius: radius.sm,
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 5 },
  title: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: colors.text,
    flexShrink: 1,
  },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 14,
    color: colors.textMuted,
  },
  dot: {
    width: 7,
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  focus: { borderColor: colors.primary },
});
