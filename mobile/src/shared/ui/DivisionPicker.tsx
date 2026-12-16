import { useQuery } from "@tanstack/react-query";
import { useContext, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaInsetsContext } from "react-native-safe-area-context";
import { api } from "@/shared/api/client";
import { call } from "@/shared/api/errors";
import { useAdminDivisions, type AdminDivision } from "@/shared/api/divisions";
import type { DivisionCode } from "@/shared/cr017Labels";
import { Button } from "./Button";
import { Icon } from "./Icon";
import { Notice } from "./Notice";
import { TextField } from "./TextField";
import { colors, fonts, minTouchSize, radius, shadows, spacing, typography } from "./theme";

const ZERO_INSETS = { top: 0, bottom: 0, left: 0, right: 0 };

/** Case- and Vietnamese diacritic-insensitive search normalization. */
export function normalizeVietnameseSearch(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .trim();
}

function matchesSearch(division: AdminDivision, query: string): boolean {
  const normalized = normalizeVietnameseSearch(query);
  if (!normalized) return true;
  return (
    normalizeVietnameseSearch(division.name).includes(normalized) ||
    division.code.toLowerCase().includes(normalized)
  );
}

export type DivisionSelection = {
  code: DivisionCode;
  division: AdminDivision;
  province?: AdminDivision;
};

export type DivisionPickerProps = {
  splitFields?: boolean;
  label: string;
  value: DivisionCode | null | undefined;
  /** Optional display name for an already-saved code loaded from backend draft/profile. */
  selectedName?: string | null;
  onSelect: (selection: DivisionSelection) => void;
  onClear?: () => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  disabled?: boolean;
  /** Allows picking a 2-digit province directly as well as a 5-digit ward (e.g. TeachingArea LIST). */
  allowProvinceSelection?: boolean;
  modalTitle?: string;
};

/**
 * Two-step administrative division picker (CR-017): picks a province, then a ward/commune via
 * `listAdminDivisions` with cursor pagination ("Tải thêm") and client-side Vietnamese search.
 */
