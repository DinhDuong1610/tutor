import { StyleSheet, Text, View, type ViewStyle } from "react-native";
import { paperCardStyle } from "./PaperCard";
import { colors, radius, spacing, typography } from "./theme";

export type WashiNoteSection = {
  label: string;
  value: string;
};

type Props = {
  title?: string;
  sections: readonly WashiNoteSection[];
  emptyMessage?: string;
  signature?: string;
  style?: ViewStyle;
};

/**
 * Figma `WashiNoteCard` (#4 in `03-thanh-phan.md`, used in CL05): a white paper note pinned with a
 * decorative warm washi strip on top, horizontal divider rules between sections, and a tutor signature.
 * The tape is purely decorative; meaning lives in the text, which wraps freely up to 200% font scale.
 */
export function WashiNoteCard({ title, sections, emptyMessage, signature, style }: Props) {
  return (
    <View style={[styles.wrap, style]}>
      <View style={[paperCardStyle, styles.card]}>
        {title ? (
          <Text accessibilityRole="header" style={styles.title}>
            {title}
          </Text>
        ) : null}
        {sections.length > 0 ? (
          sections.map((section, index) => (
            <View
              key={section.label}
              style={[
                styles.section,
                (index > 0 || Boolean(title)) && styles.ruled,
              ]}
            >
              <Text style={styles.sectionLabel}>{section.label}</Text>
              <Text style={styles.sectionValue}>{section.value}</Text>
            </View>
          ))
        ) : emptyMessage ? (
          <Text style={[styles.emptyText, Boolean(title) && styles.ruled]}>{emptyMessage}</Text>
        ) : null}
        {signature ? (
          <View style={styles.signatureWrap}>
            <Text style={styles.signature}>{signature}</Text>
          </View>
        ) : null}
      </View>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.washiTape}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: "relative",
    paddingTop: spacing.xs + 2,
  },
  card: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.sm,
  },
  washiTape: {
    position: "absolute",
    top: 0,
    alignSelf: "center",
    width: 72,
    height: 12,
    borderRadius: radius.sm / 4,
    backgroundColor: colors.accentSurface,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  title: {
    ...typography.heading,
    color: colors.text,
  },
  section: {
    gap: spacing.xs,
  },
  ruled: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
  },
  sectionLabel: {
    ...typography.label,
    color: colors.textMuted,
  },
  sectionValue: {
    ...typography.body,
    color: colors.text,
  },
  emptyText: {
    ...typography.body,
    color: colors.textMuted,
  },
  signatureWrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
  },
  signature: {
    ...typography.caption,
    color: colors.textMuted,
    textAlign: "right",
  },
});
