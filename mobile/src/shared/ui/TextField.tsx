import { useState } from "react";
import { Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from "react-native";
import { Icon } from "./Icon";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "./theme";

/**
 * The input's accessible name and hint come from `label`, `error` and `hint` only. React Native
 * prefers `aria-*` over `accessibility*`, so those are left out too: a screen must not be able to
 * hide the field's error from a screen reader (NFR12).
 */
export type TextFieldInputProps = Omit<
  TextInputProps,
  "style" | "accessibilityLabel" | "accessibilityHint" | "aria-label" | "aria-labelledby" | "accessibilityLabelledBy"
>;

export type TextFieldVariant = "soft" | "form" | "paper";

type Props = TextFieldInputProps & {
  label: string;
  /** Field message from the server (`ApiError.fields`) or the form schema. */
  error?: string;
  hint?: string;
  /** Visual variant per Figma v2 (`soft`: auth/PH04, `form`: Lát 2 white card inputs, `paper`: PH08 note). */
  variant?: TextFieldVariant;
  /** Minimum input box height (e.g. `64`–`72` for multiline textareas). */
  minHeight?: number;
  disabled?: boolean;
  /** Adds an inline eye toggle icon button for password inputs when explicitly requested. */
  passwordToggle?: boolean;
  leadingIcon?: import("./Icon").IconName;
};

// TypeScript does not check hyphenated JSX attributes, so `aria-label` can still be passed: drop
// these at runtime as well.
const NAME_AND_HINT = ["accessibilityLabel", "accessibilityHint", "aria-label", "aria-labelledby", "accessibilityLabelledBy"];

function withoutNameAndHint(input: TextFieldInputProps): TextFieldInputProps {
  const rest: Record<string, unknown> = { ...input };
  for (const key of NAME_AND_HINT) delete rest[key];
  return rest as TextFieldInputProps;
}

/**
 * Labelled input per Figma v2 (`components.md`, FK-16): light resting border (`rule`/`divider`),
 * `primary` 1.3dp border on focus (AA), `danger` 1.3dp border + alert error row with icon, and
 * `surface` background when disabled. Defaults to `"soft"` (`field` `#FBF7F0` fill).
 */
export function TextField({
  label,
  error,
  hint,
  variant = "soft",
  minHeight,
  disabled = false,
  passwordToggle = false,
  leadingIcon,
  multiline,
  editable,
  secureTextEntry,
  onFocus,
  onBlur,
  ...input
}: Props) {
  const [focused, setFocused] = useState(false);
  const [revealed, setRevealed] = useState(false);
  const isDisabled = disabled || editable === false;
  const hasToggle = passwordToggle && secureTextEntry === true;
  const resolvedMinHeight = minHeight ?? (multiline ? 72 : minTouchSize);

  const variantInputStyle =
    variant === "form"
      ? styles.inputForm
      : variant === "paper"
        ? styles.inputPaper
        : [styles.inputSoft, multiline ? styles.inputSoftMultiline : null];

  const inputElement = (
    <TextInput
      placeholderTextColor={colors.textFaint}
      {...withoutNameAndHint(input)}
      multiline={multiline}
      editable={!isDisabled}
      secureTextEntry={secureTextEntry ? !revealed : secureTextEntry}
      textAlignVertical={multiline ? "top" : undefined}
      onFocus={(event) => {
        if (!isDisabled) setFocused(true);
        onFocus?.(event);
      }}
      onBlur={(event) => {
        setFocused(false);
        onBlur?.(event);
      }}
      accessibilityLabel={label}
      accessibilityHint={error ?? hint}
      style={[
        styles.inputBase,
        variantInputStyle,
        { minHeight: resolvedMinHeight },
        hasToggle ? styles.inputWithToggle : null,
        leadingIcon ? { paddingLeft: 38 } : null,
        isDisabled ? styles.inputDisabled : null,
        !isDisabled && focused ? styles.inputFocused : null,
        error ? styles.inputError : null,
      ]}
    />
  );

  return (
    <View style={variant === "soft" ? styles.containerSoft : styles.containerForm}>
      <Text style={variant === "soft" ? styles.labelSoft : styles.labelForm}>{label}</Text>
      {hasToggle || leadingIcon ? (
        <View style={styles.inputWrap}>
          {inputElement}
          {leadingIcon ? <View pointerEvents="none" style={{ position: "absolute", left: 12 }}><Icon name={leadingIcon} size={16} color={colors.info} /></View> : null}
          {hasToggle ? <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${revealed ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`}
            disabled={isDisabled}
            onPress={() => setRevealed((prev) => !prev)}
            style={styles.toggleButton}
          >
            <Icon name={revealed ? "visibility_off" : "visibility"} size={18} color={colors.textMuted} />
          </Pressable> : null}
        </View>
      ) : (
        inputElement
      )}
      {error ? (
        <View style={styles.errorRow}>
          <Icon name="error" size={12} color={colors.danger} />
          <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={styles.error}>
            Lỗi: {error}
          </Text>
        </View>
      ) : hint ? (
        <Text style={variant === "soft" ? styles.hintSoft : variant === "paper" ? styles.hintPaper : styles.hintForm}>
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  containerSoft: { gap: spacing.xs },
  containerForm: { gap: 6 },
  labelSoft: { ...typography.sectionLabel, color: colors.text },
  labelForm: { ...typography.micro, color: colors.textMuted },
  inputWrap: { position: "relative", justifyContent: "center" },
  inputBase: {
    borderWidth: 1,
    color: colors.text,
  },
  inputSoft: {
    fontFamily: fonts.semiBold,
    fontSize: 12.5,
    lineHeight: 18,
    backgroundColor: colors.field,
    borderColor: colors.rule,
    borderRadius: radius.field,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputSoftMultiline: {
    fontFamily: fonts.regular,
    fontSize: 12,
    lineHeight: 17.5,
    borderRadius: 10,
    paddingHorizontal: 11,
    paddingVertical: 9,
  },
  inputForm: {
    ...typography.field,
    backgroundColor: colors.card,
    borderColor: colors.divider,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  inputPaper: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 17,
    backgroundColor: colors.paperNote,
    borderColor: colors.paperNoteBorder,
    borderRadius: 16,
    paddingHorizontal: 13,
    paddingVertical: 11,
  },
  inputWithToggle: { paddingRight: minTouchSize },
  inputDisabled: { backgroundColor: colors.surface, color: colors.textMuted },
  // primary on field/card: >= 4.5:1 (AA, DECISIONS 14/12/2026).
  inputFocused: { borderColor: colors.primary, borderWidth: 1.3 },
  inputError: { borderColor: colors.danger, borderWidth: 1.3 },
  toggleButton: {
    position: "absolute",
    right: 0,
    minWidth: minTouchSize,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
  },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
  error: { fontFamily: fonts.semiBold, fontSize: 10.5, lineHeight: 15, color: colors.danger, flex: 1 },
  hintSoft: { fontFamily: fonts.regular, fontSize: 9.5, lineHeight: 13.5, color: colors.textMuted },
  hintForm: { ...typography.meta, color: colors.textMuted },
  hintPaper: { fontFamily: fonts.medium, fontSize: 9.5, lineHeight: 13.5, color: colors.textMuted },
});
