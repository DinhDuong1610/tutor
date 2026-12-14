import { useState, type ReactNode } from "react";
import { ActivityIndicator, Pressable, StyleSheet, Text, type StyleProp, type ViewStyle } from "react-native";
import { colors, fonts, minTouchSize, radius, shadows, spacing, typography } from "./theme";

export type ButtonVariant = "primary" | "secondary" | "neutral" | "outline" | "dangerOutline";
export type ButtonSize = "sm" | "md" | "lg";

export type ButtonProps = {
  title?: string;
  /** Alias for `title` per Figma v2 `components.md`. */
  label?: string;
  onPress: () => void;
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Appends ` ›` to the visible label when not already present. */
  trailingChevron?: boolean;
  icon?: ReactNode;
  fullWidth?: boolean;
  /** While a command is being sent: shows progress and ignores presses. */
  busy?: boolean;
  /** Alias for `busy` per Figma v2 `components.md`. */
  loading?: boolean;
  disabled?: boolean;
  /** Uses `textMuted` on `neutral` back-out actions ("Từ chối", "Hủy", "Rút đề nghị"). */
  mutedText?: boolean;
  /** Keeps the label on one line (used in `StickyActionBar`). */
  singleLine?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** How far a tactile button sinks when pressed: the height of its paper edge (Figma 87:248). */
const PRESS_DEPTH: Record<ButtonVariant, number> = {
  primary: 3,
  secondary: 2.5,
  outline: 2.5,
  neutral: 0,
  dangerOutline: 0,
};

const SIZE_HIT_SLOP: Record<ButtonSize, { top: number; bottom: number } | undefined> = {
  lg: undefined,
  md: { top: 4, bottom: 4 },
  sm: { top: 8, bottom: 8 },
};

/**
 * Figma v2 tactile and paper buttons (`87:248`, `components.md`, FK-16). Supports `primary`,
 * `secondary`, `neutral`, `outline`, and `dangerOutline` in `sm`/`md`/`lg` sizes with tactile sink
 * on press, AA focus border, and flat `surface` disabled state.
 */
export function Button({
  title,
  label,
  onPress,
  variant = "primary",
  size = "lg",
  trailingChevron = false,
  icon,
  fullWidth = false,
  busy = false,
  loading = false,
  disabled = false,
  mutedText = false,
  singleLine = false,
  style,
}: ButtonProps) {
  const [focused, setFocused] = useState(false);
  const rawTitle = title ?? label ?? "";
  const displayTitle = trailingChevron && !rawTitle.endsWith("›") ? `${rawTitle} ›` : rawTitle;
  const isBusy = busy || loading;
  const inactive = isBusy || disabled;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={displayTitle}
      accessibilityState={{ disabled: inactive, busy: isBusy }}
      disabled={inactive}
      hitSlop={SIZE_HIT_SLOP[size]}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        buttonStyle(variant, pressed, inactive, size, focused),
        fullWidth && styles.fullWidth,
        style,
      ]}
    >
      {isBusy ? <ActivityIndicator color={colors.textMuted} /> : icon}
      <Text
        numberOfLines={singleLine ? 1 : undefined}
        ellipsizeMode={singleLine ? "tail" : undefined}
        style={[
          sizeTextStyle(variant, size),
          { color: textColor(variant, inactive, mutedText) },
        ]}
      >
        {displayTitle}
      </Text>
    </Pressable>
  );
}

function sizeTextStyle(variant: ButtonVariant, size: ButtonSize) {
  if (size === "sm") return styles.textSm;
  if (size === "md") return styles.textMd;
  if (variant === "outline") return styles.textOutlineLg;
  return styles.textLg;
}

function textColor(variant: ButtonVariant, inactive: boolean, mutedText: boolean) {
  if (inactive) return colors.textMuted;
  if (variant === "primary") return colors.onPrimary;
  if (variant === "dangerOutline") return colors.danger;
  if (variant === "neutral" && mutedText) return colors.textMuted;
  return colors.text;
}

/** The look of the button for a press state; exported so the pressed look can be tested. */
export function buttonStyle(
  variant: ButtonVariant,
  pressed: boolean,
  inactive: boolean,
  size: ButtonSize = "lg",
  focused = false,
) {
  const sizeStyle = size === "sm" ? styles.sizeSm : size === "md" ? styles.sizeMd : styles.sizeLg;
  const focusStyle = focused ? styles.focused : null;
  if (inactive) return [styles.base, sizeStyle, styles.inactive, focusStyle];

  const depth = PRESS_DEPTH[variant];
  const variantStyle =
    variant === "primary"
      ? styles.primary
      : variant === "secondary"
        ? styles.secondary
        : variant === "neutral"
          ? styles.neutral
          : variant === "outline"
            ? styles.outline
            : styles.dangerOutline;

  const pressedStyle = pressed
    ? [
        depth > 0 && { transform: [{ translateY: depth }], boxShadow: "none" as const },
        variant === "primary" && styles.primaryPressed,
        (variant === "neutral" || variant === "outline") && styles.paperPressed,
        variant === "dangerOutline" && styles.dangerPressed,
      ]
    : null;

  return [styles.base, sizeStyle, variantStyle, pressedStyle, focusStyle];
}

const styles = StyleSheet.create({
  base: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
  },
  fullWidth: {
    width: "100%",
  },
  sizeLg: {
    minHeight: minTouchSize,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
    marginBottom: PRESS_DEPTH.primary,
    borderRadius: radius.button,
  },
  sizeMd: {
    minHeight: 40,
    paddingHorizontal: 13,
    paddingVertical: 9,
    marginBottom: PRESS_DEPTH.secondary,
    borderRadius: radius.md,
  },
  sizeSm: {
    minHeight: 32,
    paddingHorizontal: 11,
    paddingVertical: spacing.sm,
    marginBottom: 2,
    borderRadius: radius.field,
  },
  // onPrimary on primary: 5.37:1 (02-nen-thiet-ke.md, Mobile v2).
  primary: { backgroundColor: colors.primary, boxShadow: shadows.tactilePrimary },
  // onPrimary on primaryPressed: 7.29:1.
  primaryPressed: { backgroundColor: colors.primaryPressed },
  // text on secondarySurface: 11.40:1.
  secondary: { backgroundColor: colors.secondarySurface, boxShadow: shadows.tactileSecondary },
  neutral: { backgroundColor: colors.field, borderWidth: 1.2, borderColor: colors.cardBorder },
  outline: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, boxShadow: shadows.tactileSecondary },
  dangerOutline: { backgroundColor: colors.card, borderWidth: 1.2, borderColor: colors.dangerBorder },
  paperPressed: { backgroundColor: colors.surface },
  dangerPressed: { backgroundColor: colors.dangerSurface },
  // textMuted on surface: 5.44:1; the border edge on surface: 3.53:1 (3:1 asked for edges).
  inactive: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  focused: { borderWidth: 2, borderColor: colors.primary },
  textLg: { ...typography.buttonLg, flexShrink: 1, textAlign: "center" },
  textOutlineLg: { ...typography.bodyStrong, flexShrink: 1, textAlign: "center" },
  textMd: { fontFamily: fonts.bold, fontSize: 12.5, lineHeight: 17.5, flexShrink: 1, textAlign: "center" },
  textSm: { ...typography.buttonSm, flexShrink: 1, textAlign: "center" },
});