export function DivisionPicker({
  label,
  splitFields = false,
  value,
  selectedName,
  onSelect,
  onClear,
  placeholder = "Chọn tỉnh/thành, xã/phường",
  hint,
  error,
  disabled = false,
  allowProvinceSelection = false,
  modalTitle = "Chọn tỉnh, thành phố",
}: DivisionPickerProps) {
  const insets = useContext(SafeAreaInsetsContext) ?? ZERO_INSETS;
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<"province" | "ward">("province");
  const [selectedProvince, setSelectedProvince] = useState<AdminDivision | null>(null);
  const [provinceSearch, setProvinceSearch] = useState("");
  const [wardSearch, setWardSearch] = useState("");
  const [rememberedNames, setRememberedNames] = useState<Record<string, string>>({});

  const savedLocation = useQuery({
    queryKey: ["admin-divisions", "picker-location", value],
    enabled: splitFields && Boolean(value),
    retry: false,
    queryFn: async () => {
      const wardPage = await call(api.GET("/admin-divisions", { params: { query: { codes: [value!] } } }));
      const ward = wardPage.items.find((item) => item.code === value);
      if (!ward?.provinceCode) return null;
      const provincePage = await call(api.GET("/admin-divisions", { params: { query: { codes: [ward.provinceCode] } } }));
      return provincePage.items.find((item) => item.code === ward.provinceCode) ?? null;
    },
  });
  const currentProvince = savedLocation.data ?? selectedProvince;

  const provincesQuery = useAdminDivisions({ level: "PROVINCE", enabled: open });
  const wardsQuery = useAdminDivisions({
    level: "WARD",
    provinceCode: currentProvince?.code,
    enabled: open && step === "ward",
  });

  const filteredProvinces = useMemo(
    () => provincesQuery.items.filter((item) => matchesSearch(item, provinceSearch)),
    [provincesQuery.items, provinceSearch],
  );

  const filteredWards = useMemo(
    () => wardsQuery.items.filter((item) => matchesSearch(item, wardSearch)),
    [wardsQuery.items, wardSearch],
  );

  const openModal = () => {
    if (disabled) return;
    setStep("province");
    if (!splitFields) setSelectedProvince(null);
    setProvinceSearch("");
    setWardSearch("");
    setOpen(true);
  };

  const closeModal = () => {
    setOpen(false);
    setStep("province");
    if (!splitFields) setSelectedProvince(null);
    setProvinceSearch("");
    setWardSearch("");
  };

  const handleChooseProvince = (province: AdminDivision) => {
    setSelectedProvince(province);
    setWardSearch("");
    setStep("ward");
    if (splitFields) {
      onClear?.();
      setOpen(false);
    }
  };

  const handlePickProvinceDirectly = (province: AdminDivision) => {
    setRememberedNames((prev) => ({ ...prev, [province.code]: province.name }));
    onSelect({ code: province.code, division: province });
    closeModal();
  };

  const handlePickWard = (ward: AdminDivision) => {
    const display = currentProvince ? `${ward.name}, ${currentProvince.name}` : ward.name;
    setRememberedNames((prev) => ({ ...prev, [ward.code]: display }));
    onSelect({
      code: ward.code,
      division: ward,
      province: currentProvince ?? undefined,
    });
    closeModal();
  };

  const resolvedDisplay =
    selectedName?.trim() ||
    (value ? rememberedNames[value] ?? `Mã đơn vị ${value}` : "");
  const hasValue = Boolean(value);
  const triggerText = resolvedDisplay || placeholder;

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      {splitFields ? (
        <View style={styles.triggerRow}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Tỉnh/thành phố: ${currentProvince?.name ?? "Chọn tỉnh/thành phố"}`} disabled={disabled} accessibilityState={{ disabled }} onPress={openModal} style={[styles.trigger, styles.splitTrigger]}>
            <Text style={styles.hint}>Tỉnh/thành phố</Text>
            <Text style={styles.triggerText}>{currentProvince?.name ?? "Chọn tỉnh/thành phố"}</Text>
            <Icon name="expand_more" size={18} color={colors.textMuted} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel={`Xã/phường: ${hasValue ? resolvedDisplay : "Chọn xã/phường"}`} disabled={disabled || !currentProvince} accessibilityState={{ disabled: disabled || !currentProvince }} onPress={() => { setStep("ward"); setWardSearch(""); setOpen(true); }} style={[styles.trigger, styles.splitTrigger, !currentProvince && styles.triggerDisabled]}>
            <Text style={styles.hint}>Xã/phường</Text>
            <Text style={styles.triggerText}>{hasValue ? resolvedDisplay.split(",")[0] : "Chọn xã/phường"}</Text>
            <Icon name="expand_more" size={18} color={colors.textMuted} />
          </Pressable>
        </View>
      ) : (
      <View style={styles.triggerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={hasValue ? `${label}: ${resolvedDisplay}` : `${label}: ${placeholder}`}
          accessibilityState={{ disabled }}
          disabled={disabled}
          onPress={openModal}
          style={({ pressed }) => [
            styles.trigger,
            error ? styles.triggerError : null,
            disabled ? styles.triggerDisabled : null,
            pressed && !disabled && styles.triggerPressed,
          ]}
        >
          <Text
            numberOfLines={1}
            style={[
              styles.triggerText,
              !hasValue && styles.triggerPlaceholder,
              disabled && styles.triggerTextDisabled,
            ]}
          >
            {triggerText}
          </Text>
          <Icon name="expand_more" size={18} color={disabled ? colors.textMuted : colors.text} />
        </Pressable>
        {onClear && hasValue && !disabled ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Xóa ${label.toLowerCase()}`}
            onPress={onClear}
            style={({ pressed }) => [styles.clearButton, pressed && styles.triggerPressed]}
          >
            <Icon name="close" size={18} color={colors.textMuted} />
          </Pressable>
        ) : null}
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

      <Modal visible={open} transparent animationType="slide" onRequestClose={closeModal}>
        <View style={styles.backdrop}>
          <Pressable
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            onPress={closeModal}
            style={styles.backdropFill}
          />
          <View
            accessibilityViewIsModal
            style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
          >
            <View style={styles.sheetHeader}>
              {step === "ward" && currentProvince ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Đổi tỉnh, thành phố"
                  onPress={() => {
                    setStep("province");
                    if (!splitFields) setSelectedProvince(null);
                  }}
                  style={({ pressed }) => [styles.headerIconBtn, pressed && styles.triggerPressed]}
                >
                  <Icon name="chevron_left" size={18} color={colors.text} />
                </Pressable>
              ) : null}
              <View style={styles.sheetTitleCol}>
                <Text accessibilityRole="header" style={styles.sheetTitle}>
                  {step === "province" ? modalTitle : "Chọn xã, phường"}
                </Text>
                {step === "ward" && currentProvince ? (
                  <Text style={styles.sheetSubtitle}>{currentProvince.name}</Text>
                ) : null}
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Đóng"
                onPress={closeModal}
                style={({ pressed }) => [styles.headerIconBtn, pressed && styles.triggerPressed]}
              >
                <Icon name="close" size={18} color={colors.text} />
              </Pressable>
            </View>

            {step === "province" ? (
              <View style={styles.sheetBody}>
                <TextField
                  label="Tìm tỉnh, thành phố"
                  placeholder="Nhập tên tỉnh hoặc thành phố"
                  leadingIcon="search"
                  variant="form"
                  value={provinceSearch}
                  onChangeText={setProvinceSearch}
                />
                {provincesQuery.isPending ? (
                  <View style={styles.centerState}>
                    <ActivityIndicator
                      accessibilityLabel="Đang tải danh sách tỉnh, thành phố"
                      color={colors.primary}
                    />
                  </View>
                ) : provincesQuery.isError ? (
                  <Notice
                    tone="danger"
                    message="Không tải được danh sách tỉnh, thành phố."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        title="Thử lại"
                        onPress={() => void provincesQuery.refetch()}
                      />
                    }
                  />
                ) : (
                  <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                    {filteredProvinces.length === 0 ? (
                      <Notice
                        tone="info"
                        message={
                          provincesQuery.hasNextPage
                            ? 'Không thấy kết quả trong danh sách đã tải. Bấm "Tải thêm" để xem tiếp.'
                            : "Không tìm thấy tỉnh hoặc thành phố phù hợp."
                        }
                      />
                    ) : (
                      filteredProvinces.map((item) => (
                        <Pressable
                          key={item.code}
                          accessibilityRole="button"
                          accessibilityLabel={item.name}
                          onPress={() => handleChooseProvince(item)}
                          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                        >
                          <Text style={styles.rowText}>{item.name}</Text>
                          <Text style={styles.rowChevron}>›</Text>
                        </Pressable>
                      ))
                    )}
                    {provincesQuery.hasNextPage ? (
                      <View style={styles.loadMoreWrap}>
                        <Button
                          variant="neutral"
                          size="md"
                          title="Tải thêm"
                          busy={provincesQuery.isFetchingNextPage}
                          onPress={() => void provincesQuery.fetchNextPage()}
                        />
                      </View>
                    ) : null}
                  </ScrollView>
                )}
              </View>
            ) : (
              <View style={styles.sheetBody}>
                {allowProvinceSelection && selectedProvince ? (
                  <Button
                    variant="secondary"
                    size="md"
                    title={`Chọn toàn ${selectedProvince.name}`}
                    onPress={() => handlePickProvinceDirectly(selectedProvince)}
                  />
                ) : null}
                <TextField
                  label="Tìm xã, phường"
                  placeholder="Nhập tên xã hoặc phường"
                  leadingIcon="search"
                  variant="form"
                  value={wardSearch}
                  onChangeText={setWardSearch}
                />
                {wardsQuery.isPending ? (
                  <View style={styles.centerState}>
                    <ActivityIndicator
                      accessibilityLabel="Đang tải danh sách xã, phường"
                      color={colors.primary}
                    />
                  </View>
                ) : wardsQuery.isError ? (
                  <Notice
                    tone="danger"
                    message="Không tải được danh sách xã, phường."
                    action={
                      <Button
                        variant="secondary"
                        size="sm"
                        title="Thử lại"
                        onPress={() => void wardsQuery.refetch()}
                      />
                    }
                  />
                ) : (
                  <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
                    {filteredWards.length === 0 ? (
                      <Notice
                        tone="info"
                        message={
                          wardsQuery.hasNextPage
                            ? 'Không thấy kết quả trong danh sách đã tải. Bấm "Tải thêm" để xem tiếp.'
                            : "Không tìm thấy xã hoặc phường phù hợp."
                        }
                      />
                    ) : (
                      filteredWards.map((item) => (
                        <Pressable
                          key={item.code}
                          accessibilityRole="button"
                          accessibilityLabel={
                            currentProvince ? `${item.name}, ${currentProvince.name}` : item.name
                          }
                          onPress={() => handlePickWard(item)}
                          style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                        >
                          <Text style={styles.rowText}>{item.name}</Text>
                          <Text style={styles.rowChevron}>›</Text>
                        </Pressable>
                      ))
                    )}
                    {wardsQuery.hasNextPage ? (
                      <View style={styles.loadMoreWrap}>
                        <Button
                          variant="neutral"
                          size="md"
                          title="Tải thêm"
                          busy={wardsQuery.isFetchingNextPage}
                          onPress={() => void wardsQuery.fetchNextPage()}
                        />
                      </View>
                    ) : null}
                  </ScrollView>
                )}
              </View>
            )}
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  splitTrigger: { flex: 1, flexDirection: "column", alignItems: "flex-start", gap: spacing.xs },
  container: { gap: spacing.xs },
  label: { ...typography.label, color: colors.text },
  triggerRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  trigger: {
    flex: 1,
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.field,
  },
  triggerPressed: { backgroundColor: colors.surface },
  triggerError: { borderColor: colors.danger, borderWidth: 1.3 },
  triggerDisabled: { backgroundColor: colors.surface, borderColor: colors.divider },
  triggerText: { ...typography.body, color: colors.text, flex: 1 },
  triggerPlaceholder: { color: colors.textMuted },
  triggerTextDisabled: { color: colors.textMuted },
  clearButton: {
    minWidth: minTouchSize,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.field,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.field,
  },
  hint: { ...typography.caption, color: colors.textMuted },
  errorRow: { flexDirection: "row", alignItems: "flex-start", gap: spacing.xs },
  error: { ...typography.caption, color: colors.danger, flex: 1 },
  backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: `${colors.text}66`,
  },
  backdropFill: { flex: 1 },
  sheet: {
    maxHeight: "82%",
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.sheet,
    borderTopRightRadius: radius.sheet,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: spacing.sm,
    boxShadow: shadows.float,
  },
  sheetHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
  },
  headerIconBtn: {
    minWidth: minTouchSize,
    minHeight: minTouchSize,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardBorder,
    borderRadius: radius.field,
  },
  sheetTitleCol: { flex: 1, gap: 2 },
  sheetTitle: { ...typography.appBarTitle, color: colors.text },
  sheetSubtitle: { ...typography.caption, color: colors.textMuted },
  sheetBody: { gap: spacing.sm, flexShrink: 1 },
  centerState: { paddingVertical: spacing.lg, alignItems: "center" },
  list: { maxHeight: 360 },
  row: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.sm,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.rule,
  },
  rowPressed: { backgroundColor: colors.field },
  rowText: {
    fontFamily: fonts.semiBold,
    fontSize: 13,
    lineHeight: 19,
    color: colors.text,
    flex: 1,
  },
  rowChevron: {
    fontFamily: fonts.bold,
    fontSize: 16,
    lineHeight: 20,
    color: colors.textMuted,
  },
  loadMoreWrap: { paddingVertical: spacing.sm, alignItems: "center" },
});
