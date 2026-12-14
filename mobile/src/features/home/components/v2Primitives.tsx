import type { ReactNode } from "react";
import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View, type StyleProp, type ViewStyle } from "react-native";
import { Icon, type IconName } from "@/shared/ui/Icon";
import { colors, fonts, radius, shadows } from "@/shared/ui/theme";

export type SectionRight = {
  kind: "link" | "badge" | "note";
  text: string;
  tone?: "accent" | "success" | "info" | "neutral";
};

type SectionHeadingProps = {
  label: string;
  /** Optional readable title for screen readers when `label` is rendered in uppercase. */
  accessibilityLabel?: string;
  number?: string;
  right?: SectionRight;
  onPressRight?: () => void;
  rightAccessibilityLabel?: string;
};

/**
 * Figma v2 `SectionHeader` & `NumberedSectionHeader` (`components.md` lines 277-284, `139:1092`).
 * Supports numbered badge, uppercase section label, `#DFD3C2` rule, and right link/badge/note.
 */
export function SectionHeading({
  label,
  accessibilityLabel,
  number,
  right,
  onPressRight,
  rightAccessibilityLabel,
}: SectionHeadingProps) {
  const badgePalette =
    right?.tone === "success"
      ? [colors.successSoft, colors.successStrong]
      : right?.tone === "info"
        ? [colors.infoSurface, colors.secondaryText]
        : right?.tone === "neutral"
          ? [colors.field, colors.textMuted]
          : [colors.accentSoft, colors.primary];

  return (
    <View style={styles.sectionRow}>
      {number ? (
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={styles.sectionNumberBox}
        >
          <Text style={styles.sectionNumberText}>{number}</Text>
        </View>
      ) : null}
      <Text
        accessibilityRole="header"
        accessibilityLabel={accessibilityLabel}
        style={styles.sectionLabel}
      >
        {label}
      </Text>
      <View style={styles.sectionRule} />
      {right ? (
        right.kind === "link" && onPressRight ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={rightAccessibilityLabel ?? right.text}
            hitSlop={{ top: 16, bottom: 16, left: 10, right: 10 }}
            onPress={onPressRight}
            style={styles.sectionLinkTouch}
          >
            {({ pressed }) => (
              <Text
                style={[
                  styles.sectionLink,
                  right.tone === "info" && { color: colors.secondaryText },
                  pressed && { textDecorationLine: "underline" },
                ]}
              >
                {right.text}
              </Text>
            )}
          </Pressable>
        ) : right.kind === "badge" ? (
          <View style={[styles.sectionBadge, { backgroundColor: badgePalette[0] }]}>
            <Text style={[styles.sectionBadgeText, { color: badgePalette[1] }]}>{right.text}</Text>
          </View>
        ) : (
          <Text style={styles.sectionNote}>{right.text}</Text>
        )
      ) : null}
    </View>
  );
}

export type FilterOption<K extends string> = {
  key: K;
  label: string;
};

/**
 * Figma v2 `FilterChips` (`components.md` lines 353-357, `155:1346`, `166:1756`, `166:2253`):
 * horizontal scrollable pill filters with `text` selected fill and `minTouchSize`-compatible hitSlop.
 */
