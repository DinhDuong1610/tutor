import { useState, type ReactNode } from "react";
import { StyleSheet, Text, View, type TextLayoutEvent, type ViewStyle } from "react-native";
import Svg, { Path } from "react-native-svg";
import { Icon, type IconName } from "./Icon";
import { svgAccessibilityProps } from "./svgAccessibility";
import { colors, fonts, radius, shadows, spacing } from "./theme";

export type WashiNoteSection = {
  label: string;
  value: string;
};

export type WashiFooter = {
  signature?: string;
  avatar?: ReactNode;
  tag?: { label: string; tone?: "success" | "neutral" | "accent" };
};

type Props = {
  title?: string;
  /** Optional header metadata on the right (e.g. "15/11 · Buổi 3" or "Tự khai"). */
  meta?: string;
  /** Optional 14dp icon next to the header title. */
  icon?: IconName;
  /** Ruled notebook quote text with horizontal line under each wrapped line (`onTextLayout`). */
  quote?: string;
  /** Legacy structured sections list (CL05). */
  sections?: readonly WashiNoteSection[];
  emptyMessage?: string;
  /** Legacy plain signature string; or use `footer` for v2 avatar + signature + tag. */
  signature?: string;
  footer?: WashiFooter;
  /** Optional small pill tags below a quote (PH07). */
  tags?: readonly string[];
  style?: ViewStyle;
  /** CL05 uses a plain notebook card without decorative tape over its edge. */
  showTape?: boolean;
};

/**
 * Figma `SIG / WashiNoteCard` (`87:149`, `WashiNoteCard.png`, FK-16): warm `paperNote` (`#FFFBF2`)
 * card with `paperNoteBorder`, translucent orange diagonal-striped washi tape SVG on top, ruled
 * notebook lines under wrapped `quote` text (or `sections` for CL05), and signature/tag footer.
 */
