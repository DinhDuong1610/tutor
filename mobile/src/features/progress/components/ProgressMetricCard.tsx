import { StyleSheet, Text, View } from "react-native";
import { PaperCard } from "@/shared/ui/PaperCard";
import { colors, radius, spacing, typography } from "@/shared/ui/theme";
import { formatUpdateRatio, type Ratio } from "../labels";

type Props = {
  updateRatio: Ratio;
  notYetDueSessions: number;
};

/**
 * Paper-craft two-metric strip (aligned with `UnifiedMetricStrip` #6 in `01-component-board.png`):
 * displays confirmed session ratio (with explicit denominator or "Không áp dụng" when N = 0, INV-70)
 * beside upcoming sessions separated by a hairline divider. Wraps vertically cleanly at 200% font scale.
 */
export function ProgressMetricCard({ updateRatio, notYetDueSessions }: Props) {
  const ratioText = formatUpdateRatio(updateRatio);
  const stampText =
    updateRatio.status === "NOT_APPLICABLE" || updateRatio.denominator === 0
      ? "—"
      : `${updateRatio.numerator}/${updateRatio.denominator}`;

  return (
    <PaperCard style={styles.card}>
      <View style={styles.row}>
        <View style={styles.metric}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.ring,
              updateRatio.status === "AVAILABLE" ? styles.ringAvailable : styles.ringNa,
            ]}
          >
            <Text maxFontSizeMultiplier={1.3} style={styles.ringText}>
              {stampText}
            </Text>
          </View>
          <View style={styles.body}>
            <Text style={styles.label}>Tỷ lệ cập nhật đủ xác nhận</Text>
            <Text style={styles.value}>{ratioText.headline}</Text>
            <Text style={styles.caption}>{ratioText.detail}</Text>
          </View>
        </View>

        <View style={styles.divider} />

        <View style={styles.metric}>
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[styles.ring, styles.ringUpcoming]}
          >
            <Text maxFontSizeMultiplier={1.3} style={styles.ringUpcomingText}>
              {String(notYetDueSessions)}
            </Text>
          </View>
          <View style={styles.body}>
            <Text style={styles.label}>Buổi tương lai chưa đến hạn</Text>
            <Text style={styles.value}>{`${notYetDueSessions} buổi`}</Text>
            <Text style={styles.caption}>Chưa đến hạn diễn ra</Text>
          </View>
        </View>
      </View>
    </PaperCard>
  );
}

const styles = StyleSheet.create({
  card: { paddingVertical: spacing.md },
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.md,
    alignItems: "stretch",
  },
  metric: {
    flexGrow: 1,
    flexBasis: 140,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  divider: {
    width: StyleSheet.hairlineWidth,
    backgroundColor: colors.divider,
  },
  ring: {
    minWidth: 44,
    minHeight: 44,
    paddingHorizontal: spacing.xs,
    borderRadius: radius.full,
    borderWidth: 2,
    alignItems: "center",
    justifyContent: "center",
  },
  ringAvailable: {
    borderColor: colors.success,
    backgroundColor: colors.successSurface,
  },
  ringNa: {
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  ringText: {
    ...typography.badge,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  ringUpcoming: {
    borderColor: colors.info,
    backgroundColor: colors.infoSurface,
  },
  ringUpcomingText: {
    ...typography.label,
    color: colors.info,
    fontVariant: ["tabular-nums"],
  },
  body: {
    flex: 1,
    gap: 2,
  },
  label: {
    ...typography.caption,
    color: colors.textMuted,
  },
  value: {
    ...typography.bodyStrong,
    color: colors.text,
    fontVariant: ["tabular-nums"],
  },
  caption: {
    ...typography.caption,
    color: colors.textMuted,
    fontVariant: ["tabular-nums"],
  },
});
