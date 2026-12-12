import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "./theme";

export type SegmentTab<K extends string = string> = {
  key: K;
  label: string;
};

type Props<K extends string> = {
  tabs: readonly SegmentTab<K>[];
  selectedKey: K;
  onSelect: (key: K) => void;
  label?: string;
};

/**
 * Pill-shaped segmented tabs for switching views inside a screen (GS06 "Tổng quan lớp" / "Học liệu").
 * Selected tab differs by solid fill, border and bold text as well as accessibilityState.
 */
export function SegmentTabs<K extends string>({ tabs, selectedKey, onSelect, label }: Props<K>) {
  return (
    <View accessibilityRole="tablist" accessibilityLabel={label} style={styles.row}>
      {tabs.map((tab) => {
        const selected = tab.key === selectedKey;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => onSelect(tab.key)}
            style={({ pressed }) => [
              styles.tab,
              selected ? styles.tabSelected : styles.tabIdle,
              pressed && (selected ? styles.tabSelectedPressed : styles.tabIdlePressed),
            ]}
          >
            <Text style={[styles.text, selected ? styles.textSelected : styles.textIdle]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  tab: {
    minHeight: minTouchSize,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  tabSelected: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabSelectedPressed: { backgroundColor: colors.primaryPressed, borderColor: colors.primaryPressed },
  tabIdle: { backgroundColor: colors.card, borderColor: colors.border },
  tabIdlePressed: { backgroundColor: colors.surface },
  text: { ...typography.label },
  textSelected: { fontFamily: fonts.bold, color: colors.onPrimary },
  textIdle: { color: colors.text },
});
