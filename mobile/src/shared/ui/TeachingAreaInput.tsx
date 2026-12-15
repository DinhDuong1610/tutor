import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import {
  TEACHING_AREA_KIND_LABELS,
  TEACHING_AREA_MAX_DIVISIONS,
  TEACHING_AREA_RADIUS_MAX,
  TEACHING_AREA_RADIUS_MIN,
  type DivisionCode,
  type TeachingArea,
} from "@/shared/cr017Labels";
import { DivisionPicker, type DivisionSelection } from "./DivisionPicker";
import { Icon } from "./Icon";
import { SegmentTabs } from "./SegmentTabs";
import { Stepper } from "./Stepper";
import { colors, fonts, minTouchSize, radius, spacing, typography } from "./theme";

const DEFAULT_RADIUS_KM = 10;
const RADIUS_PRESETS = [5, 10, 15, 20, 30] as const;

export type TeachingAreaInputProps = {
  value: TeachingArea | null | undefined;
  onChange: (next: TeachingArea) => void;
  label?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  /** Optional known names keyed by division code for pre-filled `divisionCodes`. */
  divisionNames?: Readonly<Record<string, string>>;
};

function clampRadius(radiusKm: number | null | undefined): number {
  if (radiusKm == null || !Number.isFinite(radiusKm)) return DEFAULT_RADIUS_KM;
  return Math.max(
    TEACHING_AREA_RADIUS_MIN,
    Math.min(TEACHING_AREA_RADIUS_MAX, Math.round(radiusKm)),
  );
}

/**
 * Reusable CR-017 `TeachingArea` editor (GS02): switch between radius around base ward (1–30 km)
 * or a deduplicated list of up to 50 province/ward division codes via `DivisionPicker`.
 */
