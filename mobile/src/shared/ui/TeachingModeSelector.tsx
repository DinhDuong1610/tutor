import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  TEACHING_MODE_LABELS,
  TEACHING_MODE_ORDER,
  type TeachingMode,
} from "@/shared/cr017Labels";
import { Icon } from "./Icon";
import { colors, minTouchSize, radius, shadows, spacing, typography } from "./theme";

export type TeachingModeSelectorProps = {
  value: TeachingMode | null | undefined;
  onChange: (mode: TeachingMode) => void;
  /** Modes to display; defaults to all three ("ONLINE", "IN_PERSON", "BOTH"). */
  modes?: readonly TeachingMode[];
  label?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  compact?: boolean;
};

/**
 * Reusable selector for CR-017 `TeachingMode` (PH04, GS02, PH08) using v2 radio tiles,
 * `primary` tactile highlight, check icon, and full 48dp touch targets.
 */
export function TeachingModeSelector({
  value,
  onChange,
  modes = TEACHING_MODE_ORDER,
  label = "Hình thức học",
  hint,
  error,
  disabled = false,
  compact = false,
}: TeachingModeSelectorProps) {
  const [focusedMode, setFocusedMode] = useState<TeachingMode | null>(null);

  return (
    <View style={styles.group}>
      <Text style={styles.label}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.row, compact && { flexWrap: "nowrap", gap: spacing.xs }]}>
        {modes.map((mode) => {
          const selected = value === mode;
          const focused = focusedMode === mode;
          const modeLabel = TEACHING_MODE_LABELS[mode];
          return (
            <Pressable
              key={mode}
              accessibilityRole="radio"
              accessibilityLabel={modeLabel}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(mode)}
              onFocus={() => setFocusedMode(mode)}
              onBlur={() => setFocusedMode((current) => (current === mode ? null : current))}
              style={({ pressed }) => [
                styles.choice,
                compact && { flexBasis: 0, flexShrink: 1, paddingHorizontal: spacing.xs },
                selected ? [styles.selected, disabled && styles.selectedDisabled] : styles.idle,
                disabled && !selected && styles.choiceDisabled,
                pressed && !disabled && (selected ? styles.selectedPressed : styles.idlePressed),
                focused && !disabled && styles.focused,
              ]}
            >
              {selected && !compact ? <Icon name="check" color={colors.onPrimary} size={16} /> : null}
              <Text
                style={[
                  styles.text,
                  compact && typography.caption,
                  selected ? styles.selectedText : disabled ? styles.disabledText : styles.idleText,
                ]}
              >
                {compact ? { ONLINE: "Trực tuyến", IN_PERSON: "Trực tiếp", BOTH: "Cả hai" }[mode] : modeLabel}
              </Text>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <View style={styles.errorRow}>
          <Icon name="error" size={12} color={colors.danger} />
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            Lỗi: {error}
          </Text>
        </View>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  label: { ...typography.label, color: colors.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choice: {
    flexGrow: 1,
    flexBasis: 96,
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
  },
  idle: {
    borderColor: colors.border,
    backgroundColor: colors.field,
  },
  idlePressed: {
    backgroundColor: colors.surface,
  },
  selected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
    boxShadow: shadows.tactilePrimary,
  },
  selectedPressed: {
    backgroundColor: colors.primaryPressed,
    borderColor: colors.primaryPressed,
  },
  selectedDisabled: {
    opacity: 0.7,
    boxShadow: "none",
  },
  choiceDisabled: {
    backgroundColor: colors.surface,
    borderColor: colors.divider,
  },
  focused: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  text: {
    ...typography.body,
    flexShrink: 1,
    textAlign: "center",
  },
  idleText: {
    color: colors.text,
  },
  selectedText: {
    ...typography.bodyStrong,
    color: colors.onPrimary,
  },
  disabledText: {
    color: colors.textMuted,
  },
  hint: {
    ...typography.caption,
    color: colors.textMuted,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: spacing.xs,
  },
  error: {
    ...typography.caption,
    color: colors.danger,
    flex: 1,
  },
});
