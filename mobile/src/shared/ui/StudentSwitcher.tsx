import { useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { colors, fonts, minTouchSize, radius, shadows, spacing, typography } from "./theme";

export type StudentChoice = {
  id: string;
  /** "{tên}, lớp {lớp}" on the bar. */
  label: string;
  name: string;
  /** Second line of the choice in the sheet. */
  detail: string;
};

export type StudentChipProps = {
  name: string;
  grade: string | number;
  onPress?: () => void;
  disabled?: boolean;
  accessibilityLabel?: string;
};

/**
 * Compact student selector chip for `BrandHeader` on top-level parent screens (Figma `139:1075`,
 * `StudentChip.png`, FK-16). Hides the chevron and disables presses when `disabled` (single child).
 */
export function StudentChip({ name, grade, onPress, disabled = false, accessibilityLabel }: StudentChipProps) {
  const [focused, setFocused] = useState(false);
  const gradeLabel = typeof grade === "number" ? `Lớp ${grade}` : grade;
  const label = accessibilityLabel ?? (disabled ? `${name}, ${gradeLabel}` : `Đổi con. Đang xem ${name}, ${gradeLabel.toLowerCase()}`);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled || !onPress}
      hitSlop={{ top: 4, bottom: 4 }}
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        styles.chip,
        pressed && !disabled && styles.chipPressed,
        focused && styles.chipFocused,
      ]}
    >
      <Icon name="person" size={16} color={colors.textMuted} />
      <View style={styles.chipText}>
        <Text numberOfLines={1} style={styles.chipName}>
          {name}
        </Text>
        <Text numberOfLines={1} style={styles.chipGrade}>
          {gradeLabel}
        </Text>
      </View>
      {disabled ? null : <Icon name="expand_more" size={14} color={colors.textMuted} />}
    </Pressable>
  );
}

/**
 * Read-only student pill for child-scoped sub-screens (PH04, PH05, PH07, PH08; Figma `166:1658`).
 */
export function StudentPill({ name, grade, dotTone = "success" }: { name: string; grade?: string | number; dotTone?: "success" | "accent" }) {
  const gradeLabel = grade === undefined ? "" : typeof grade === "number" ? ` · Lớp ${grade}` : ` · ${grade}`;
  return (
    <View style={styles.pill}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.pillDot, dotTone === "accent" ? styles.pillDotAccent : styles.pillDotSuccess]}
      />
      <Text numberOfLines={1} style={styles.pillText}>
        {`${name}${gradeLabel}`}
      </Text>
    </View>
  );
}

type Props = {
  choices: readonly StudentChoice[];
  selectedId: string;
  onSelect: (studentId: string) => void;
  /** "Quản lý hồ sơ các con" (PH02). */
  onManage: () => void;
  /** Optional handler for "+ Thêm hồ sơ con khác" in the v2 chip sheet; defaults to `onManage`. */
  onAddStudent?: () => void;
  /** `"bar"` keeps the legacy full-width strip; `"chip"` renders the v2 `StudentChip` + v2 sheet. */
  variant?: "bar" | "chip";
  /** Disables opening the chip when there is only one child and adding isn't offered. */
  disabled?: boolean;
};

/**
 * Student switcher (`StudentSwitcher` bar or v2 `StudentChip` + bottom sheet, `components.md` &
 * `DECISIONS.md` 14/12/2026). Defaults to `"bar"` so existing screens keep working until U2a moves
 * top-level parent headers to `StudentChip`.
 */
