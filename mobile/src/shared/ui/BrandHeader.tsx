import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { BrandMark } from "./BrandMark";
import { colors, fonts, radius, typography } from "./theme";

export type BrandHeaderProps = {
  variant: "editorial" | "bar" | "auth";
  right?: ReactNode;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  tags?: { label: string; tone: "success" | "accent" }[];
  action?: ReactNode;
};
/** The student/tutor chip is supplied by the screen; this header never changes the active child. */
export function BrandHeader({
  variant,
  right,
  eyebrow,
  title,
  subtitle,
  tags,
  action,
}: BrandHeaderProps) {
  return (
    <View
      style={[
        styles.frame,
        variant === "bar" && styles.bar,
        variant === "auth" && styles.auth,
      ]}
    >
      <View style={styles.logoRow}>
        <BrandMark />
        {right}
      </View>
      {variant !== "bar" && (title || eyebrow || subtitle || action) ? (
        <View style={styles.titleRow}>
          <View style={styles.copy}>
            {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
            {title ? (
              <Text
                accessibilityRole="header"
                style={[
                  styles.title,
                  variant === "auth" && typography.authTitle,
                ]}
              >
                {title}
              </Text>
            ) : null}
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>
          {action ? <View style={{ flexShrink: 0 }}>{action}</View> : null}
        </View>
      ) : null}
      {variant !== "bar" && tags?.length ? (
        <View style={styles.tags}>
          {tags.map((tag, index) => (
            <Text
              key={index}
              style={[
                styles.tag,
                {
                  color:
                    tag.tone === "success"
                      ? colors.successStrong
                      : colors.primary,
                  backgroundColor:
                    tag.tone === "success"
                      ? colors.successSoft
                      : colors.accentSoft,
                },
              ]}
            >
              {tag.label}
            </Text>
          ))}
        </View>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  frame: {
    backgroundColor: colors.background,
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 4,
    gap: 10,
  },
  bar: { backgroundColor: colors.brandBar, paddingTop: 12, paddingBottom: 10 },
  auth: {
    backgroundColor: colors.brandBar,
    padding: 18,
    borderBottomLeftRadius: radius.hero,
    borderBottomRightRadius: radius.hero,
  },
  logoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
  },
  titleRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  copy: { flex: 1, minWidth: 0, gap: 2 },
  eyebrow: {
    fontFamily: fonts.semiBold,
    fontSize: 11,
    lineHeight: 16,
    color: colors.primary,
  },
  title: { ...typography.screenTitle, color: colors.text },
  subtitle: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.textMuted,
  },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  tag: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    lineHeight: 15,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: radius.xs,
  },
});
