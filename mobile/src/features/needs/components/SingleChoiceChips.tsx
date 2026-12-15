import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "@/shared/ui/Icon";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";

export type SingleChoiceChipOption<K extends string = string> = {
  value: K;
  label: string;
};

export type SingleChoiceChipsProps<K extends string = string> = {
  label: string;
  options: readonly SingleChoiceChipOption<K>[];
  value: K;
  onChange: (next: K) => void;
  hint?: string;
  error?: string;
  disabled?: boolean;
};

/**
 * Single-select paper-craft chips matching `MultiChoiceChips` visual grammar (PH04 curriculum, GS02
 * occupation/gender) with radio semantics and full 48dp touch targets.
 */
export function SingleChoiceChips<K extends string = string>({
  label,
  options,
  value,
  onChange,
  hint,
  error,
  disabled = false,
}: SingleChoiceChipsProps<K>) {
  const [focusedKey, setFocusedKey] = useState<string | null>(null);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.wrap}>
        {options.map((option) => {
          const selected = value === option.value;
          const focused = focusedKey === option.value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.label}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(option.value)}
              onFocus={() => setFocusedKey(option.value)}
              onBlur={() => setFocusedKey((current) => (current === option.value ? null : current))}
              style={({ pressed }) => [
                styles.chip,
                selected ? styles.chipSelected : disabled ? styles.chipDisabled : styles.chipIdle,
                pressed && !disabled && (selected ? styles.chipSelectedPressed : styles.chipIdlePressed),
                focused && !disabled && styles.chipFocused,
              ]}
            >
              {selected ? <Icon name="check" size={14} color={colors.primary} /> : null}
              <Text
                style={[
                  styles.chipText,
                  selected
                    ? styles.chipTextSelected
                    : disabled
                      ? styles.chipTextDisabled
                      : styles.chipTextIdle,
                ]}
              >
                {option.label}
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
  container: { gap: spacing.xs },
  label: { ...typography.label, color: colors.text },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  chip: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.xs,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: spacing.sm,
  },
  chipIdle: {
    backgroundColor: colors.field,
    borderColor: colors.border,
  },
  chipIdlePressed: {
    backgroundColor: colors.surface,
  },
  chipSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.primary,
    borderWidth: 1.5,
  },
  chipSelectedPressed: {
    backgroundColor: colors.accentSurface,
  },
  chipDisabled: {
    backgroundColor: colors.surface,
    borderColor: colors.divider,
    opacity: 0.75,
  },
  chipFocused: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  chipText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    lineHeight: 19,
  },
  chipTextIdle: { color: colors.text },
  chipTextSelected: { fontFamily: fonts.bold, color: colors.primary },
  chipTextDisabled: { color: colors.textMuted },
  hint: { ...typography.caption, color: colors.textMuted },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
  error: { ...typography.caption, color: colors.danger, flex: 1 },
});
