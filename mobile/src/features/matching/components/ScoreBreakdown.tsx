import { StyleSheet, Text, View } from "react-native";
import {
  SCORE_COMPONENT_LABELS,
  type CandidateScores,
  type ScoreComponentKey,
} from "@/shared/cr017Labels";
import { colors, fonts, radius, shadows, spacing, typography } from "@/shared/ui/theme";

export type ScoreBreakdownProps = {
  scores: CandidateScores;
  title?: string;
};

type ComponentBar = {
  key: Exclude<ScoreComponentKey, "total">;
  label: string;
  value: number;
};

function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function formatScore(value: number): string {
  return clampScore(value).toFixed(2).replace(".", ",");
}

/**
 * Displays CR-017 `CandidateScores` component bars (`s/e/a/d/m/v`) without percentages or
 * suitability claims (INV-37, INV-72). Hides `d` when `null` (online/both runs) and omits `s`
 * when `null` (mode B runs without AI).
 */
export function ScoreBreakdown({ scores, title = "Chi tiết điểm xếp hạng" }: ScoreBreakdownProps) {
  const rows: ComponentBar[] = [];

  if (scores.s !== null && scores.s !== undefined) {
    rows.push({ key: "s", label: SCORE_COMPONENT_LABELS.s, value: clampScore(scores.s) });
  }
  rows.push({ key: "e", label: SCORE_COMPONENT_LABELS.e, value: clampScore(scores.e) });
  rows.push({ key: "a", label: SCORE_COMPONENT_LABELS.a, value: clampScore(scores.a) });
  if (scores.d !== null && scores.d !== undefined) {
    rows.push({ key: "d", label: SCORE_COMPONENT_LABELS.d, value: clampScore(scores.d) });
  }
  rows.push({ key: "m", label: SCORE_COMPONENT_LABELS.m, value: clampScore(scores.m) });
  rows.push({ key: "v", label: SCORE_COMPONENT_LABELS.v, value: clampScore(scores.v) });

  const totalFormatted = formatScore(scores.total);
  const withoutAi = scores.s === null || scores.s === undefined;

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.titleCol}>
          <Text style={styles.title}>{title}</Text>
          {withoutAi ? <Text style={styles.modeNote}>Lượt xếp hạng không dùng AI</Text> : null}
        </View>
        <View
          accessible
          accessibilityRole="text"
          accessibilityLabel={`${SCORE_COMPONENT_LABELS.total}: ${totalFormatted} trên 1`}
          style={styles.totalPill}
        >
          <Text style={styles.totalText}>{totalFormatted} / 1</Text>
        </View>
      </View>

      <View style={styles.bars}>
        {rows.map((row) => {
          const formatted = formatScore(row.value);
          const percent = Math.round(row.value * 100);
          return (
            <View
              key={row.key}
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={`${row.label}: ${formatted} trên 1`}
              accessibilityValue={{ min: 0, max: 100, now: percent, text: `${formatted} trên 1` }}
              style={styles.barRow}
            >
              <View style={styles.labelRow}>
                <Text style={styles.rowLabel}>{row.label}</Text>
                <Text style={styles.rowValue}>{formatted} / 1</Text>
              </View>
              <View style={styles.track}>
                <View style={[styles.fill, { width: `${percent}%` }]} />
              </View>
            </View>
          );
        })}
      </View>

      <Text style={styles.disclaimer}>
        Chỉ dùng để sắp xếp thứ tự gợi ý, không phải xác suất hay mức độ phù hợp.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    boxShadow: shadows.paper,
  },
  headerRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  titleCol: {
    flex: 1,
    gap: 2,
  },
  title: {
    ...typography.cardTitle,
    color: colors.text,
  },
  modeNote: {
    ...typography.meta,
    color: colors.textMuted,
  },
  totalPill: {
    backgroundColor: colors.accentSoft,
    borderWidth: 1,
    borderColor: colors.accentBorder,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
  },
  totalText: {
    fontFamily: fonts.extraBold,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.primary,
  },
  bars: {
    gap: spacing.sm,
  },
  barRow: {
    gap: 4,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  rowLabel: {
    ...typography.caption,
    color: colors.text,
    flexShrink: 1,
  },
  rowValue: {
    fontFamily: fonts.bold,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.text,
  },
  track: {
    height: 7,
    borderRadius: radius.full,
    backgroundColor: colors.rule,
    overflow: "hidden",
  },
  fill: {
    height: "100%",
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  disclaimer: {
    ...typography.meta,
    color: colors.textMuted,
  },
});
