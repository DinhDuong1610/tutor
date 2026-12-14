// GS09 Thêm hoặc chỉnh sửa một hoạt động học trong bản nháp (UC11; TX12; INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/GS09.md
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useMaterials, useSourceSegments } from "@/features/materials/api";
import { materialSubtitle, type MaterialVersion, type SourceSegment } from "@/features/materials/labels";
import { formatThousands } from "@/features/tutor-profile/schemas";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { ChoiceGroup } from "@/shared/ui/ChoiceGroup";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryBody, QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import { usePlanDraft, useSavePlanDraft } from "../api";
import { ACTIVITY_KIND_OPTIONS, type Citation, type PlanDraft } from "../labels";
import {
  ACTIVITY_CONTENT_MAX,
  activitySchema,
  buildDraftInput,
  type ActivityFormInput,
  type ActivityFormOutput,
} from "../schemas";

const MAX_CITATIONS = 100;

type Props = {
  planVersionId: string;
  /** Existing 1-based ordinal to edit, or `null` when adding a new activity. */
  ordinal: number | null;
  onBack: () => void;
  /** Called after saving or deleting with the resulting draft `planVersionId`. */
  onSaved: (savedPlanVersionId: string) => void;
  /** Opens GS09 source segment viewer for an existing citation. */
  onOpenCitation?: (planVersionId: string, segmentId: string) => void;
};

const STALE_MESSAGE =
  "Giáo án đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập được giữ lại.";

export function ActivityEditorScreen({ planVersionId, ordinal, onBack, onSaved, onOpenCitation }: Props) {
  const draftQuery = usePlanDraft(planVersionId);
  const draft = draftQuery.data?.data;
  const savePlan = useSavePlanDraft(draft?.classId ?? "", draft?.sessionId ?? "", planVersionId);

  const isAdding = ordinal === null;
  const headerTitle = isAdding ? "Thêm hoạt động học" : `Chỉnh sửa hoạt động ${ordinal}`;

  return (
    <QueryScreen title={headerTitle} onBack={onBack} query={draftQuery} placesStaleNotice>
      {(loaded, staleNotice) => {
        const existing = isAdding
          ? null
          : loaded.data.activities.find((a) => a.ordinal === ordinal) ?? null;
        if (!isAdding && !existing) {
          return (
            <View style={styles.padded}>
              {staleNotice}
              <Notice
                tone="danger"
                message="Không tìm thấy hoạt động này trong bản nháp."
                action={<Button singleLine variant="secondary" title="Quay lại" onPress={onBack} />}
              />
            </View>
          );
        }
        return (
          <ActivityEditorBody
            draft={loaded.data}
            etag={loaded.etag}
            ordinal={ordinal}
            existing={existing}
            staleNotice={staleNotice}
            savePlan={savePlan}
            onReload={async () => {
              const res = await draftQuery.refetch();
              if (!res.isError) savePlan.reset();
              return !res.isError;
            }}
            onSaved={onSaved}
            onOpenCitation={
              onOpenCitation
                ? (segmentId) => onOpenCitation(loaded.data.id, segmentId)
                : undefined
            }
          />
        );
      }}
    </QueryScreen>
  );
}