export function FilterChips<K extends string>({
  options,
  value,
  onChange,
  idleTone = "muted",
  accessibilityLabel = "Bộ lọc",
}: {
  options: readonly FilterOption<K>[];
  value: K;
  onChange: (key: K) => void;
  idleTone?: "text" | "muted";
  accessibilityLabel?: string;
}) {
  const [focusedKey, setFocusedKey] = useState<string | null>(null);
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={accessibilityLabel}
      contentContainerStyle={styles.filterRow}
    >
      {options.map((option) => {
        const selected = option.key === value;
        const focused = focusedKey === option.key;
        return (
          <Pressable
            key={option.key}
            accessibilityRole="tab"
            accessibilityLabel={option.label}
            accessibilityState={{ selected }}
            hitSlop={{ top: 10, bottom: 10 }}
            onPress={() => onChange(option.key)}
            onFocus={() => setFocusedKey(option.key)}
            onBlur={() => setFocusedKey((current) => (current === option.key ? null : current))}
            style={({ pressed }) => [
              styles.filterChip,
              selected ? styles.filterChipSelected : styles.filterChipIdle,
              pressed && !selected && { backgroundColor: colors.surface },
              focused && { borderWidth: 2, borderColor: colors.primary },
            ]}
          >
            <Text
              numberOfLines={1}
              style={[
                styles.filterText,
                selected
                  ? styles.filterTextSelected
                  : idleTone === "text"
                    ? styles.filterTextIdleDark
                    : styles.filterTextIdleMuted,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

/** White paper sheet container (`components.md` line 265, radius 18, `cardBorder`, `shadows.paper`). */
export function PaperSheet({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.sheet, style]}>{children}</View>;
}

/** 1dp horizontal rule between items inside a `PaperSheet` (`colors.rule`). */
export function SheetDivider() {
  return <View style={styles.sheetDivider} />;
}

/** Figma v2 `PaperNote` (`components.md` lines 250-252): warm `#FFFBF2` note card without washi tape. */
export function PaperNote({
  body,
  meta,
  children,
  style,
}: {
  body?: string;
  meta?: string;
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.paperNote, style]}>
      {body ? <Text style={styles.paperNoteBody}>{body}</Text> : null}
      {children}
      {meta ? <Text style={styles.paperNoteMeta}>{meta}</Text> : null}
    </View>
  );
}

/** Figma v2 `TrustNote` (`components.md` lines 307-308): subtle icon + reassurance line. */
export function TrustNote({
  text,
  icon = "verified_fill",
}: {
  text: string;
  icon?: IconName;
}) {
  return (
    <View style={styles.trustRow}>
      <Icon name={icon} size={14} color={colors.textMuted} />
      <Text style={styles.trustText}>{text}</Text>
    </View>
  );
}

/** Decorative paper avatar badge with initials (no fake photos; hidden from screen readers). */
export function AvatarBadge({
  name,
  size = 40,
  tone = "accent",
}: {
  name: string;
  size?: number;
  tone?: "accent" | "info" | "success" | "neutral";
}) {
  const displayName = name.replace(/^(?:\s*\[[^\]]*\])+\s*/, "").trim();
  const parts = displayName.split(/\s+/).filter(Boolean);
  const initials =
    parts.length >= 2
      ? `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase()
      : displayName.slice(0, 2).toUpperCase() || "TB";
  const palette =
    tone === "info"
      ? [colors.infoSurface, colors.secondaryText]
      : tone === "success"
        ? [colors.successSoft, colors.successStrong]
        : tone === "neutral"
          ? [colors.field, colors.textMuted]
          : [colors.accentSoft, colors.primary];

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={[
        styles.avatar,
        {
          width: size,
          height: size,
          borderRadius: Math.round(size * 0.3),
          backgroundColor: palette[0],
        },
      ]}
    >
      <Text
        style={[
          styles.avatarText,
          {
            fontSize: Math.max(11, Math.round(size * 0.34)),
            lineHeight: Math.max(15, Math.round(size * 0.45)),
            color: palette[1],
          },
        ]}
      >
        {initials}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  sectionRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  sectionNumberBox: {
    backgroundColor: colors.accentSoft,
    borderRadius: 5,
    paddingVertical: 1.5,
    paddingHorizontal: 5,
  },
  sectionNumberText: {
    fontFamily: fonts.extraBold,
    fontSize: 9.5,
    lineHeight: 13.5,
    color: colors.primary,
  },
  sectionLabel: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.text,
    flexShrink: 1,
  },
  sectionRule: { flex: 1, height: 1, backgroundColor: colors.ruleStrong },
  sectionLinkTouch: { minHeight: 16, justifyContent: "center" },
  sectionLink: {
    fontFamily: fonts.bold,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.primary,
  },
  sectionBadge: {
    borderRadius: radius.full,
    paddingVertical: 2,
    paddingHorizontal: 7,
  },
  sectionBadgeText: {
    fontFamily: fonts.bold,
    fontSize: 9.5,
    lineHeight: 13.5,
  },
  sectionNote: {
    fontFamily: fonts.semiBold,
    fontSize: 10,
    lineHeight: 14,
    color: colors.textMuted,
  },
  filterRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 2 },
  filterChip: {
    minHeight: 28,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  filterChipSelected: {
    backgroundColor: colors.text,
    borderColor: colors.text,
  },
  filterChipIdle: {
    backgroundColor: colors.card,
    borderColor: colors.cardBorder,
  },
  filterText: {
    fontSize: 10.5,
    lineHeight: 15,
  },
  filterTextSelected: {
    fontFamily: fonts.bold,
    color: colors.onPrimary,
  },
  filterTextIdleDark: {
    fontFamily: fonts.medium,
    color: colors.text,
  },
  filterTextIdleMuted: {
    fontFamily: fonts.medium,
    color: colors.textMuted,
  },
  sheet: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.lg,
    paddingVertical: 4,
    paddingHorizontal: 13,
    boxShadow: shadows.paper,
  },
  sheetDivider: {
    height: 1,
    backgroundColor: colors.rule,
  },
  paperNote: {
    backgroundColor: colors.paperNote,
    borderWidth: 1,
    borderColor: colors.paperNoteBorder,
    borderRadius: 16,
    paddingVertical: 11,
    paddingHorizontal: 13,
    gap: 5,
  },
  paperNoteBody: {
    fontFamily: fonts.regular,
    fontSize: 11.5,
    lineHeight: 17,
    color: colors.text,
  },
  paperNoteMeta: {
    fontFamily: fonts.medium,
    fontSize: 10,
    lineHeight: 14.5,
    color: colors.textMuted,
  },
  trustRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    paddingHorizontal: 4,
  },
  trustText: {
    fontFamily: fonts.medium,
    fontSize: 10.5,
    lineHeight: 15,
    color: colors.textMuted,
    flex: 1,
  },
  avatar: {
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: colors.cardBorder,
    flexShrink: 0,
  },
  avatarText: {
    fontFamily: fonts.extraBold,
  },
});
