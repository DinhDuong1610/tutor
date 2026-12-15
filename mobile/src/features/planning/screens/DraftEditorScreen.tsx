// GS09 Chỉnh sửa bản nháp giáo án (UC11; FR-24–26; TX12; INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/GS09.md
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, PixelRatio, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { combine } from "@/features/classes/api";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { isLostAccess } from "@/shared/ui/QueryScreen";
import { PlanningQueryScreen as QueryScreen } from "../components/PlanningQueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, spacing, typography } from "@/shared/ui/theme";
import { usePlanDraft, usePlanningClass, useSavePlanDraft } from "../api";
import { AiDraftNotice } from "../components/AiDraftNotice";
import {
  ACTIVITY_KIND_LABELS,
  DRAFT_STATE_LABELS,
  ORIGIN_LABELS,
  sumActivityMinutes,
  type Citation,
  type PlanDraft,
} from "../labels";
import {
  MAX_ACTIVITIES,
  PLAN_GOAL_MAX,
  PLAN_TITLE_MAX,
  buildDraftInput,
  planOverviewSchema,
  type PlanOverviewForm,
} from "../schemas";

type Props = {
  planVersionId: string;
  onBack: () => void;
  onEditActivity: (planVersionId: string, ordinal: number) => void;
  onAddActivity: (planVersionId: string) => void;
  onEditHomework: (planVersionId: string) => void;
  onOpenCitation: (planVersionId: string, segmentId: string) => void;
  /** Called if editing an APPROVED version creates a new DRAFT version id. */
  onDraftBranched?: (newPlanVersionId: string) => void;
  /** Opens GS10 review/publish screen; optional while GS10 is built in the next slice. */
  onReview?: (planVersionId: string) => void;
};

const STALE_MESSAGE =
  "Giáo án đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập được giữ lại.";