function ActivityEditorBody({
  draft,
  etag,
  ordinal,
  existing,
  staleNotice,
  savePlan,
  onReload,
  onSaved,
  onOpenCitation,
}: {
  draft: PlanDraft;
  etag: string;
  ordinal: number | null;
  existing: PlanDraft["activities"][number] | null;
  staleNotice: React.ReactNode;
  savePlan: ReturnType<typeof useSavePlanDraft>;
  onReload: () => Promise<boolean>;
  onSaved: (savedPlanVersionId: string) => void;
  onOpenCitation?: (segmentId: string) => void;
}) {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [citationDraft, setCitationDraft] = useState<Citation[] | null>(null);

  const serverCitations = existing ? draft.citations.filter((c) => c.activityOrdinal === ordinal) : [];
  const activityCitations = citationDraft ?? serverCitations;
  const targetOrdinal = existing ? ordinal! : draft.activities.length + 1;
  const otherCitations = draft.citations.filter((c) => c.activityOrdinal !== ordinal);

  const form = useForm<ActivityFormInput, unknown, ActivityFormOutput>({
    resolver: zodResolver(activitySchema),
    defaultValues: existing
      ? {
          kind: existing.kind,
          minutesText: String(existing.minutes),
          content: existing.content,
        }
      : {
          kind: "PRACTICE",
          minutesText: "20",
          content: "",
        },
  });

  const serverStamp = useRef(`${draft.id}:${draft.revision}`);
  useEffect(() => {
    const stamp = `${draft.id}:${draft.revision}`;
    if (stamp === serverStamp.current) return;
    serverStamp.current = stamp;
    if (existing) {
      form.reset(
        {
          kind: existing.kind,
          minutesText: String(existing.minutes),
          content: existing.content,
        },
        { keepDirtyValues: true },
      );
    }
  }, [draft.id, draft.revision, existing, form]);

  const contentValue = useWatch({ control: form.control, name: "content" }) ?? "";
  const unmatchedErrors = useServerErrors(savePlan.error, form.setError, ["kind", "minutesText", "content"]);

  const stale = savePlan.state === "failed" && savePlan.error?.kind === "stale";
  const unusableSource =
    savePlan.state === "failed" && savePlan.error?.code === "SOURCE_SEGMENT_NOT_USABLE";
  const busy = savePlan.state === "sending";
  const unknown = savePlan.state === "unknown";
  const blocked = busy || unknown || stale;
  const canDelete = existing !== null && draft.activities.length > 1;
  const atCitationLimit = otherCitations.length + activityCitations.length >= MAX_CITATIONS;

  const handleAttachSegment = (material: MaterialVersion, segment: SourceSegment) => {
    setPickerOpen(false);
    if (activityCitations.some((c) => c.segmentId === segment.id)) return;
    setCitationDraft([
      ...activityCitations,
      {
        materialVersionId: material.id,
        segmentId: segment.id,
        materialTitle: material.title,
        locator: segment.locator,
        excerpt: segment.text.slice(0, 300),
        activityOrdinal: targetOrdinal,
      },
    ]);
  };

  const handleRemoveCitation = (segmentId: string) => {
    setCitationDraft(activityCitations.filter((c) => c.segmentId !== segmentId));
  };

  const handleSave = form.handleSubmit(async (values) => {
    const nextActivities = existing
      ? draft.activities.map((a) =>
          a.ordinal === ordinal
            ? { ...a, kind: values.kind, minutes: values.minutes, content: values.content }
            : a,
        )
      : [
          ...draft.activities,
          {
            ordinal: targetOrdinal,
            kind: values.kind,
            minutes: values.minutes,
            content: values.content,
          },
        ];

    const res = await savePlan.submit({
      state: draft.state,
      etag,
      input: buildDraftInput(draft, {
        activities: nextActivities,
        citations: [...otherCitations, ...activityCitations],
      }),
    });
    if (res) {
      onSaved(res.data.id);
    }
  });

  const handleDelete = async () => {
    if (!canDelete || ordinal === null) return;
    const nextActivities = draft.activities.filter((a) => a.ordinal !== ordinal);
    const nextCitations = otherCitations.map((c) =>
      c.activityOrdinal && c.activityOrdinal > ordinal
        ? { ...c, activityOrdinal: c.activityOrdinal - 1 }
        : c,
    );

    const res = await savePlan.submit({
      state: draft.state,
      etag,
      input: buildDraftInput(draft, {
        activities: nextActivities,
        citations: nextCitations,
      }),
    });
    if (res) {
      setConfirmDelete(false);
      onSaved(res.data.id);
    }
  };

  const retrySave = async () => {
    const res = await savePlan.retry();
    if (res) {
      setConfirmDelete(false);
      onSaved(res.data.id);
    }
    return res;
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {staleNotice}

        <PaperCard style={styles.card}>
          <ChoiceGroup
            control={form.control}
            name="kind"
            label="Loại hoạt động"
            options={ACTIVITY_KIND_OPTIONS}
            disabled={blocked}
          />
          <FormTextField
            control={form.control}
            name="minutesText"
            label="Thời lượng (phút)"
            hint="Nhập số nguyên từ 0 đến 120 phút."
            keyboardType="number-pad"
            editable={!blocked}
          />
          <FormTextField
            control={form.control}
            name="content"
            label="Nội dung hoạt động"
            hint={`Mô tả hướng dẫn, câu hỏi hoặc bài tập cho hoạt động này. (${formatThousands(lengthOf(contentValue))}/20.000)`}
            multiline
            maxLength={ACTIVITY_CONTENT_MAX}
            editable={!blocked}
          />
        </PaperCard>

        <SectionHeader
          title="Trích dẫn nguồn cho hoạt động"
          meta={`${activityCitations.length} trích dẫn`}
        />
        {activityCitations.length === 0 ? (
          <PaperCard style={styles.mutedCard}>
            <Text style={styles.captionText}>Chưa gắn nguồn (tính là tự biên soạn).</Text>
          </PaperCard>
        ) : (
          <View style={styles.citationList}>
            {activityCitations.map((citation) => (
              <PaperCard key={`${citation.materialVersionId}:${citation.segmentId}`} style={styles.citationCard}>
                <Text style={styles.rowTitle}>{citation.materialTitle}</Text>
                <Text style={styles.captionText}>{citation.locator}</Text>
                <Text style={styles.bodyText}>{citation.excerpt}</Text>
                <View style={styles.citationActions}>
                  {onOpenCitation ? (
                    <LinkButton
                      title={`Xem nguồn ${citation.locator} ›`}
                      align="start"
                      onPress={() => onOpenCitation(citation.segmentId)}
                    />
                  ) : null}
                  <Button singleLine
                    variant="secondary"
                    title={`Bỏ trích dẫn ${citation.locator}`}
                    disabled={blocked}
                    onPress={() => handleRemoveCitation(citation.segmentId)}
                  />
                </View>
              </PaperCard>
            ))}
          </View>
        )}
        <Button singleLine
          variant="secondary"
          title="Gắn đoạn nguồn từ học liệu ›"
          disabled={blocked || atCitationLimit}
          onPress={() => setPickerOpen(true)}
        />

        {existing && draft.activities.length <= 1 ? (
          <Notice tone="info" message="Giáo án cần có ít nhất 1 hoạt động nên không xóa được hoạt động cuối cùng." />
        ) : null}

        {stale ? (
          <Notice
            tone="warning"
            title="Giáo án vừa thay đổi"
            message={STALE_MESSAGE}
            action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void onReload()} />}
          />
        ) : unusableSource ? (
          <Notice
            tone="danger"
            title="Đoạn nguồn không còn sử dụng được"
            message="Nguồn này đã bị đánh dấu không dùng hoặc đã thu hồi. Bỏ trích dẫn và sửa lại nội dung liên quan trước khi lưu."
          />
        ) : (
          <>
            {unmatchedErrors.map((msg) => (
              <Notice key={msg} tone="danger" message={msg} />
            ))}
            {savePlan.state !== "confirmed" && !confirmDelete ? (
              <CommandStatus command={{ ...savePlan, retry: retrySave }} confirmedMessage="" />
            ) : null}
          </>
        )}
      </ScrollView>

      <StickyActionBar>
        <View style={styles.footerRow}>
          {canDelete ? (
            <View style={styles.deleteWrap}>
              <Button singleLine
                variant="secondary"
                title="Xóa hoạt động"
                disabled={blocked}
                onPress={() => setConfirmDelete(true)}
              />
            </View>
          ) : null}
          <View style={styles.saveWrap}>
            <Button singleLine
              title={existing ? "Lưu hoạt động" : "Thêm hoạt động"}
              busy={busy && !confirmDelete}
              disabled={blocked}
              onPress={handleSave}
            />
          </View>
        </View>
      </StickyActionBar>

      <ConfirmSheet
        visible={confirmDelete}
        title="Xóa hoạt động này?"
        message="Hoạt động và trích dẫn gắn riêng cho hoạt động này sẽ bị gỡ khỏi bản nháp; thứ tự các hoạt động còn lại sẽ tự đánh số lại."
        confirmTitle="Xác nhận xóa"
        busy={busy}
        confirmDisabled={savePlan.state === "unknown" || stale}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!busy) setConfirmDelete(false);
        }}
      >
        {stale ? (
          <Notice
            tone="warning"
            message={STALE_MESSAGE}
            action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void onReload()} />}
          />
        ) : savePlan.state !== "confirmed" ? (
          <CommandStatus command={{ ...savePlan, retry: retrySave }} confirmedMessage="" />
        ) : null}
      </ConfirmSheet>

      <Modal visible={pickerOpen} transparent animationType="slide" onRequestClose={() => setPickerOpen(false)}>
        {pickerOpen ? (
          <SourcePickerModalBody
            classId={draft.classId}
            attachedIds={new Set(activityCitations.map((c) => c.segmentId))}
            onPick={handleAttachSegment}
            onClose={() => setPickerOpen(false)}
          />
        ) : null}
      </Modal>
    </KeyboardAvoidingView>
  );
}

