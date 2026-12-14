import type { ReactNode } from "react";
import { StyleSheet, Text, View } from "react-native";
import { Icon, type IconName } from "./Icon";
import { colors, fonts, radius, shadows, spacing } from "./theme";

const TONES = {
  info: {
    label: "Thông tin",
    icon: "info",
    color: colors.info,
    border: colors.infoBorder,
    stripe: colors.info,
    soft: colors.infoSoft,
    inlineBg: colors.infoSurface,
    inlineBorder: colors.infoBorder,
    inlineColor: colors.secondaryText,
  },
  success: {
    label: "Đã xong",
    icon: "check_circle",
    color: colors.success,
    border: colors.successBorder,
    stripe: colors.successStrong,
    soft: colors.successSoft,
    inlineBg: colors.successSoft,
    inlineBorder: colors.successBorder,
    inlineColor: colors.successStrong,
  },
  warning: {
    label: "Lưu ý",
    icon: "warning",
    color: colors.primary,
    border: colors.accentBorder,
    stripe: colors.accent,
    soft: colors.warnSoft,
    inlineBg: colors.accentSoft,
    inlineBorder: colors.accentBorder,
    inlineColor: colors.primary,
  },
  danger: {
    label: "Lỗi",
    icon: "error",
    color: colors.danger,
    border: colors.dangerBorder,
    stripe: colors.danger,
    soft: colors.dangerSurface,
    inlineBg: colors.dangerSurface,
    inlineBorder: colors.dangerBorder,
    inlineColor: colors.danger,
  },
} as const satisfies Record<
  string,
  {
    label: string;
    icon: IconName;
    color: string;
    border: string;
    stripe: string;
    soft: string;
    inlineBg: string;
    inlineBorder: string;
    inlineColor: string;
  }
>;

export type NoticeTone = keyof typeof TONES | "warn";

type Props = {
  tone: NoticeTone;
  title?: string;
  /** Message body (legacy prop name, kept compatible). */
  message?: string;
  /** Alias for `message` per Figma v2 `components.md`. */
  body?: string;
  /** Visual variant: `"stripe"` (default card with 5dp left accent stripe) or `"inline"` (compact bar). */
  variant?: "stripe" | "inline";
  /** Optional custom icon for `"inline"` notices (e.g. lock icon in GS05). */
  icon?: IconName;
  /** Usually a Button, such as "Thử lại". It keeps its own width instead of filling the row. */
  action?: ReactNode;
};

/**
 * Message block per Figma v2 (`Notice-info.png`, `Notice-warn.png`, FK-16): `"stripe"` renders a
 * paper card with a 5dp colored left edge and soft tinted interior; `"inline"` renders a compact
 * single-row notice bar (GS05 / PH08).
 */
export function Notice({ tone, title, message, body, variant = "stripe", icon, action }: Props) {
  const normalizedTone = tone === "warn" ? "warning" : tone;
  const t = TONES[normalizedTone];
  const text = message ?? body ?? "";
  const alertRole = normalizedTone === "danger" || normalizedTone === "warning" ? "alert" : undefined;

  if (variant === "inline") {
    return (
      <View
        accessibilityRole={alertRole}
        accessibilityLiveRegion="polite"
        style={[styles.inline, { backgroundColor: t.inlineBg, borderColor: t.inlineBorder }]}
      >
        {normalizedTone === "warning" && !icon ? (
          <View
            testID="notice-inline-dot"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={styles.inlineDot}
          />
        ) : (
          <Icon name={icon ?? t.icon} size={14} color={t.inlineColor} label={t.label} />
        )}
        <Text style={[styles.inlineText, { color: t.inlineColor }]}>{text}</Text>
      </View>
    );
  }

  return (
    <View
      accessibilityRole={alertRole}
      accessibilityLiveRegion="polite"
      style={[styles.card, { borderColor: t.border }]}
    >
      <View
        testID={`notice-stripe-${normalizedTone}`}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.stripe, { backgroundColor: t.stripe }]}
      />
      <View style={[styles.inner, { backgroundColor: t.soft }]}>
        {title ? (
          <>
            <View style={styles.titleRow}>
              <Icon name={icon ?? t.icon} size={16} color={t.color} label={t.label} />
              <Text style={[styles.title, { color: t.color }]}>{title}</Text>
            </View>
            <Text style={styles.message}>{text}</Text>
            {action ? <View style={styles.action}>{action}</View> : null}
          </>
        ) : (
          <View style={styles.bodyRow}>
            <Icon name={icon ?? t.icon} size={16} color={t.color} label={t.label} />
            <View style={styles.bodyCol}>
              <Text style={styles.message}>{text}</Text>
              {action ? <View style={styles.action}>{action}</View> : null}
            </View>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: "row",
    borderRadius: radius.lg,
    borderWidth: 1.2,
    backgroundColor: colors.card,
    overflow: "hidden",
    boxShadow: shadows.paper,
  },
  stripe: {
    width: 5,
    alignSelf: "stretch",
  },
  inner: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 13,
    gap: 7,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  bodyRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.sm,
  },
  title: {
    fontFamily: fonts.extraBold,
    fontSize: 12,
    lineHeight: 17,
    flex: 1,
  },
  message: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 16.5,
    color: colors.text,
  },
  bodyCol: {
    flex: 1,
    gap: 7,
  },
  action: {
    alignSelf: "flex-start",
    marginTop: 2,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingVertical: 8,
    paddingHorizontal: 11,
    borderRadius: radius.md,
    borderWidth: 1,
  },
  inlineDot: {
    width: 8,
    height: 8,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  inlineText: {
    fontFamily: fonts.semiBold,
    fontSize: 10.5,
    lineHeight: 15,
    flex: 1,
  },
});