export function DraftEditorScreen({
  planVersionId,
  onBack,
  onEditActivity,
  onAddActivity,
  onEditHomework,
  onOpenCitation,
  onDraftBranched,
  onReview,
}: Props) {
  const draftQuery = usePlanDraft(planVersionId);
  const draft = isLostAccess(draftQuery.error) ? undefined : draftQuery.data?.data;
  const clsQuery = usePlanningClass(draft?.classId);

  const savePlan = useSavePlanDraft(
    draft?.classId ?? "",
    draft?.sessionId ?? "",
    planVersionId,
  );

  const ready = draftQuery.data !== undefined && clsQuery.data !== undefined;
  const parts = [draftQuery, ...(draft ? [clsQuery] : [])];
  const combinedData = ready
    ? { revision: draftQuery.data!, cls: clsQuery.data! }
    : undefined;

  const badge = draft ? DRAFT_STATE_LABELS[draft.state] : undefined;

  return (
    <QueryScreen
      title={draft?.title ?? "Biên tập bản soạn"}
      subtitle={draft ? `Bản ${draft.version} · ${ORIGIN_LABELS[draft.origin]}` : undefined}
      headerRight={badge ? <StatusLabel {...badge} label={draft?.state === "DRAFT" && draft.origin === "AI" ? "Do AI tạo nháp" : badge.label} /> : undefined}
      onBack={onBack}
      query={combine(parts, combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => (
        <DraftEditorBody
          key={loaded.revision.data.id}
          draft={loaded.revision.data}
          etag={loaded.revision.etag}
          targetMinutes={loaded.cls.durationMinutes}
          classEnded={loaded.cls.state === "ENDED"}
          staleNotice={staleNotice}
          savePlan={savePlan}
          onReload={async () => {
            const results = await Promise.all([draftQuery.refetch(), clsQuery.refetch()]);
            const ok = results.every((r) => !r.isError);
            if (ok) savePlan.reset();
            return ok;
          }}
          onEditActivity={(ordinal) => onEditActivity(loaded.revision.data.id, ordinal)}
          onAddActivity={() => onAddActivity(loaded.revision.data.id)}
          onEditHomework={() => onEditHomework(loaded.revision.data.id)}
          onOpenCitation={(segmentId) => onOpenCitation(loaded.revision.data.id, segmentId)}
          onDraftBranched={onDraftBranched}
          onReview={onReview}
        />
      )}
    </QueryScreen>
  );
}

function DraftEditorBody({
  draft,
  etag,
  targetMinutes,
  classEnded,
  staleNotice,
  savePlan,
  onReload,
  onEditActivity,
  onAddActivity,
  onEditHomework,
  onOpenCitation,
  onDraftBranched,
  onReview,
}: {
  draft: PlanDraft;
  etag: string;
  targetMinutes: number;
  classEnded: boolean;
  staleNotice: React.ReactNode;
  savePlan: ReturnType<typeof useSavePlanDraft>;
  onReload: () => Promise<boolean>;
  onEditActivity: (ordinal: number) => void;
  onAddActivity: () => void;
  onEditHomework: () => void;
  onOpenCitation: (segmentId: string) => void;
  onDraftBranched?: (newPlanVersionId: string) => void;
  onReview?: (planVersionId: string) => void;
}) {
  const [reviewDeferredVisible, setReviewDeferredVisible] = useState(false);

  const form = useForm<PlanOverviewForm>({
    resolver: zodResolver(planOverviewSchema),
    defaultValues: { title: draft.title, goal: draft.goal },
  });

  // Sync form fields from server updates ONLY for fields that are not currently dirty.
  const serverVersionRef = useRef(`${draft.id}:${draft.revision}`);
  useEffect(() => {
    const stamp = `${draft.id}:${draft.revision}`;
    if (stamp === serverVersionRef.current) return;
    serverVersionRef.current = stamp;
    form.reset({ title: draft.title, goal: draft.goal }, { keepDirtyValues: true });
  }, [draft.id, draft.revision, draft.title, draft.goal, form]);

  const titleValue = useWatch({ control: form.control, name: "title" }) ?? "";
  const goalValue = useWatch({ control: form.control, name: "goal" }) ?? "";
  const unmatchedErrors = useServerErrors(savePlan.error, form.setError, ["title", "goal"]);

  const stale = savePlan.state === "failed" && savePlan.error?.kind === "stale";
  const unusableSource =
    savePlan.state === "failed" && savePlan.error?.code === "SOURCE_SEGMENT_NOT_USABLE";
  const busy = savePlan.state === "sending";
  const unknown = savePlan.state === "unknown";
  const blocked = classEnded || busy || unknown || stale;

  const totalMinutes = sumActivityMinutes(draft.activities);
  const durationDiff = totalMinutes !== targetMinutes;
  const canAddMoreActivities = draft.activities.length < MAX_ACTIVITIES;

  const applySavedDraft = (res: { data: PlanDraft } | undefined) => {
    if (!res) return;
    form.reset({ title: res.data.title, goal: res.data.goal });
    if (res.data.id !== draft.id) {
      onDraftBranched?.(res.data.id);
    }
  };

  const persistOverview = form.handleSubmit(async (values) => {
    const res = await savePlan.submit({
      state: draft.state,
      etag,
      input: buildDraftInput(draft, { title: values.title, goal: values.goal }),
    });
    applySavedDraft(res);
  });

  const retrySave = async () => {
    const res = await savePlan.retry();
    applySavedDraft(res);
    return res;
  };

  const removeCitation = (index: number) => {
    const titleFallback = titleValue.trim() || draft.title;
    const goalFallback = goalValue.trim() || draft.goal;
    const nextCitations = draft.citations.filter((_, idx) => idx !== index);
    void savePlan
      .submit({
        state: draft.state,
        etag,
        input: buildDraftInput(draft, {
          title: titleFallback,
          goal: goalFallback,
          citations: nextCitations,
        }),
      })
      .then((res) => {
        if (res && res.data.id !== draft.id) {
          onDraftBranched?.(res.data.id);
        }
      });
  };

  const handleOpenReview = async () => {
    setReviewDeferredVisible(false);
    if (form.formState.isDirty) {
      let targetPlanId: string | null = null;
      await form.handleSubmit(async (values) => {
        const res = await savePlan.submit({
          state: draft.state,
          etag,
          input: buildDraftInput(draft, { title: values.title, goal: values.goal }),
        });
        if (res) {
          form.reset({ title: res.data.title, goal: res.data.goal });
          targetPlanId = res.data.id;
        }
      })();
      if (!targetPlanId) return;
      if (onReview) onReview(targetPlanId);
      else setReviewDeferredVisible(true);
      return;
    }
    if (onReview) onReview(draft.id);
    else setReviewDeferredVisible(true);
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {staleNotice}
        <AiDraftNotice origin={draft.origin} />

        {classEnded ? (
          <Notice tone="info" message="Lớp học đã kết thúc. Bản giáo án chỉ xem lại." />
        ) : null}

        {draft.state === "APPROVED" ? (
          <Notice
            tone="info"
            message="Bản này đã được duyệt. Khi chỉnh sửa và lưu, hệ thống sẽ tạo một bản nháp mới từ nội dung hiện tại."
          />
        ) : null}

        {draft.warnings.map((warning) => (
          <Notice key={warning} tone="warning" message={warning} />
        ))}

        {durationDiff ? (
          <Notice
            tone="warning"
            title="Chú ý tổng thời lượng"
            message={`Tổng thời lượng các hoạt động hiện là ${totalMinutes} phút, khác với thời lượng buổi học ${targetMinutes} phút.`}
          />
        ) : null}

        <SectionHeader title="Tổng quan buổi học" />
        <PaperCard style={styles.card}>
          <FormTextField
            control={form.control}
            name="title"
            label="Tiêu đề giáo án"
            hint={`Tối đa 200 ký tự. (${lengthOf(titleValue)}/${PLAN_TITLE_MAX})`}
            maxLength={PLAN_TITLE_MAX}
            editable={!blocked}
          />
          <FormTextField
            control={form.control}
            name="goal"
            label="Mục tiêu buổi học"
            hint={`Tối đa 2.000 ký tự. (${lengthOf(goalValue)}/${PLAN_GOAL_MAX})`}
            multiline
            maxLength={PLAN_GOAL_MAX}
            editable={!blocked}
          />
        </PaperCard>

        <SectionHeader
          title="Hoạt động theo phút"
          meta={`${totalMinutes}/${targetMinutes} phút`}
        />
        {draft.activities.length === 0 ? <Notice tone="info" message="Chưa có hoạt động. Thêm hoạt động để hoàn thiện bản soạn." /> : null}
        <PaperCard style={styles.activityList}>
          {draft.activities.map((activity) => (
            <View key={String(activity.ordinal)} style={styles.activityRow}>
              <View style={styles.rowHeader}>
                <Text style={styles.rowTitle}>
                  {`Hoạt động ${activity.ordinal} · ${ACTIVITY_KIND_LABELS[activity.kind]}`}
                </Text>
                <Text style={styles.minutesPill}>{`${activity.minutes} phút`}</Text>
              </View>
              <Text numberOfLines={PixelRatio.getFontScale() >= 2 ? undefined : 3} style={styles.bodyText}>{activity.content}</Text>
              <View style={styles.activityFooter}>
                <View style={styles.activitySources}>
                  {draft.citations.some((citation) => citation.activityOrdinal === activity.ordinal) ? (
                    draft.citations
                      .filter((citation) => citation.activityOrdinal === activity.ordinal)
                      .map((citation, index) => (
                        <Text key={`${citation.segmentId}:${index}`} style={styles.rowSub}>
                          {`Nguồn: ${citation.materialTitle} · ${citation.locator}`}
                        </Text>
                      ))
                  ) : <Text style={styles.rowSub}>Tự biên soạn</Text>}
                </View>
                {!classEnded ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Sửa hoạt động ${activity.ordinal} ›`}
                    style={styles.editActivity}
                    onPress={() => onEditActivity(activity.ordinal)}
                  >
                    <Text style={styles.editActivityText}>Sửa ›</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ))}
        </PaperCard>
        {!classEnded ? (
          <Button singleLine
            variant="secondary"
            title="+ Thêm hoạt động"
            disabled={blocked || !canAddMoreActivities}
            onPress={onAddActivity}
          />
        ) : null}

        <SectionHeader title="Bài tập & đáp án" />
        <PaperCard style={styles.card}>
          <View style={styles.noteSection}>
            <Text style={styles.subLabel}>Bài tập về nhà cho học sinh</Text>
            <Text style={styles.bodyText}>
              {draft.homework.trim() || "Chưa có bài tập về nhà."}
            </Text>
          </View>
          <View style={[styles.noteSection, styles.dividerTop]}>
            <Text style={styles.subLabel}>Đáp án riêng tư (chỉ gia sư thấy)</Text>
            <Text style={styles.bodyText}>
              {draft.privateDraftAnswer.trim() || "Chưa có đáp án / hướng dẫn chấm riêng."}
            </Text>
          </View>
          {!classEnded ? (
            <LinkButton
              title="Sửa bài tập & đáp án ›"
              align="start"
              onPress={onEditHomework}
            />
          ) : null}
        </PaperCard>

        <SectionHeader
          title="Trích dẫn nguồn"
          meta={`${draft.citations.length} trích dẫn`}
        />
        {draft.citations.length === 0 ? (
          <PaperCard style={styles.mutedCard}>
            <Text style={styles.rowSub}>Chưa có trích dẫn nguồn học liệu nào trong bản nháp này.</Text>
          </PaperCard>
        ) : (
          <View style={styles.list}>
            {draft.citations.map((citation: Citation, index) => (
              <PaperCard
                key={`${citation.materialVersionId}:${citation.segmentId}:${index}`}
                style={styles.card}
              >
                <Text style={styles.rowTitle}>{citation.materialTitle}</Text>
                <Text style={styles.rowSub}>
                  {citation.activityOrdinal
                    ? `${citation.locator} · Hoạt động ${citation.activityOrdinal}`
                    : citation.locator}
                </Text>
                <Text style={styles.bodyText}>{citation.excerpt}</Text>
                <View style={styles.citationActions}>
                  <LinkButton
                    title={`Xem đoạn nguồn ${citation.locator} ›`}
                    align="start"
                    onPress={() => onOpenCitation(citation.segmentId)}
                  />
                  {!classEnded ? (
                    <Button singleLine
                      variant="secondary"
                      title={`Bỏ nguồn ${index + 1}`}
                      disabled={blocked}
                      onPress={() => removeCitation(index)}
                    />
                  ) : null}
                </View>
              </PaperCard>
            ))}
          </View>
        )}

        {reviewDeferredVisible ? (
          <Notice
            tone="info"
            message="Màn hình duyệt và công bố giáo án (GS10) sẽ được nối ở phần tiếp theo."
          />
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
            {unmatchedErrors.map((message) => (
              <Notice key={message} tone="danger" message={message} />
            ))}
            <CommandStatus
              command={{ ...savePlan, retry: retrySave }}
              confirmedMessage="Đã lưu bản nháp giáo án."
            />
          </>
        )}
      </ScrollView>

      {!classEnded ? (
        <StickyActionBar>
          <View style={styles.footerRow}>
            <View style={styles.saveWrap}>
              <Button singleLine
                variant="secondary"
                title="Lưu nháp"
                busy={busy}
                disabled={blocked}
                onPress={persistOverview}
              />
            </View>
            <View style={styles.reviewWrap}>
              <Button singleLine
                title="Xem lại để duyệt ›"
                size="sm"
                disabled={blocked}
                onPress={() => void handleOpenReview()}
              />
            </View>
          </View>
        </StickyActionBar>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollContent: { gap: spacing.section, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.sm },
  mutedCard: { gap: spacing.xs, backgroundColor: colors.surface, boxShadow: "none" },
  list: { gap: spacing.sm },
  activityList: { paddingVertical: 4, gap: 0 },
  activityRow: { paddingVertical: 11, gap: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.rule },
  activityFooter: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  activitySources: { flex: 1, gap: spacing.xs },
  editActivity: { minWidth: minTouchSize, minHeight: minTouchSize, justifyContent: "center", alignItems: "flex-end" },
  editActivityText: { ...typography.label, color: colors.primary },
  rowHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  rowTitle: { ...typography.rowTitle, color: colors.text, flexShrink: 1 },
  rowSub: { ...typography.meta, color: colors.textMuted },
  subLabel: { ...typography.label, color: colors.textMuted },
  minutesPill: { ...typography.badge, color: colors.info },
  bodyText: { ...typography.bodySm, color: colors.text },
  noteSection: { gap: spacing.xs },
  dividerTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, paddingTop: spacing.sm },
  citationActions: { gap: spacing.xs },
  footerRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  saveWrap: { flexGrow: 1, flexBasis: 120 },
  reviewWrap: { flexGrow: 2, flexBasis: 176 },
});
