import { useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Icon } from "./Icon";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "./theme";

type Props = {
  title: string;
  /** Shows a back button. Leave it out on a screen the user cannot go back from. */
  onBack?: () => void;
  /** Optional subtitle line directly under the title (e.g. GS07 file type, version and segment count). */
  subtitle?: string;
  /** Optional status pill or compact action aligned to the right of the header. */
  right?: ReactNode;
  /** Hero tone uses `brandBar` background when embedded inside a hero banner (PH07). */
  tone?: "default" | "hero";
  /** Adds v2 screen padding (`14 16 10`) when used full-bleed outside a padded container. */
  padded?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** The paper tile of the back button (Figma 166:3006); the touch area around it stays 48. */
const BACK_TILE = 34;

/**
 * Top bar of a screen, v2 `SubTopBar` (Figma `166:1650`, `166:3004`, FK-16): a 34×34 paper back tile
 * inside a 48×48 touch target, `appBarTitle` (16.5 ExtraBold) + `meta` subtitle with `minWidth: 0`
 * (truncating on one line when `right` is present, wrapping freely at 200% font scale otherwise).
 */
export function HeaderBackButton({ onPress }: { onPress: () => void }) {
  const [backFocused, setBackFocused] = useState(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Quay lại"
      onPress={onPress}
      onFocus={() => setBackFocused(true)}
      onBlur={() => setBackFocused(false)}
      style={styles.back}
    >
      {({ pressed }) => (
        <View style={[styles.tile, pressed && styles.tilePressed, backFocused && styles.tileFocused]}>
          <Icon name="chevron_left" color={colors.text} size={16} />
        </View>
      )}
    </Pressable>
  );
}

export function TopAppBar({ title, onBack, subtitle, right, tone = "default", padded = false, style }: Props) {
  return (
    <View style={[styles.bar, tone === "hero" && styles.hero, padded && styles.padded, style]}>
      {onBack ? <HeaderBackButton onPress={onBack} /> : null}
      <View style={styles.heading}>
        <Text
          accessibilityRole="header"
          numberOfLines={right ? 1 : undefined}
          ellipsizeMode={right ? "tail" : undefined}
          style={onBack ? styles.subTitle : styles.title}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text
            numberOfLines={right ? 1 : undefined}
            ellipsizeMode={right ? "tail" : undefined}
            style={styles.subtitle}
          >
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  hero: { backgroundColor: colors.brandBar },
  padded: { paddingTop: 14, paddingHorizontal: spacing.md, paddingBottom: 10 },
  back: {
    minWidth: minTouchSize,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -(minTouchSize - BACK_TILE) / 2,
  },
  tile: {
    width: BACK_TILE,
    height: BACK_TILE,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.field,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
  },
  tilePressed: { backgroundColor: colors.surface },
  tileFocused: { borderWidth: 2, borderColor: colors.primary },
  heading: { flex: 1, minWidth: 0, gap: 1 },
  title: { ...typography.title, color: colors.text, flexShrink: 1 },
  subTitle: { ...typography.appBarTitle, color: colors.text, flexShrink: 1 },
  subtitle: { ...typography.meta, fontFamily: fonts.medium, color: colors.textMuted },
  right: { flexShrink: 0, alignItems: "flex-end", marginLeft: spacing.xs },
});
