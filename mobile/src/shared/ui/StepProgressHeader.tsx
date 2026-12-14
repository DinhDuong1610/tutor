import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { TopAppBar } from "./TopAppBar";
import { colors } from "./theme";

export type StepProgressHeaderProps = {
  title: string;
  stepLabel: string;
  current: number;
  total: number;
  onBack: () => void;
  right?: ReactNode;
};
export function StepProgressHeader({
  title,
  stepLabel,
  current,
  total,
  onBack,
  right,
}: StepProgressHeaderProps) {
  return (
    <View style={styles.frame}>
      <TopAppBar
        title={title}
        subtitle={stepLabel}
        onBack={onBack}
        right={right}
      />
      <View
        accessible
        accessibilityRole="progressbar"
        accessibilityLabel={stepLabel}
        accessibilityValue={{ min: 1, max: total, now: current }}
        style={styles.steps}
      >
        {Array.from({ length: total }, (_, index) => (
          <View
            key={index}
            style={[
              styles.segment,
              {
                backgroundColor:
                  index + 1 < current
                    ? colors.successAccent
                    : index + 1 === current
                      ? colors.accent
                      : colors.cardBorder,
              },
            ]}
          />
        ))}
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  frame: {
    paddingBottom: 8,
    gap: 8,
    backgroundColor: colors.background,
  },
  steps: { flexDirection: "row", gap: 6, marginHorizontal: 16 },
  segment: { flex: 1, height: 3.5, borderRadius: 2 },
});