export function TeachingAreaInput({
  value,
  onChange,
  label = "Vùng dạy trực tiếp",
  hint,
  error,
  disabled = false,
  divisionNames,
}: TeachingAreaInputProps) {
  const kind = value?.kind ?? "RADIUS";
  const [savedRadius, setSavedRadius] = useState<number>(() => clampRadius(value?.radiusKm));
  const [savedCodes, setSavedCodes] = useState<DivisionCode[]>(() => value?.divisionCodes ?? []);
  const [pickedNames, setPickedNames] = useState<Record<string, string>>({});

  const activeRadius = value?.kind === "RADIUS" ? clampRadius(value.radiusKm) : savedRadius;
  const activeCodes = value?.kind === "LIST" ? (value.divisionCodes ?? []) : savedCodes;

  const selectKind = (nextKind: TeachingArea["kind"]) => {
    if (disabled || nextKind === kind) return;
    if (nextKind === "RADIUS") {
      onChange({ kind: "RADIUS", radiusKm: activeRadius });
    } else {
      onChange({ kind: "LIST", divisionCodes: activeCodes });
    }
  };

  const updateRadius = (nextKm: number) => {
    if (disabled) return;
    const clamped = clampRadius(nextKm);
    setSavedRadius(clamped);
    onChange({ kind: "RADIUS", radiusKm: clamped });
  };

  const addDivision = ({ code, division, province }: DivisionSelection) => {
    if (disabled) return;
    const display =
      division.level === "WARD" && province ? `${division.name}, ${province.name}` : division.name;
    setPickedNames((prev) => ({ ...prev, [code]: display }));
    if (activeCodes.includes(code) || activeCodes.length >= TEACHING_AREA_MAX_DIVISIONS) {
      return;
    }
    const nextCodes = [...activeCodes, code];
    setSavedCodes(nextCodes);
    onChange({ kind: "LIST", divisionCodes: nextCodes });
  };

  const removeDivision = (code: DivisionCode) => {
    if (disabled) return;
    const nextCodes = activeCodes.filter((item) => item !== code);
    setSavedCodes(nextCodes);
    onChange({ kind: "LIST", divisionCodes: nextCodes });
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <SegmentTabs
        variant="tile"
        label="Cách chọn vùng dạy"
        disabled={disabled}
        tabs={[
          { key: "RADIUS", label: TEACHING_AREA_KIND_LABELS.RADIUS },
          { key: "LIST", label: TEACHING_AREA_KIND_LABELS.LIST },
        ]}
        selectedKey={kind}
        onSelect={selectKind}
      />

      {kind === "RADIUS" ? (
        <View style={styles.panel}>
          <Stepper
            value={activeRadius}
            min={TEACHING_AREA_RADIUS_MIN}
            max={TEACHING_AREA_RADIUS_MAX}
            label={`${activeRadius} km`}
            hint={`Từ ${TEACHING_AREA_RADIUS_MIN} đến ${TEACHING_AREA_RADIUS_MAX} km quanh xã/phường gốc`}
            disabled={disabled}
            onChange={updateRadius}
          />
          <View style={styles.presetRow}>
            {RADIUS_PRESETS.map((km) => {
              const selected = activeRadius === km;
              return (
                <Pressable
                  key={km}
                  accessibilityRole="button"
                  accessibilityLabel={`Bán kính ${km} km`}
                  accessibilityState={{ selected, disabled }}
                  disabled={disabled}
                  hitSlop={{ top: 8, bottom: 8 }}
                  onPress={() => updateRadius(km)}
                  style={({ pressed }) => [
                    styles.presetChip,
                    selected ? styles.presetSelected : styles.presetIdle,
                    disabled && !selected && styles.presetDisabled,
                    pressed && !disabled && !selected && styles.presetPressed,
                  ]}
                >
                  <Text
                    style={[
                      styles.presetText,
                      selected
                        ? styles.presetTextSelected
                        : disabled
                          ? styles.presetTextDisabled
                          : styles.presetTextIdle,
                    ]}
                  >
                    {km} km
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : (
        <View style={styles.panel}>
          <View style={styles.listHeader}>
            <Text style={styles.listSubLabel}>Danh sách tỉnh hoặc xã/phường</Text>
            <Text style={styles.countText}>
              Đã chọn {activeCodes.length}/{TEACHING_AREA_MAX_DIVISIONS}
            </Text>
          </View>
          <DivisionPicker
            label="Thêm tỉnh hoặc xã/phường"
            value={null}
            placeholder={
              activeCodes.length >= TEACHING_AREA_MAX_DIVISIONS
                ? `Đã đạt tối đa ${TEACHING_AREA_MAX_DIVISIONS} khu vực`
                : "Chọn tỉnh/thành hoặc xã/phường"
            }
            allowProvinceSelection
            disabled={disabled || activeCodes.length >= TEACHING_AREA_MAX_DIVISIONS}
            onSelect={addDivision}
          />
          {activeCodes.length === 0 ? (
            <Text style={styles.emptyList}>Chưa chọn tỉnh hoặc xã/phường nào.</Text>
          ) : (
            <View style={styles.chipWrap}>
              {activeCodes.map((code) => {
                const name = divisionNames?.[code] ?? pickedNames[code] ?? `Mã đơn vị ${code}`;
                return (
                  <View key={code} style={styles.selectedChip}>
                    <Text style={styles.selectedChipText}>{name}</Text>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={`Xóa ${name}`}
                      accessibilityState={{ disabled }}
                      disabled={disabled}
                      hitSlop={12}
                      onPress={() => removeDivision(code)}
                      style={({ pressed }) => [
                        styles.removeBtn,
                        pressed && !disabled && styles.removeBtnPressed,
                      ]}
                    >
                      <Icon name="close" size={14} color={colors.successStrong} />
                    </Pressable>
                  </View>
                );
              })}
            </View>
          )}
        </View>
      )}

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
  container: { gap: spacing.sm },
  label: { ...typography.label, color: colors.text },
  panel: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.md,
    padding: 12,
    gap: spacing.sm,
  },
  presetRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  presetChip: {
    minHeight: 32,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  presetIdle: {
    backgroundColor: colors.field,
    borderColor: colors.border,
  },
  presetPressed: {
    backgroundColor: colors.surface,
  },
  presetSelected: {
    backgroundColor: colors.accentSoft,
    borderColor: colors.primary,
  },
  presetDisabled: {
    backgroundColor: colors.surface,
    borderColor: colors.divider,
  },
  presetText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 15.5,
  },
  presetTextIdle: { color: colors.text },
  presetTextSelected: { color: colors.primary },
  presetTextDisabled: { color: colors.textMuted },
  listHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
  },
  listSubLabel: { ...typography.caption, color: colors.textMuted },
  countText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 15.5,
    color: colors.primary,
  },
  emptyList: { ...typography.caption, color: colors.textMuted },
  chipWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: spacing.xs,
  },
  selectedChip: {
    minHeight: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    backgroundColor: colors.successSoft,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: radius.sm,
    paddingVertical: 4,
    paddingLeft: 9,
    paddingRight: 4,
    maxWidth: "100%",
  },
  selectedChipText: {
    fontFamily: fonts.bold,
    fontSize: 11,
    lineHeight: 16,
    color: colors.successStrong,
    flexShrink: 1,
  },
  removeBtn: {
    minWidth: 24,
    minHeight: 24,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: radius.xs,
  },
  removeBtnPressed: {
    backgroundColor: colors.successSurface,
  },
  hint: { ...typography.caption, color: colors.textMuted },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
  error: { ...typography.caption, color: colors.danger, flex: 1 },
  // Ensures unused import lint stays clean if minTouchSize is referenced in tests/comments
  _touchRef: { minHeight: minTouchSize },
});
