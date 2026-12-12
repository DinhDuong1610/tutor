import { Pressable, StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { colors, minTouchSize, radius, spacing, typography } from "./theme";

type Props = {
  label: string;
  checked: boolean;
  onToggle: () => void;
  hint?: string;
  disabled?: boolean;
  error?: string;
};

/**
 * Accessible checkbox matching the v2 paper-craft style (GS06 rights confirmation, GS07 grants).
 * Touch target stays at least 48 pt high; ticked box uses `primary` (`success` is kept for states).
 */
export function Checkbox({ label, checked, onToggle, hint, disabled = false, error }: Props) {
  return (
    <View style={styles.container}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityLabel={hint ? `${label}. ${hint}` : label}
        accessibilityState={{ checked, disabled }}
        disabled={disabled}
        onPress={onToggle}
        style={styles.row}
      >
        <View style={[styles.box, checked && styles.boxChecked, disabled && !checked && styles.boxDisabled]}>
          {checked ? <Icon name="check" color={colors.onPrimary} size={16} /> : null}
        </View>
        <View style={styles.body}>
          <Text style={[styles.label, disabled && styles.labelDisabled]}>{label}</Text>
          {hint ? <Text style={styles.hint}>{hint}</Text> : null}
        </View>
      </Pressable>
      {error ? (
        <Text accessibilityRole="alert" style={styles.error}>
          Lỗi: {error}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { gap: spacing.xs },
  row: { minHeight: minTouchSize, flexDirection: "row", alignItems: "flex-start", gap: spacing.sm, paddingVertical: spacing.xs },
  box: {
    width: 20,
    height: 20,
    marginTop: 1,
    borderRadius: radius.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  boxChecked: { borderColor: colors.primary, backgroundColor: colors.primary },
  boxDisabled: { backgroundColor: colors.surface },
  body: { flex: 1, gap: spacing.xs },
  label: { ...typography.body, color: colors.text },
  labelDisabled: { color: colors.textMuted },
  hint: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.caption, color: colors.danger },
});
