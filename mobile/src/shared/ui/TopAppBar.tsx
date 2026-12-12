import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { colors, minTouchSize, radius, spacing, typography } from "./theme";

type Props = {
  title: string;
  /** Shows a back button. Leave it out on a screen the user cannot go back from. */
  onBack?: () => void;
  /** Optional subtitle line directly under the title (e.g. GS07 file type, version and segment count). */
  subtitle?: string;
  /** Optional status pill or compact action aligned to the right of the header. */
  right?: ReactNode;
};

/** The paper tile of the back button (Figma 166:3006); the touch area around it stays 48. */
const BACK_TILE = 34;

/**
 * The bar at the top of a screen, v2 `SubTopBar` (Figma 166:3004, #278): a back button drawn as a
 * small paper tile, then the screen title. A screen reached by going forward (it has `onBack`) has a
 * `heading` title, as in the v2 frames; a top-level screen keeps the large `title`.
 */
export function TopAppBar({ title, onBack, subtitle, right }: Props) {
  return (
    <View style={styles.bar}>
      {onBack ? (
        <Pressable accessibilityRole="button" accessibilityLabel="Quay lại" onPress={onBack} style={styles.back}>
          {({ pressed }) => (
            <View style={[styles.tile, pressed && styles.tilePressed]}>
              <Icon name="chevron_left" color={colors.text} size={18} />
            </View>
          )}
        </Pressable>
      ) : null}
      <View style={styles.heading}>
        <Text accessibilityRole="header" style={[onBack ? styles.subTitle : styles.title]}>
          {title}
        </Text>
        {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
      </View>
      {right ? <View style={styles.right}>{right}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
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
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
  },
  tilePressed: { backgroundColor: colors.surface },
  heading: { flex: 1, flexShrink: 1 },
  title: { ...typography.title, color: colors.text, flexShrink: 1 },
  subTitle: { ...typography.heading, color: colors.text, flexShrink: 1 },
  subtitle: { ...typography.caption, color: colors.textMuted },
  right: { alignSelf: "flex-start" },
});
