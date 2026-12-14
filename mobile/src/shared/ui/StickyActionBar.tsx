import type { ReactNode } from "react";
import { StyleSheet, Text, View, type ViewProps } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button, type ButtonProps } from "./Button";
import { colors, fonts, radius, shadows, spacing } from "./theme";

export type StickySummary = {
  left: string;
  right?: string;
  rightTone?: "success" | "accent";
};

export type StickyPrice = {
  value: string;
  unit: string;
  aside?: string;
};

export type StickyBarButton = Omit<ButtonProps, "size" | "fullWidth" | "singleLine">;

type Props = {
  /** Flat, edge-to-edge footer for the PH04 form inside a padded frame. */
  flat?: boolean;
  onLayout?: ViewProps["onLayout"];
  children?: ReactNode;
  /** Optional summary line above the buttons (PH04, PH05, PH08). */
  summary?: StickySummary;
  /** Optional price summary row above the primary CTA (PH07). */
  price?: StickyPrice;
  /** Secondary neutral button hugging its label on the left (one row with `primary`). */
  secondary?: StickyBarButton;
  /** Primary tactile CTA filling remaining width on the right (or full width alone). */
  primary?: StickyBarButton;
};

/**
 * Sticky bottom action footer per Figma v2 (`StickyActionBar.png`, `DECISIONS.md` 14/12/2026):
 * white `card` surface, top `rule` border, `sheet` top corners (22dp), upward `sticky` shadow,
 * optional summary/price row, and a single horizontal row where `secondary` hugs its label and
 * `primary` fills `flex: 1`. Legacy `children` remain supported for existing screens.
 */
export function StickyActionBar({ children, summary, price, secondary, primary, flat, onLayout }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View onLayout={onLayout} style={[styles.bar, flat && styles.flat, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}>
      {children}
      {summary ? (
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLeft}>{summary.left}</Text>
          {summary.right ? (
            <Text style={[styles.summaryRight, summary.rightTone === "accent" ? styles.summaryRightAccent : styles.summaryRightSuccess]}>
              {summary.right}
            </Text>
          ) : null}
        </View>
      ) : null}
      {price ? (
        <View style={styles.priceRow}>
          <View style={styles.priceMain}>
            <Text style={styles.priceValue}>{price.value}</Text>
            <Text style={styles.priceUnit}>{price.unit}</Text>
          </View>
          {price.aside ? <Text style={styles.priceAside}>{price.aside}</Text> : null}
        </View>
      ) : null}
      {primary ? (
        <View style={styles.buttonRow}>
          {secondary ? (
            <Button
              variant="neutral"
              mutedText
              {...secondary}
              size="lg"
              singleLine
              style={[styles.secondaryBtn, secondary.style]}
            />
          ) : null}
          <Button
            variant="primary"
            {...primary}
            size="lg"
            singleLine
            style={[styles.primaryBtn, primary.style]}
          />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexShrink: 0,
    gap: 9,
    paddingTop: 11,
    paddingHorizontal: spacing.md,
    borderTopWidth: 1,
    borderTopColor: colors.rule,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    backgroundColor: colors.card,
    boxShadow: shadows.sticky,
  },
  flat: {
    marginHorizontal: -spacing.md,
    borderTopLeftRadius: 0,
    borderTopRightRadius: 0,
    boxShadow: "none",
  },
  summaryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  summaryLeft: {
    fontFamily: fonts.semiBold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
    flexShrink: 1,
  },
  summaryRight: {
    fontFamily: fonts.extraBold,
    fontSize: 11.5,
    lineHeight: 16,
    flexShrink: 0,
  },
  summaryRightSuccess: { color: colors.successStrong },
  summaryRightAccent: { color: colors.primary },
  priceRow: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  priceMain: {
    flexDirection: "row",
    alignItems: "baseline",
    gap: spacing.xs,
    flexShrink: 1,
  },
  priceValue: {
    fontFamily: fonts.extraBold,
    fontSize: 18,
    lineHeight: 24,
    fontVariant: ["tabular-nums"],
    color: colors.primary,
  },
  priceUnit: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
  },
  priceAside: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.successStrong,
    flexShrink: 0,
  },
  buttonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  secondaryBtn: {
    flexShrink: 0,
    paddingHorizontal: 15,
  },
  primaryBtn: {
    flex: 1,
    minWidth: 0,
  },
});
