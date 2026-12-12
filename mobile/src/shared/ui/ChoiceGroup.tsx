import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { colors, minTouchSize, radius, shadows, spacing, typography } from "./theme";

export type ChoiceOption = { value: string; label: string };

/**
 * Figma `ChoiceGroup` (`03-thanh-phan.md`, PH04 / CL04): one of a few fixed values side by side,
 * such as 60, 90 or 120 minutes, or PRESENT / ABSENT. v2 (Figma 146:1126, #278): the chosen one is
 * a filled `primary` paper chip with a check mark, and is announced as checked, so the choice is
 * never shown by color alone (`02`). Each choice is at least 48 points high; at 200% text they wrap.
 */
export function ChoiceGroup<T extends FieldValues, TOut extends FieldValues = T>({
  control,
  name,
  label,
  hint,
  options,
  disabled = false,
}: {
  control: Control<T, unknown, TOut>;
  name: Path<T>;
  label: string;
  hint?: string;
  options: readonly ChoiceOption[];
  disabled?: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <View style={styles.group}>
          <Text style={styles.label}>{label}</Text>
          <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.row}>
            {options.map((option) => {
              const selected = field.value === option.value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityLabel={option.label}
                  accessibilityState={{ checked: selected, disabled }}
                  disabled={disabled}
                  onPress={() => field.onChange(option.value)}
                  style={[styles.choice, selected && styles.selected, disabled && !selected && styles.choiceDisabled]}
                >
                  {selected ? <Icon name="check" color={colors.onPrimary} size={16} /> : null}
                  <Text style={[styles.text, selected && styles.selectedText, disabled && !selected && styles.textDisabled]}>
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
          {fieldState.error?.message ? (
            <Text accessibilityRole="alert" style={styles.error}>
              Lỗi: {fieldState.error.message}
            </Text>
          ) : hint ? (
            <Text style={styles.hint}>{hint}</Text>
          ) : null}
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  label: { ...typography.label, color: colors.text },
  row: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choice: {
    flexGrow: 1,
    flexBasis: 88,
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  // onPrimary on primary: 5.37:1. The paper edge of the tactile button marks it as raised.
  selected: { borderColor: colors.primary, backgroundColor: colors.primary, boxShadow: shadows.tactilePrimary },
  choiceDisabled: { backgroundColor: colors.surface },
  text: { ...typography.body, color: colors.text, flexShrink: 1, textAlign: "center" },
  selectedText: { ...typography.bodyStrong, color: colors.onPrimary },
  textDisabled: { color: colors.textMuted },
  hint: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.caption, color: colors.danger },
});