export function WashiNoteCard({
  title,
  meta,
  icon,
  quote,
  sections = [],
  emptyMessage,
  signature,
  footer,
  tags,
  style,
  showTape = true,
}: Props) {
  const [lineBottoms, setLineBottoms] = useState<number[]>([]);

  const handleQuoteLayout = (event: TextLayoutEvent) => {
    const lines = event.nativeEvent.lines;
    if (!lines || lines.length === 0) return;
    setLineBottoms(lines.map((line) => line.y + line.height - 1));
  };

  const resolvedFooter: WashiFooter | null = footer ?? (signature ? { signature } : null);

  return (
    <View style={[styles.wrap, style]}>
      <View style={styles.card}>
        {title || meta ? (
          <View style={styles.headerRow}>
            <View style={styles.titleLeft}>
              {icon ? <Icon name={icon} size={14} color={colors.primary} /> : null}
              {title ? (
                <Text accessibilityRole="header" style={styles.title}>
                  {title}
                </Text>
              ) : null}
            </View>
            {meta ? <Text style={styles.meta}>{meta}</Text> : null}
          </View>
        ) : null}

        {quote !== undefined ? (
          <View style={styles.quoteWrap}>
            {lineBottoms.map((top, index) => (
              <View
                key={index}
                testID={`washi-rule-${index}`}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
                style={[styles.quoteRule, { top }]}
              />
            ))}
            <Text onTextLayout={handleQuoteLayout} style={styles.quote}>
              {quote}
            </Text>
          </View>
        ) : sections.length > 0 ? (
          sections.map((section, index) => (
            <View key={section.label} style={[styles.section, (index > 0 || Boolean(title)) && styles.ruled]}>
              <Text style={styles.sectionLabel}>{section.label}</Text>
              <Text style={styles.sectionValue}>{section.value}</Text>
            </View>
          ))
        ) : emptyMessage ? (
          <Text style={[styles.emptyText, Boolean(title) && styles.ruled]}>{emptyMessage}</Text>
        ) : null}

        {tags && tags.length > 0 ? (
          <View style={styles.tagsRow}>
            {tags.map((tag) => (
              <View key={tag} style={styles.tagChip}>
                <Text style={styles.tagChipText}>{tag}</Text>
              </View>
            ))}
          </View>
        ) : null}

        {resolvedFooter ? (
          <View style={styles.footerRow}>
            <View style={styles.signatureLeft}>
              {resolvedFooter.avatar}
              {resolvedFooter.signature ? <Text style={styles.signature}>{resolvedFooter.signature}</Text> : null}
            </View>
            {resolvedFooter.tag ? (
              <View
                style={[
                  styles.footerTag,
                  resolvedFooter.tag.tone === "accent"
                    ? styles.footerTagAccent
                    : resolvedFooter.tag.tone === "neutral"
                      ? styles.footerTagNeutral
                      : styles.footerTagSuccess,
                ]}
              >
                <Text
                  style={[
                    styles.footerTagText,
                    resolvedFooter.tag.tone === "accent"
                      ? styles.footerTagTextAccent
                      : resolvedFooter.tag.tone === "neutral"
                        ? styles.footerTagTextNeutral
                        : styles.footerTagTextSuccess,
                  ]}
                >
                  {resolvedFooter.tag.label}
                </Text>
              </View>
            ) : null}
          </View>
        ) : null}
      </View>

      {showTape ? (
        <View
          testID="washi-tape"
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.washiTape}
        >
          <Svg width={68} height={16} viewBox="0 0 68 16" {...svgAccessibilityProps()}>
            <Path d="M0 0 H68 V16 H0 Z" fill={colors.accent} fillOpacity={0.38} />
            <Path d="M10 0 L4 16 M22 0 L16 16 M34 0 L28 16 M46 0 L40 16 M58 0 L52 16" stroke={colors.card} strokeOpacity={0.45} strokeWidth={2.2} />
          </Svg>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    paddingTop: 8,
  },
  card: {
    backgroundColor: colors.paperNote,
    borderWidth: 1,
    borderColor: colors.paperNoteBorder,
    borderRadius: radius.lg,
    paddingTop: 18,
    paddingHorizontal: spacing.md,
    paddingBottom: 13,
    gap: 9,
    boxShadow: shadows.paper,
  },
  washiTape: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    width: 68,
    height: 16,
    overflow: "hidden",
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  titleLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flexShrink: 1,
  },
  title: {
    fontFamily: fonts.bold,
    fontSize: 12.5,
    lineHeight: 17.5,
    color: colors.primary,
    flexShrink: 1,
  },
  meta: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
    flexShrink: 0,
  },
  quoteWrap: {
    position: "relative",
  },
  quoteRule: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: colors.rule,
  },
  quote: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 21,
    color: colors.text,
  },
  section: {
    gap: spacing.xs,
  },
  ruled: {
    borderTopWidth: 1,
    borderTopColor: colors.rule,
    paddingTop: spacing.sm,
  },
  sectionLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 11,
    lineHeight: 15.5,
    color: colors.textMuted,
  },
  sectionValue: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 20,
    color: colors.text,
  },
  emptyText: {
    fontFamily: fonts.regular,
    fontSize: 12.5,
    lineHeight: 20,
    color: colors.textMuted,
  },
  tagsRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
  },
  tagChip: {
    backgroundColor: colors.surface,
    borderRadius: radius.xs,
    paddingVertical: 2.5,
    paddingHorizontal: 7,
  },
  tagChipText: {
    fontFamily: fonts.semiBold,
    fontSize: 9.5,
    lineHeight: 13.5,
    color: colors.text,
  },
  footerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingTop: 2,
  },
  signatureLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    flex: 1,
    minWidth: 0,
  },
  signature: {
    fontFamily: fonts.semiBold,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.textMuted,
    flexShrink: 1,
  },
  footerTag: {
    borderRadius: radius.full,
    paddingVertical: 2.5,
    paddingHorizontal: 8,
    flexShrink: 0,
  },
  footerTagSuccess: { backgroundColor: colors.successSoft },
  footerTagAccent: { backgroundColor: colors.accentSoft },
  footerTagNeutral: { backgroundColor: colors.surface },
  footerTagText: { fontFamily: fonts.bold, fontSize: 10.5, lineHeight: 14.5 },
  footerTagTextSuccess: { color: colors.successStrong },
  footerTagTextAccent: { color: colors.primary },
  footerTagTextNeutral: { color: colors.textMuted },
});
