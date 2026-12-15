import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, fonts, radius, shadows, spacing } from "./theme";

export type SegmentTab<K extends string = string> = {
  key: K;
  label: string;
};

type Props<K extends string> = {
  tabs: readonly SegmentTab<K>[];
  selectedKey: K;
  onSelect: (key: K) => void;
  label?: string;
  /** `"pill"` (GS06 ClassTabs, default) or `"tile"` (PH04 equal-width boxes with tactile shadow). */
  variant?: "pill" | "tile";
  disabled?: boolean;
};

/**
 * Segmented selector per Figma v2 (`Segment.png`, `GS06-figma.png`, `PH04-figma.png`, FK-16):
 * compact pills (`tablist`/`tab`) or equal-width boxes (`radiogroup`/`radio`). Both expand touch
 * targets via `hitSlop` to meet 48dp accessibility while matching Figma's visual proportions.
 */
export function SegmentTabs<K extends string>({ tabs, selectedKey, onSelect, label, variant = "pill", disabled = false }: Props<K>) {
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const isTile = variant === "tile";

  return (
    <View
      accessibilityRole={isTile ? "radiogroup" : "tablist"}
      accessibilityLabel={label}
      style={[styles.row, isTile ? styles.rowTile : styles.rowPill]}
    >
      {tabs.map((tab) => {
        const selected = tab.key === selectedKey;
        const focused = focusedKey === tab.key;
        return (
          <Pressable
            key={tab.key}
            accessibilityRole={isTile ? "radio" : "tab"}
            accessibilityLabel={tab.label}
            accessibilityState={isTile ? { checked: selected, disabled } : { selected, disabled }}
            disabled={disabled}
            hitSlop={isTile ? { top: 6, bottom: 6 } : { top: 8, bottom: 8 }}
            onPress={() => onSelect(tab.key)}
            onFocus={() => setFocusedKey(tab.key)}
            onBlur={() => setFocusedKey((current) => (current === tab.key ? null : current))}
            style={({ pressed }) => [
              isTile ? styles.tile : styles.pill,
              selected
                ? [styles.selected, isTile && styles.tileSelected, disabled && styles.selectedDisabled]
                : isTile
                  ? styles.tileIdle
                  : styles.pillIdle,
              disabled && !selected && styles.idleDisabled,
              pressed && !disabled && (selected ? styles.selectedPressed : styles.idlePressed),
              focused && !disabled && styles.focused,
            ]}
          >
            <Text
              style={[
                styles.text,
                selected
                  ? styles.textSelected
                  : disabled
                    ? styles.textDisabled
                    : isTile
                      ? styles.textTileIdle
                      : styles.textPillIdle,
              ]}
            >
              {tab.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", flexWrap: "wrap" },
  rowPill: { gap: spacing.sm },
  rowTile: { gap: 7 },
  pill: {
    minHeight: 32,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: radius.full,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  tile: {
    flex: 1,
    minHeight: 36,
    paddingHorizontal: 10,
    paddingVertical: spacing.sm,
    borderRadius: 10,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  selected: { backgroundColor: colors.primary, borderColor: colors.primary },
  selectedDisabled: { opacity: 0.7, boxShadow: "none" },
  tileSelected: { boxShadow: shadows.tactilePrimary },
  selectedPressed: { backgroundColor: colors.primaryPressed, borderColor: colors.primaryPressed },
  pillIdle: { backgroundColor: colors.field, borderColor: colors.rule },
  tileIdle: { backgroundColor: colors.field, borderColor: colors.rule },
  idleDisabled: { backgroundColor: colors.surface, borderColor: colors.divider },
  idlePressed: { backgroundColor: colors.surface },
  focused: { borderWidth: 2, borderColor: colors.primary },
  text: { fontFamily: fonts.extraBold, fontSize: 12, lineHeight: 17 },
  textSelected: { color: colors.onPrimary },
  textPillIdle: { color: colors.textMuted },
  textTileIdle: { color: colors.text },
  textDisabled: { color: colors.textMuted },
});
