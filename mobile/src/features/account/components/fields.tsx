import { useState } from "react";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Pressable, StyleSheet, Text, View, type TextInputProps } from "react-native";
import { FormTextField } from "@/shared/form/FormTextField";
import { Icon } from "@/shared/ui/Icon";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";

type InputProps = Pick<TextInputProps, "secureTextEntry" | "autoComplete" | "autoCapitalize" | "keyboardType" | "inputMode">;

/**
 * FormTextField with the input options an account form needs: email keyboard, hidden password,
 * autofill hints. The value is never logged. A hidden password gets a "Hiện ..." button instead of
 * a second "type it again" field (handoff TB-10, Q9).
 */
export function AccountTextField<T extends FieldValues>({
  control,
  name,
  label,
  hint,
  secureTextEntry,
  ...input
}: { control: Control<T>; name: Path<T>; label: string; hint?: string } & InputProps) {
  const [revealed, setRevealed] = useState(false);
  return (
    <View style={styles.group}>
      <FormTextField
        {...input}
        control={control}
        name={name}
        label={label}
        hint={hint}
        secureTextEntry={secureTextEntry === true && !revealed}
      />
      {secureTextEntry ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${revealed ? "Ẩn" : "Hiện"} ${label.toLowerCase()}`}
          onPress={() => setRevealed((value) => !value)}
          style={styles.reveal}
        >
          <Text style={styles.revealText}>{revealed ? "Ẩn" : "Hiện"} {label.toLowerCase()}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

/** `description` is a second line under the label, read out with it (AUTH01 role cards). */
type Option<V extends string> = { value: V; label: string; description?: string };

/** One choice from a short list. Selection is shown by a mark and announced, not only by color. */
export function RadioField<T extends FieldValues, V extends string>({
  control,
  name,
  label,
  options,
  layout = "list",
}: {
  control: Control<T>;
  name: Path<T>;
  label: string;
  options: readonly Option<V>[];
  /** `tiles`: v2 role cards side by side (Figma 166:2911), wrapping under each other when text is large. */
  layout?: "list" | "tiles";
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.group}>
          <Text style={styles.label}>{label}</Text>
          <View style={layout === "tiles" ? styles.tiles : styles.group}>
            {options.map((option) => (
              <Choice
                key={option.value}
                role="radio"
                label={option.label}
                description={option.description}
                selected={field.value === option.value}
                onPress={() => field.onChange(option.value)}
                tile={layout === "tiles"}
              />
            ))}
          </View>
          <FieldError message={fieldState.error?.message} />
        </View>
      )}
    />
  );
}

/** A yes or no agreement, such as accepting the terms. */
export function CheckboxField<T extends FieldValues>({
  control,
  name,
  label,
}: { control: Control<T>; name: Path<T>; label: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <View style={styles.group}>
          <Choice role="checkbox" label={label} selected={field.value === true} onPress={() => field.onChange(field.value !== true)} />
          <FieldError message={fieldState.error?.message} />
        </View>
      )}
    />
  );
}

function Choice({
  role,
  label,
  description,
  selected,
  onPress,
  tile = false,
}: { role: "radio" | "checkbox"; label: string; description?: string; selected: boolean; onPress: () => void; tile?: boolean }) {
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityLabel={description ? `${label}. ${description}` : label}
      accessibilityState={{ checked: selected }}
      onPress={onPress}
      style={[styles.choice, tile && styles.tile, tile && selected && styles.tileSelected]}
    >
      {tile ? null : <Mark role={role} selected={selected} />}
      <View style={styles.choiceBody}>
        <View style={styles.choiceTitle}>
          <Text style={[styles.choiceText, tile && styles.tileText, tile && selected && styles.tileTextSelected]}>{label}</Text>
          {/* A selected tile has a tick as well as its colour and edge. */}
          {tile && selected ? <Icon name="check" color={colors.primary} size={18} /> : null}
        </View>
        {description ? <Text style={styles.description}>{description}</Text> : null}
      </View>
    </Pressable>
  );
}

/**
 * The drawn mark of a radio or a checkbox (v2 `Terms` box, Figma 166:2939). A ticked box is `primary`,
 * not Figma's green: `success` is kept for states (`02-nen-thiet-ke.md`).
 */
function Mark({ role, selected }: { role: "radio" | "checkbox"; selected: boolean }) {
  if (role === "radio") {
    return <View style={[styles.radio, selected && styles.radioSelected]}>{selected ? <View style={styles.radioDot} /> : null}</View>;
  }
  return (
    <View style={[styles.box, selected && styles.boxSelected]}>
      {selected ? <Icon name="check" color={colors.onPrimary} size={16} /> : null}
    </View>
  );
}

function FieldError({ message }: { message?: string }) {
  return message ? (
    <Text accessibilityRole="alert" style={styles.error}>
      Lỗi: {message}
    </Text>
  ) : null;
}

const styles = StyleSheet.create({
  group: { gap: spacing.xs },
  reveal: { minHeight: minTouchSize, minWidth: minTouchSize, justifyContent: "center", alignSelf: "flex-start" },
  revealText: { ...typography.label, color: colors.primary },
  label: { ...typography.label, color: colors.text },
  choice: { minHeight: minTouchSize, minWidth: minTouchSize, flexDirection: "row", alignItems: "center", gap: spacing.sm },
  tiles: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  // The unselected edge is `border` (3:1), so each tile reads as a control.
  tile: { flexGrow: 1, flexBasis: 140, padding: spacing.sm, borderRadius: radius.lg, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card },
  tileSelected: { borderColor: colors.primary, backgroundColor: colors.accentSurface },
  choiceBody: { flexShrink: 1, gap: spacing.xs },
  choiceTitle: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  choiceText: { ...typography.body, color: colors.text, flexShrink: 1 },
  tileText: { ...typography.bodyStrong },
  // primary on accentSurface: 4.64:1.
  tileTextSelected: { fontFamily: fonts.bold, color: colors.primary },
  radio: { width: 20, height: 20, borderRadius: radius.full, borderWidth: 1.5, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  radioSelected: { borderColor: colors.primary, borderWidth: 2 },
  radioDot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: colors.primary },
  box: { width: 20, height: 20, borderRadius: radius.sm, borderWidth: 1.5, borderColor: colors.border, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" },
  boxSelected: { borderColor: colors.primary, backgroundColor: colors.primary },
  description: { ...typography.caption, color: colors.textMuted },
  error: { ...typography.caption, color: colors.danger },
});
