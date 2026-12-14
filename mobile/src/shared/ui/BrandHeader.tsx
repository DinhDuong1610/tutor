import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { svgAccessibilityProps } from "./svgAccessibility";
import { HeaderBackButton } from "./TopAppBar";
import { colors, fonts, radius, typography } from "./theme";

export type BrandHeaderProps = {
  variant: "editorial" | "bar" | "auth";
  /** Class/offer deep links keep a left back tile; the right slot stays for identity. */
  onBack?: () => void;
  right?: ReactNode;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  tags?: { label: string; tone: "success" | "accent" }[];
  action?: ReactNode;
  /** Editorial frames use 22, 23 or 24dp; auth always uses its 22dp title. */
  titleSize?: 22 | 23 | 24;
};
/** The student/tutor chip is supplied by the screen; this header never changes the active child. */
export function BrandHeader({
  variant,
  onBack,
  right,
  eyebrow,
  title,
  subtitle,
  tags,
  action,
  titleSize = 24,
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
        <View style={styles.brand}>
          {onBack ? <HeaderBackButton onPress={onBack} /> : null}
          <Svg
            width={30}
            height={20}
            viewBox="0 0 36 24"
            fill="none"
            {...svgAccessibilityProps()}
          >
            <Path
              d="M3 19.5C3 10.875 9.75 4.5 18 4.5C26.25 4.5 33 10.875 33 19.5"
              strokeWidth={3.375}
              strokeLinecap="round"
              stroke={colors.accent}
            />
            <Path
              d="M1.5 19.5H34.5"
              strokeWidth={2.625}
              strokeLinecap="round"
              stroke={colors.accent}
            />
            <Path
              d="M9 18.75V11.625M13.5 18.75V7.875M18 18.75V6.375M22.5 18.75V7.875M27 18.75V11.625"
              strokeWidth={1.95}
              strokeLinecap="round"
              stroke={colors.accent}
            />
          </Svg>
          <Text
            style={[
              styles.brandName,
              variant === "auth" && {
                fontFamily: fonts.extraBold,
                fontSize: 17,
                lineHeight: 24,
              },
            ]}
          >
            TutorBridge
          </Text>
        </View>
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
                  variant === "auth"
                    ? typography.authTitle
                    : {
                        fontSize: titleSize,
                        lineHeight: Math.ceil(titleSize * 1.4),
                      },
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
  brand: { flexDirection: "row", alignItems: "center", gap: 8 },
  brandName: {
    fontFamily: fonts.bold,
    fontSize: 18,
    lineHeight: 26,
    letterSpacing: -0.1,
    color: colors.text,
  },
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
