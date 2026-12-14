import { StyleSheet, Text, View } from "react-native";
import { Icon } from "./Icon";
import { colors, fonts, radius, spacing, typography } from "./theme";

const KNOWN_CODES: Record<string, string> = {
  MATH8_ALGEBRA: "Toán 8, đại số",
  SELF_DECLARED: "Tự khai",
  VERIFIED: "Đã xác minh",
  PENDING: "Đang chờ xác minh",
  NEEDS_INFO: "Cần bổ sung",
  REJECTED: "Chưa được duyệt",
};

const RAW_CODE_TOKEN = /\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g;

/** Maps a raw verification/subject scope code into Vietnamese, never returning raw enum codes. */
export function formatVerificationScope(scope: string): string {
  const trimmed = scope.trim();
  if (!trimmed) return "";
  if (KNOWN_CODES[trimmed]) return KNOWN_CODES[trimmed];
  return trimmed.replace(RAW_CODE_TOKEN, (token) => KNOWN_CODES[token] ?? "phạm vi đã kiểm");
}

/** Sanitizes verification display text so raw enum/scope codes never leak to the UI (FK-16). */
export function formatVerificationText(text: string, kind: "verified" | "self" = "verified"): string {
  const trimmed = text.trim();
  if (!trimmed) {
    return kind === "verified" ? "Đã xác minh theo phạm vi đăng ký" : "Thông tin tự khai";
  }
  if (/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+$/.test(trimmed)) {
    return KNOWN_CODES[trimmed] ?? (kind === "verified" ? "Đã xác minh theo phạm vi đăng ký" : "Thông tin tự khai");
  }
  return trimmed.replace(RAW_CODE_TOKEN, (token) => KNOWN_CODES[token] ?? "phạm vi đã kiểm");
}

type Props = {
  /** "verified": a scope checked against evidence; "self": what the tutor declared (FR-07, BR07). */
  kind: "verified" | "self";
  text?: string;
  /** Optional raw scope code (e.g. `MATH8_ALGEBRA`), formatted to Vietnamese without leaking raw codes. */
  scope?: string;
  /** `"inline"` (default, PH06) or `"pill"` (PH07 / GS02 green pill). */
  variant?: "inline" | "pill";
};

/**
 * Figma `VerificationLabel` (FK-16, PH06/PH07/GS02). The two kinds differ by icon shape as well as
 * color (`02`), and any raw contract/enum code is formatted to Vietnamese before display.
 */
export function VerificationLabel({ kind, text, scope, variant = "inline" }: Props) {
  const verified = kind === "verified";
  const resolvedText =
    scope !== undefined && !text
      ? verified
        ? `Đã xác minh: ${formatVerificationScope(scope)}`
        : formatVerificationScope(scope)
      : formatVerificationText(text ?? "", kind);

  if (variant === "pill") {
    return (
      <View style={[styles.pill, verified ? styles.pillVerified : styles.pillSelf]}>
        <Icon
          name={verified ? "verified_fill" : "person_fill"}
          size={12}
          color={verified ? colors.successStrong : colors.textMuted}
        />
        <Text style={[styles.pillText, { color: verified ? colors.successStrong : colors.textMuted }]}>
          {resolvedText}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.row}>
      <Icon
        name={verified ? "verified_fill" : "person_fill"}
        size={16}
        color={verified ? colors.successStrong : colors.textMuted}
      />
      <Text style={[styles.text, { color: verified ? colors.successStrong : colors.textMuted }]}>
        {resolvedText}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.xs, maxWidth: "100%" },
  text: { ...typography.label, flexShrink: 1 },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    paddingVertical: 2.5,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    maxWidth: "100%",
  },
  pillVerified: {
    backgroundColor: colors.successSoft,
    borderColor: colors.successBorder,
  },
  pillSelf: {
    backgroundColor: colors.field,
    borderColor: colors.rule,
  },
  pillText: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    lineHeight: 15,
    flexShrink: 1,
  },
});
