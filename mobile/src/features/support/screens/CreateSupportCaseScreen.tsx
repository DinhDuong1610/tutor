// COM03 Tạo vụ việc hỗ trợ mới (UC14; FR-40, FR-37; INV-20).
// Thiết kế: docs/design/ui/screens/COM03.md
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAllClasses } from "@/features/classes/api";
import { CLASS_LABELS } from "@/features/classes/labels";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { ChoiceGroup } from "@/shared/ui/ChoiceGroup";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Icon } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { TopAppBar } from "@/shared/ui/TopAppBar";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import { useCreateSupportCase } from "../api";
import { CASE_CATEGORY_OPTIONS, shortSupportId } from "../labels";
import {
  CATEGORY_MAX,
  createSupportCaseSchema,
  DESCRIPTION_MAX,
  type CreateSupportCaseForm,
} from "../schemas";

type Props = {
  role: "PARENT" | "TUTOR";
  initialCategory?: string;
  initialClassId?: string;
  onBack: () => void;
  /** Navigates to COM03 case detail (`/support/[caseId]`) after creation (`201`). */
  onCreated: (caseId: string) => void;
};

const PRESET_VALUES = new Set(
  CASE_CATEGORY_OPTIONS.filter((o) => o.value !== "OTHER").map((o) => o.value),
);

