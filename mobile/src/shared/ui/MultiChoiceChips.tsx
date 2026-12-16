import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "./theme";

export type MultiChoiceOption<K extends string = string> = {
  value: K;
  label: string;
  description?: string;
};

export type MultiChoiceChipsProps<K extends string = string> = {
  label: string;
  options: readonly MultiChoiceOption<K>[];
  value: readonly K[];
  onChange: (next: K[]) => void;
  /** Maximum number of selectable options. Unselected options disable once reached. */
  maxSelected?: number;
  hint?: string;
  error?: string;
  disabled?: boolean;
  compact?: boolean;
};

/**
 * Multi-select paper-craft chips with an optional maximum selection cap (CR-017 PH04/GS02).
 * Selected chips use an `accentSoft` fill, `primary` border, and check icon so state is never
 * conveyed by color alone. Each chip keeps at least a 48dp touch target and wraps cleanly at 200% text.
 */
export function MultiChoiceChips<K extends string = string>({
  label,
  options,
  value,
  onChange,
  maxSelected,
  hint,
  error,
  disabled = false,
  compact = false,
}: MultiChoiceChipsProps<K>) {
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  const atLimit = maxSelected !== undefined && value.length >= maxSelected;
  const hasDescriptions = !compact && options.some((option) => Boolean(option.description));

  const toggle = (optionValue: K) => {
    if (disabled) return;
    const isSelected = value.includes(optionValue);
    if (isSelected) {
      onChange(value.filter((item) => item !== optionValue));
      return;
    }
    if (maxSelected !== undefined && value.length >= maxSelected) {
      return;
    }
    onChange([...value, optionValue]);
  };

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.label}>{label}</Text>
        {maxSelected !== undefined ? (
          <View style={[styles.countBadge, value.length > 0 && styles.countBadgeActive]}>
            <Text style={[styles.countText, value.length > 0 && styles.countTextActive]}>
              Đã chọn {value.length}/{maxSelected}
            </Text>
          </View>
        ) : null}
      </View>

      <View
        accessibilityLabel={label}
        style={[styles.group, hasDescriptions ? styles.columnList : styles.chipWrap]}
      >
        {options.map((option) => {
          const selected = value.includes(option.value);
          const optionDisabled = disabled || (!selected && atLimit);
          const focused = focusedKey === option.value;
          const a11yLabel = option.description
            ? `${option.label}. ${option.description}`
            : option.label;

          return (
            <Pressable
              key={option.value}
              accessibilityRole="checkbox"
              accessibilityLabel={a11yLabel}
              accessibilityState={{ checked: selected, disabled: optionDisabled }}
              disabled={optionDisabled}
              onPress={() => toggle(option.value)}
              onFocus={() => setFocusedKey(option.value)}
              onBlur={() => setFocusedKey((current) => (current === option.value ? null : current))}
              style={({ pressed }) => [
                styles.chip,
                hasDescriptions ? styles.chipCard : styles.chipPill,
                selected
                  ? styles.chipSelected
                  : optionDisabled
                    ? styles.chipDisabled
                    : styles.chipIdle,
                pressed && !optionDisabled && (selected ? styles.chipSelectedPressed : styles.chipIdlePressed),
                focused && !optionDisabled && styles.chipFocused,
              ]}
            >
              {!compact ? <View style={[styles.checkBox, selected ? styles.checkBoxSelected : styles.checkBoxIdle]}>
                {selected ? <Icon name="check" size={14} color={colors.onPrimary} /> : null}
              </View> : selected ? <Icon name="check" size={14} color={colors.primary} /> : null}
              <View style={styles.textCol}>
                <Text
                  style={[
                    styles.optionLabel,
                    selected
                      ? styles.optionLabelSelected
                      : optionDisabled
                        ? styles.optionLabelDisabled
                        : styles.optionLabelIdle,
                  ]}
                >
                  {option.label}
                </Text>
                {option.description && !compact ? (
                  <Text style={[styles.optionDesc, optionDisabled && styles.optionDescDisabled]}>
                    {option.description}
                  </Text>
                ) : null}
              </View>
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
      ) : maxSelected !== undefined ? (
        <Text style={styles.hint}>Chọn tối đa {maxSelected} mục.</Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  headerRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  label: { ...typography.label, color: colors.text, flexShrink: 1 },
  countBadge: {
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.rule,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  countBadgeActive: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.accentBorder,
  },
  countText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
  },
  countTextActive: {
    color: colors.primary,
  },
  group: { gap: spacing.sm },
  chipWrap: { flexDirection: "row", flexWrap: "wrap" },
  columnList: { flexDirection: "column" },
  chip: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    borderWidth: 1,
  },
  chipPill: {
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: spacing.sm,
  },
  chipCard: {
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    alignItems: "flex-start",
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
  checkBox: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: radius.xs,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  checkBoxIdle: {
    backgroundColor: colors.card,
    borderColor: colors.border,
  },
  checkBoxSelected: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  textCol: {
    flexShrink: 1,
    gap: 2,
  },
  optionLabel: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    lineHeight: 19,
  },
  optionLabelIdle: {
    color: colors.text,
  },
  optionLabelSelected: {
    fontFamily: fonts.bold,
    color: colors.primary,
  },
  optionLabelDisabled: {
    color: colors.textMuted,
  },
  optionDesc: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 16.5,
    color: colors.text,
  },
  optionDescDisabled: {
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