function SourcePickerModalBody({
  classId,
  attachedIds,
  onPick,
  onClose,
}: {
  classId: string;
  attachedIds: ReadonlySet<string>;
  onPick: (material: MaterialVersion, segment: SourceSegment) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [selectedMaterial, setSelectedMaterial] = useState<MaterialVersion | null>(null);
  const materialsQuery = useMaterials(classId);
  const segmentsQuery = useSourceSegments(selectedMaterial?.id ?? "", selectedMaterial !== null);

  return (
    <View style={styles.backdrop}>
      <Pressable
        style={styles.modalFill}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onPress={onClose}
      />
      <View
        accessibilityViewIsModal
        style={[styles.sheet, { paddingBottom: Math.max(insets.bottom, spacing.md) }]}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.handle} />
        <Text accessibilityRole="header" style={styles.sheetTitle}>
          {selectedMaterial ? selectedMaterial.title : "Chọn học liệu gắn nguồn"}
        </Text>

        {selectedMaterial ? (
          <>
            <LinkButton
              title="‹ Chọn học liệu khác"
              align="start"
              onPress={() => setSelectedMaterial(null)}
            />
            <QueryBody
              query={segmentsQuery}
              empty={{
                when: (items) => items.every((s) => !s.usable),
                message: "Học liệu này không còn đoạn nguồn khả dụng.",
              }}
            >
              {(segments) => {
                const usable = segments.filter((s) => s.usable);
                return (
                  <ScrollView contentContainerStyle={styles.sheetList}>
                    {usable.map((segment) => {
                      const alreadyAttached = attachedIds.has(segment.id);
                      return (
                        <Pressable
                          key={segment.id}
                          accessibilityRole="button"
                          accessibilityLabel={`Gắn đoạn ${segment.locator}`}
                          accessibilityState={{ disabled: alreadyAttached }}
                          disabled={alreadyAttached}
                          onPress={() => onPick(selectedMaterial, segment)}
                          style={[styles.pickerOption, alreadyAttached && styles.pickerDisabled]}
                        >
                          <Text style={styles.rowTitle}>
                            {alreadyAttached ? `${segment.locator} (đã gắn)` : segment.locator}
                          </Text>
                          <Text style={styles.bodyText} numberOfLines={3}>
                            {segment.text}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </ScrollView>
                );
              }}
            </QueryBody>
          </>
        ) : (
          <QueryBody
            query={materialsQuery}
            empty={{
              when: (items) => items.every((m) => m.state !== "READY"),
              message: "Lớp chưa có học liệu ở trạng thái Sẵn sàng.",
            }}
          >
            {(materials) => {
              const readyMaterials = materials.filter((m) => m.state === "READY");
              return (
                <ScrollView contentContainerStyle={styles.sheetList}>
                  {readyMaterials.map((material) => (
                    <Pressable
                      key={material.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Chọn học liệu ${material.title}`}
                      onPress={() => setSelectedMaterial(material)}
                      style={styles.pickerOption}
                    >
                      <Text style={styles.rowTitle}>{material.title}</Text>
                      <Text style={styles.captionText}>{materialSubtitle(material)}</Text>
                    </Pressable>
                  ))}
                </ScrollView>
              );
            }}
          </QueryBody>
        )}

        <Button singleLine variant="secondary" title="Đóng" onPress={onClose} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  padded: { gap: spacing.md },
  scrollContent: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.md },
  mutedCard: { gap: spacing.xs, backgroundColor: colors.surface, boxShadow: "none" },
  citationList: { gap: spacing.sm },
  citationCard: { gap: spacing.xs },
  citationActions: { gap: spacing.xs, paddingTop: spacing.xs },
  rowTitle: { ...typography.bodyStrong, color: colors.text },
  captionText: { ...typography.caption, color: colors.textMuted },
  bodyText: { ...typography.body, color: colors.text },
  footerRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  deleteWrap: { flexGrow: 1, flexBasis: 120 },
  saveWrap: { flexGrow: 2, flexBasis: 168 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: `${colors.text}66` },
  modalFill: { flex: 1 },
  sheet: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    maxHeight: "80%",
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: radius.full, backgroundColor: colors.border },
  sheetTitle: { ...typography.heading, color: colors.text },
  sheetList: { gap: spacing.sm },
  pickerOption: {
    minHeight: minTouchSize,
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
  },
  pickerDisabled: { backgroundColor: colors.surface },
});