export function StudentSwitcher({
  choices,
  selectedId,
  onSelect,
  onManage,
  onAddStudent,
  variant = "bar",
  disabled = false,
}: Props) {
  const [open, setOpen] = useState(false);
  const selected = choices.find((choice) => choice.id === selectedId) ?? choices[0];
  const isChip = variant === "chip";
  const gradeFromLabel = selected.label.includes(", ") ? selected.label.split(", ").slice(1).join(", ") : selected.detail;
  const formattedGrade = gradeFromLabel.replace(/^lớp\s+/i, "Lớp ").replace(/\.$/, "");

  return (
    <>
      {isChip ? (
        <StudentChip
          name={selected.name}
          grade={formattedGrade}
          disabled={disabled}
          accessibilityLabel={`Đổi con. Đang xem ${selected.label}`}
          onPress={() => setOpen(true)}
        />
      ) : (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Đổi con. Đang xem ${selected.label}`}
          onPress={() => setOpen(true)}
          style={({ pressed }) => barStyle(pressed)}
        >
          {/* "Đang xem" gets the full width so it stays on one line at 200% (Đính, #192, frame 18:688). */}
          <Text style={styles.caption}>Đang xem</Text>
          <View style={styles.currentRow}>
            <Text style={styles.name}>{selected.label}</Text>
            <View style={styles.changeRow}>
              <Text style={styles.change}>Đổi con</Text>
              <Icon name="expand_more" color={colors.primary} />
            </View>
          </View>
        </Pressable>
      )}

      <Modal visible={open} transparent animationType="slide" onRequestClose={() => setOpen(false)}>
        <View style={styles.backdrop}>
          <View style={styles.scrim} />
          <Pressable accessibilityRole="button" accessibilityLabel="Đóng bảng chọn con" style={styles.dismiss} onPress={() => setOpen(false)} />
          <SafeAreaView edges={["bottom"]} style={isChip ? styles.sheetV2 : styles.sheet}>
            {/* Drag handle as in Figma 18:471; drawing only, the sheet closes by Back or the scrim. */}
            <View testID="sheet-handle" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.handle} />
            <ScrollView contentContainerStyle={styles.sheetContent}>
              <Text accessibilityRole="header" style={styles.sheetTitle}>
                Chọn con
              </Text>
              <View accessibilityRole="radiogroup" style={isChip ? styles.choicesV2 : styles.choices}>
                {choices.map((choice, index) => {
                  const checked = choice.id === selected.id;
                  if (isChip) {
                    return (
                      <Pressable
                        key={choice.id}
                        accessibilityRole="radio"
                        accessibilityState={{ checked }}
                        accessibilityLabel={`${choice.name}. ${choice.detail}`}
                        onPress={() => {
                          onSelect(choice.id);
                          setOpen(false);
                        }}
                        style={({ pressed }) => [
                          styles.chipRow,
                          index > 0 && styles.chipRowDivider,
                          pressed && styles.chipRowPressed,
                        ]}
                      >
                        <View style={[styles.chipAvatar, checked && styles.chipAvatarChecked]}>
                          <Icon name="person" size={18} color={checked ? colors.primary : colors.textMuted} />
                        </View>
                        <View style={styles.chipRowText}>
                          <Text style={styles.chipRowName}>{choice.name}</Text>
                          <Text style={styles.chipRowDetail}>{choice.detail}</Text>
                        </View>
                        {checked ? <Icon name="check" size={18} color={colors.primary} /> : null}
                      </Pressable>
                    );
                  }
                  return (
                    <Pressable
                      key={choice.id}
                      accessibilityRole="radio"
                      accessibilityState={{ checked }}
                      accessibilityLabel={`${choice.name}. ${choice.detail}`}
                      onPress={() => {
                        onSelect(choice.id);
                        setOpen(false);
                      }}
                      style={({ pressed }) => choiceStyle(checked, pressed)}
                    >
                      <View style={[styles.radio, checked && styles.radioChecked]}>
                        {checked ? <View style={styles.radioDot} /> : null}
                      </View>
                      <View style={styles.choiceText}>
                        <Text style={styles.choiceName}>{choice.name}</Text>
                        <Text style={styles.caption}>{choice.detail}</Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
              {isChip ? (
                <>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="+ Thêm hồ sơ con khác"
                  onPress={() => {
                    setOpen(false);
                    (onAddStudent ?? onManage)();
                  }}
                  style={({ pressed }) => [styles.dashedAdd, pressed && styles.dashedAddPressed]}
                >
                  <Text style={styles.dashedAddText}>+ Thêm hồ sơ con khác</Text>
                </Pressable>
                <Button
                  variant="neutral"
                  title="Quản lý hồ sơ các con"
                  onPress={() => {
                    setOpen(false);
                    onManage();
                  }}
                />
                </>
              ) : (
                <>
                  <Text style={styles.caption}>Chọn con khác sẽ tải lại toàn bộ trang theo con đó.</Text>
                  <Button
                    variant="secondary"
                    title="Quản lý hồ sơ các con"
                    onPress={() => {
                      setOpen(false);
                      onManage();
                    }}
                  />
                </>
              )}
            </ScrollView>
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}

/** The bar for a press state; exported so the pressed look can be tested (like `buttonStyle`). */
export function barStyle(pressed: boolean) {
  return [styles.bar, pressed && styles.pressed];
}

/** A choice in the sheet for its checked and press states. */
export function choiceStyle(checked: boolean, pressed: boolean) {
  return [styles.choice, checked && styles.choiceChecked, pressed && styles.pressed];
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minHeight: 40,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
    boxShadow: shadows.paper,
    flexShrink: 1,
  },
  chipPressed: { backgroundColor: colors.surface },
  chipFocused: { borderWidth: 2, borderColor: colors.primary },
  chipText: { flexShrink: 1 },
  chipName: { ...typography.micro, lineHeight: 15, color: colors.text },
  chipGrade: { ...typography.micro, lineHeight: 15, color: colors.textMuted },
  pill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 5,
    paddingVertical: 4,
    paddingHorizontal: 9,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
  },
  pillDot: { width: 6, height: 6, borderRadius: radius.full },
  pillDotSuccess: { backgroundColor: colors.successStrong },
  pillDotAccent: { backgroundColor: colors.accent },
  pillText: { fontFamily: fonts.bold, fontSize: 10.5, lineHeight: 14, color: colors.text },
  // Full width with a divider below, as in Figma 18:471 (Đính, #192).
  bar: {
    minHeight: minTouchSize,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.divider,
  },
  // Pressed like the secondary button (#188), not see-through (Đính, #192).
  pressed: { backgroundColor: colors.infoSurface },
  currentRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  caption: { ...typography.caption, color: colors.textMuted },
  name: { ...typography.bodyStrong, color: colors.text, flex: 1 },
  changeRow: { flexDirection: "row", alignItems: "center", gap: spacing.xs },
  change: { ...typography.label, color: colors.primary },
  backdrop: { flex: 1, justifyContent: "flex-end" },
  scrim: { position: "absolute", top: 0, right: 0, bottom: 0, left: 0, backgroundColor: colors.text, opacity: 0.4 },
  dismiss: { flex: 1 },
  sheet: { maxHeight: "80%", backgroundColor: colors.background, borderTopLeftRadius: radius.md, borderTopRightRadius: radius.md },
  sheetV2: {
    maxHeight: "80%",
    backgroundColor: colors.card,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    boxShadow: shadows.float,
  },
  // Material 3 handle size (32×4), the same as the approved frame.
  handle: { alignSelf: "center", width: 32, height: 4, marginTop: spacing.sm, borderRadius: radius.full, backgroundColor: colors.border },
  sheetContent: { gap: spacing.md, padding: spacing.md },
  sheetTitle: { ...typography.heading, color: colors.text },
  choices: { gap: spacing.sm },
  choicesV2: {
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    backgroundColor: colors.card,
    paddingHorizontal: 14,
  },
  chipRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    minHeight: minTouchSize,
    paddingVertical: 11,
  },
  chipRowDivider: {
    borderTopWidth: 1,
    borderTopColor: colors.rule,
  },
  chipRowPressed: {
    backgroundColor: colors.field,
  },
  chipAvatar: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.field,
    alignItems: "center",
    justifyContent: "center",
  },
  chipAvatarChecked: {
    backgroundColor: colors.accentSoft,
  },
  chipRowText: { flex: 1, gap: 2 },
  chipRowName: { ...typography.rowTitle, color: colors.text },
  chipRowDetail: { ...typography.meta, color: colors.textMuted },
  dashedAdd: {
    minHeight: minTouchSize,
    borderRadius: 14,
    borderWidth: 1.2,
    borderStyle: "dashed",
    borderColor: colors.accent,
    backgroundColor: colors.warnSoft,
    paddingVertical: 12,
    paddingHorizontal: spacing.md,
    alignItems: "center",
    justifyContent: "center",
  },
  dashedAddPressed: { backgroundColor: colors.accentSoft },
  dashedAddText: { fontFamily: fonts.extraBold, fontSize: 12.5, lineHeight: 17.5, color: colors.primary },
  choice: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    minHeight: minTouchSize,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.sm,
  },
  choiceChecked: { borderColor: colors.primary, backgroundColor: colors.infoSurface },
  radio: { width: 20, height: 20, borderRadius: radius.full, borderWidth: 2, borderColor: colors.border, alignItems: "center", justifyContent: "center" },
  radioChecked: { borderColor: colors.primary },
  radioDot: { width: 10, height: 10, borderRadius: radius.full, backgroundColor: colors.primary },
  choiceText: { flex: 1, gap: spacing.xs },
  choiceName: { ...typography.bodyStrong, color: colors.text },
});