export function CreateSupportCaseScreen({
  role,
  initialCategory,
  initialClassId,
  onBack,
  onCreated,
}: Props) {
  const classesQuery = useAllClasses(null);
  const createCase = useCreateSupportCase();

  const initialChoice = initialCategory
    ? PRESET_VALUES.has(initialCategory)
      ? initialCategory
      : "OTHER"
    : "Học liệu sai nội dung";
  const initialCustom = initialCategory && !PRESET_VALUES.has(initialCategory) ? initialCategory : "";

  const form = useForm<CreateSupportCaseForm>({
    resolver: zodResolver(createSupportCaseSchema),
    defaultValues: {
      categoryChoice: initialChoice,
      customCategory: initialCustom,
      relatedClassId: initialClassId ?? null,
      description: "",
    },
  });

  const categoryChoice = useWatch({ control: form.control, name: "categoryChoice" });
  const customCategory = useWatch({ control: form.control, name: "customCategory" }) ?? "";
  const selectedClassId = useWatch({ control: form.control, name: "relatedClassId" });
  const description = useWatch({ control: form.control, name: "description" }) ?? "";

  const unmatchedErrors = useServerErrors(createCase.error, form.setError, [
    "customCategory",
    "description",
  ]);
  const categoryServerError = createCase.error?.fields.category;
  useEffect(() => {
    if (!categoryServerError) return;
    if (categoryChoice === "OTHER") {
      form.setError("customCategory", { type: "server", message: categoryServerError });
    } else {
      form.setError("categoryChoice", { type: "server", message: categoryServerError });
    }
  }, [categoryServerError, categoryChoice, form]);

  const createdCase = createCase.state === "confirmed" ? createCase.result?.data : undefined;
  useEffect(() => {
    if (createdCase) {
      onCreated(createdCase.id);
    }
  }, [createdCase, onCreated]);

  const busy = createCase.state === "sending";
  const unknown = createCase.state === "unknown";
  const classes = classesQuery.data?.items.map((item) => item.class) ?? [];

  const handleSubmit = form.handleSubmit((values) => {
    const category =
      values.categoryChoice === "OTHER"
        ? values.customCategory.trim()
        : values.categoryChoice.trim();
    void createCase.submit({
      category,
      ...(values.relatedClassId ? { relatedClassId: values.relatedClassId } : {}),
      description: values.description.trim(),
    });
  });

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={styles.flex}
      >
        <View style={styles.headerWrap}>
          <TopAppBar title="Tạo yêu cầu hỗ trợ" onBack={onBack} />
        </View>

        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <Notice
            tone="info"
            message="Không gửi mật khẩu, mã xác minh hoặc nội dung học liệu ngoài quyền trong yêu cầu hỗ trợ."
          />

          <SectionHeader title="Phân loại sự cố" />
          <PaperCard style={styles.card}>
            <ChoiceGroup
              control={form.control}
              name="categoryChoice"
              label="Chọn nhóm vấn đề"
              options={CASE_CATEGORY_OPTIONS}
              disabled={busy}
            />
            {categoryChoice === "OTHER" ? (
              <FormTextField
                control={form.control}
                name="customCategory"
                label="Nhập phân loại (1–100 ký tự)"
                hint={`${lengthOf(customCategory.trim())}/${CATEGORY_MAX} ký tự`}
                editable={!busy}
              />
            ) : null}
          </PaperCard>

          <SectionHeader title="Đối tượng liên quan (không bắt buộc)" />
          <PaperCard style={styles.card}>
            {classesQuery.isPending ? (
              <View style={styles.loadingClasses} accessibilityLiveRegion="polite">
                <ActivityIndicator accessibilityLabel="Đang tải danh sách lớp" size="small" color={colors.primary} />
                <Text style={styles.hint}>Đang tải danh sách lớp…</Text>
              </View>
            ) : classesQuery.isError ? (
              <Notice
                tone="warning"
                message="Không tải được danh sách lớp liên quan."
                action={
                  <Button
                    variant="secondary"
                    title="Thử lại"
                    onPress={() => void classesQuery.refetch()}
                  />
                }
              />
            ) : null}

            <View accessibilityRole="radiogroup" accessibilityLabel="Chọn lớp liên quan" style={styles.radioList}>
              <ClassOptionRow
                label="Không chọn lớp cụ thể"
                selected={selectedClassId === null}
                disabled={busy}
                onPress={() => form.setValue("relatedClassId", null)}
              />
              {!classesQuery.isPending && !classesQuery.isError && classes.length === 0 ? (
                <Text style={styles.hint}>Bạn chưa có lớp học nào.</Text>
              ) : null}
              {classes.map((cls) => {
                const stateLabel = CLASS_LABELS[cls.state].label;
                const title =
                  role === "PARENT"
                    ? `Lớp Toán 8 · ${cls.studentDisplayName} (${stateLabel}) · #${shortSupportId(cls.id)}`
                    : `Lớp Toán 8 · Học sinh ${cls.studentDisplayName} (${stateLabel}) · #${shortSupportId(cls.id)}`;
                return (
                  <ClassOptionRow
                    key={cls.id}
                    label={title}
                    selected={selectedClassId === cls.id}
                    disabled={busy}
                    onPress={() => form.setValue("relatedClassId", cls.id)}
                  />
                );
              })}
            </View>
          </PaperCard>

          <SectionHeader title="Mô tả sự cố" />
          <PaperCard style={styles.card}>
            <FormTextField
              control={form.control}
              name="description"
              label="Mô tả sự cố (1–2.000 ký tự)"
              hint={`Nêu rõ vấn đề bạn gặp phải và đối tượng liên quan để hỗ trợ kiểm tra đúng phạm vi. (${lengthOf(description.trim())}/${DESCRIPTION_MAX} ký tự)`}
              multiline
              editable={!busy}
            />
          </PaperCard>
        </ScrollView>

        <StickyActionBar>
          {unmatchedErrors.map((msg) => (
            <Notice key={msg} tone="danger" message={msg} />
          ))}
          <CommandStatus
            command={createCase}
            confirmedMessage={
              createdCase
                ? `Đã tạo vụ việc #${shortSupportId(createdCase.id)}.`
                : "Đã gửi yêu cầu hỗ trợ."
            }
          />
          <Button
            title="Gửi yêu cầu hỗ trợ"
            busy={busy}
            disabled={busy || unknown}
            onPress={handleSubmit}
          />
        </StickyActionBar>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function ClassOptionRow({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      accessibilityState={{ checked: selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.optionRow, selected && styles.optionRowSelected]}
    >
      <View style={[styles.radio, selected && styles.radioSelected]}>
        {selected ? <Icon name="check" color={colors.onPrimary} size={14} /> : null}
      </View>
      <Text style={[styles.optionLabel, selected && styles.optionLabelSelected]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  headerWrap: { paddingHorizontal: spacing.md, paddingTop: spacing.md, paddingBottom: spacing.xs },
  scrollContent: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.sm },
  loadingClasses: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  hint: { ...typography.caption, color: colors.textMuted },
  radioList: { gap: spacing.xs },
  optionRow: {
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  optionRowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.accentSurface,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.card,
  },
  radioSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
  },
  optionLabel: { ...typography.body, color: colors.text, flex: 1 },
  optionLabelSelected: { ...typography.bodyStrong, color: colors.primary },
});
