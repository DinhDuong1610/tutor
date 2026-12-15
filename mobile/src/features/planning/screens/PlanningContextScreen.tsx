// GS08 Ngữ cảnh soạn bài cho buổi học (UC11; FR-24, FR-25; TX10–TX12; INV-20, INV-54).
// Thiết kế: docs/design/ui/screens/GS08.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatTime } from "@tutorbridge/shared";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { combine, useClass, useSessions } from "@/features/classes/api";
import type { Class } from "@/features/classes/labels";
import type { Session } from "@/features/classes/weeks";
import { useMaterials } from "@/features/materials/api";
import { materialSubtitle, type MaterialVersion } from "@/features/materials/labels";
import { formatWindowVietnam } from "@/shared/form/dateTime";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { Checkbox } from "@/shared/ui/Checkbox";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import {
  useAiAvailability,
  useAiJob,
  useAiJobs,
  useCancelAiJob,
  useCreateAiJob,
  useCreateContext,
  useCreatePlanVersion,
  useEligiblePreviousLogs,
  usePlanVersions,
  type EligibleLogEntry,
} from "../api";
import {
  AI_JOB_STATE_LABELS,
  aiDisabledMessage,
  aiJobFailureMessage,
  DRAFT_STATE_LABELS,
  isAiJobPending,
  ORIGIN_LABELS,
  type AiAvailability,
  type AiJob,
  type Context,
  type PlanDraft,
} from "../labels";
import {
  contextTopicSchema,
  MAX_CONTEXT_SOURCES,
  TOPIC_MAX,
  type ContextTopicForm,
} from "../schemas";

type Props = {
  classId: string;
  sessionId?: string;
  onBack: () => void;
  /** Opens GS09 draft editor when a draft is opened or created. */
  onOpenDraft: (planVersionId: string) => void;
  /** Optional navigation to GS06 materials list. */
  onOpenMaterials?: () => void;
  /** Optional navigation to GS07 material detail / grant screen. */
  onOpenMaterial?: (materialVersionId: string) => void;
  /** Override AI job polling interval in tests. */
  pollIntervalMs?: number;
};

function isUpcomingSession(session: Session): boolean {
  return session.state === "SCHEDULED" && session.resultState === "UPCOMING";
}

export function PlanningContextScreen({
  classId,
  sessionId,
  onBack,
  onOpenDraft,
  onOpenMaterials,
  onOpenMaterial,
  pollIntervalMs = 3000,
}: Props) {
  const clsQuery = useClass(classId);
  const sessionsQuery = useSessions(classId);
  const materialsQuery = useMaterials(classId);
  const aiAvailabilityQuery = useAiAvailability(classId);
  const aiJobsQuery = useAiJobs(classId);

  const [selectedSessionId, setSelectedSessionId] = useState<string | null>(sessionId ?? null);
  const [hasSwitchedSession, setHasSwitchedSession] = useState(false);
  const activeSession =
    (selectedSessionId
      ? sessionsQuery.data?.find((s) => s.id === selectedSessionId)
      : undefined) ??
    (!sessionId
      ? sessionsQuery.data?.find(isUpcomingSession) ??
        sessionsQuery.data?.find((s) => s.state === "SCHEDULED")
      : undefined);
  const resolvedSessionId = activeSession?.id ?? sessionId ?? "";

  const planVersionsQuery = usePlanVersions(classId, resolvedSessionId);
  const eligibleLogs = useEligiblePreviousLogs(sessionsQuery.data, resolvedSessionId);

  const [trackedJobId, setTrackedJobId] = useState<string | null>(null);
  const [actionMode, setActionMode] = useState<"ai" | "manual" | null>(null);
  const [frozenContext, setFrozenContext] = useState<Context | null>(null);
  const autoOpenedJobs = useRef<Set<string>>(new Set());

  const createContext = useCreateContext(classId);
  const createAiJob = useCreateAiJob(classId);
  const cancelAiJob = useCancelAiJob(classId);
  const createPlan = useCreatePlanVersion(classId, resolvedSessionId);

  const serverPendingJob = aiJobsQuery.data?.find((j) => isAiJobPending(j.state));
  const activeJobId =
    trackedJobId ??
    createAiJob.result?.id ??
    cancelAiJob.result?.id ??
    serverPendingJob?.id ??
    null;
  const activeJobQuery = useAiJob(activeJobId, pollIntervalMs);
  const activeJob = activeJobQuery.data ?? serverPendingJob ?? null;

  useEffect(() => {
    if (
      activeJob &&
      activeJob.state === "COMPLETED" &&
      activeJob.resultPlanVersionId &&
      !autoOpenedJobs.current.has(activeJob.id)
    ) {
      autoOpenedJobs.current.add(activeJob.id);
      onOpenDraft(activeJob.resultPlanVersionId);
    }
  }, [activeJob, onOpenDraft]);

  const ready =
    clsQuery.data !== undefined &&
    sessionsQuery.data !== undefined &&
    materialsQuery.data !== undefined &&
    aiAvailabilityQuery.data !== undefined &&
    aiJobsQuery.data !== undefined &&
    (!resolvedSessionId ||
      ((planVersionsQuery.data !== undefined || hasSwitchedSession) &&
        (!eligibleLogs.isPending || hasSwitchedSession)));

  const nonBlockingPart = <T extends { isPending: boolean }>(part: T): T =>
    hasSwitchedSession ? { ...part, isPending: false } : part;

  const parts = [
    clsQuery,
    sessionsQuery,
    materialsQuery,
    aiAvailabilityQuery,
    aiJobsQuery,
    ...(resolvedSessionId ? [nonBlockingPart(planVersionsQuery), nonBlockingPart(eligibleLogs)] : []),
  ];

  const combinedData = ready
    ? {
        cls: clsQuery.data!,
        sessions: sessionsQuery.data!,
        materials: materialsQuery.data!,
        aiAvailability: aiAvailabilityQuery.data!,
        planVersions: planVersionsQuery.data ?? [],
        eligibleLogs: eligibleLogs.entries,
      }
    : undefined;

  const subtitle = activeSession
    ? `Buổi ${activeSession.ordinal} · ${formatWindowVietnam(activeSession.during.start, activeSession.during.end)}`
    : undefined;

  return (
    <QueryScreen
      title="Soạn bài cho buổi"
      subtitle={subtitle}
      onBack={onBack}
      query={combine(parts, combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const target =
          (selectedSessionId
            ? loaded.sessions.find((s) => s.id === selectedSessionId)
            : undefined) ??
          (!sessionId
            ? loaded.sessions.find(isUpcomingSession) ??
              loaded.sessions.find((s) => s.state === "SCHEDULED")
            : undefined);
        if (!target) {
          return (
            <View style={styles.padded}>
              {staleNotice}
              <Notice
                tone="danger"
                message="Không tìm thấy buổi học này trong lớp."
                action={<Button singleLine variant="secondary" title="Quay lại" onPress={onBack} />}
              />
            </View>
          );
        }
        const selectableSessions = loaded.sessions.filter(
          (s) => isUpcomingSession(s) || s.id === target.id,
        );
        return (
          <PlanningContextBody
            cls={loaded.cls}
            session={target}
            selectableSessions={selectableSessions}
            materials={loaded.materials}
            aiAvailability={loaded.aiAvailability}
            planVersions={loaded.planVersions}
            eligibleLogs={loaded.eligibleLogs}
            activeJob={activeJob}
            staleNotice={staleNotice}
            actionMode={actionMode}
            onActionMode={setActionMode}
            frozenContext={frozenContext}
            onFrozenContext={setFrozenContext}
            onTrackedJob={setTrackedJobId}
            onSelectSession={(nextSessionId) => {
              setHasSwitchedSession(true);
              setSelectedSessionId(nextSessionId);
              setFrozenContext(null);
              createContext.reset();
              createAiJob.reset();
              createPlan.reset();
            }}
            createContext={createContext}
            createAiJob={createAiJob}
            cancelAiJob={cancelAiJob}
            createPlan={createPlan}
            onOpenDraft={onOpenDraft}
            onOpenMaterials={onOpenMaterials}
            onOpenMaterial={onOpenMaterial}
          />
        );
      }}
    </QueryScreen>
  );
}

function PlanningContextBody({
  cls,
  session,
  selectableSessions,
  materials,
  aiAvailability,
  planVersions,
  eligibleLogs,
  activeJob,
  staleNotice,
  actionMode,
  onActionMode,
  frozenContext,
  onFrozenContext,
  onTrackedJob,
  onSelectSession,
  createContext,
  createAiJob,
  cancelAiJob,
  createPlan,
  onOpenDraft,
  onOpenMaterials,
  onOpenMaterial,
}: {
  cls: Pick<Class, "id" | "state" | "durationMinutes" | "effectiveGoalVersionId" | "goal">;
  session: Session;
  selectableSessions: readonly Session[];
  materials: readonly MaterialVersion[];
  aiAvailability: AiAvailability;
  planVersions: readonly PlanDraft[];
  eligibleLogs: readonly EligibleLogEntry[];
  activeJob: AiJob | null;
  staleNotice: React.ReactNode;
  actionMode: "ai" | "manual" | null;
  onActionMode: (mode: "ai" | "manual" | null) => void;
  frozenContext: Context | null;
  onFrozenContext: (ctx: Context | null) => void;
  onTrackedJob: (jobId: string | null) => void;
  onSelectSession: (sessionId: string) => void;
  createContext: ReturnType<typeof useCreateContext>;
  createAiJob: ReturnType<typeof useCreateAiJob>;
  cancelAiJob: ReturnType<typeof useCancelAiJob>;
  createPlan: ReturnType<typeof useCreatePlanVersion>;
  onOpenDraft: (planVersionId: string) => void;
  onOpenMaterials?: () => void;
  onOpenMaterial?: (materialVersionId: string) => void;
}) {
  const readyMaterials = materials.filter((m) => m.state === "READY");
  const [selectedSourceIds, setSelectedSourceIds] = useState<Set<string>>(() => new Set());
  const [excludedLogIds, setExcludedLogIds] = useState<Set<string>>(() => new Set());
  const [sourceLimitNotice, setSourceLimitNotice] = useState(false);
  const [sessionPickerOpen, setSessionPickerOpen] = useState(false);
  const [goalExpanded, setGoalExpanded] = useState(false);

  const form = useForm<ContextTopicForm>({
    resolver: zodResolver(contextTopicSchema),
    defaultValues: { topic: "" },
  });
  const topicValue = useWatch({ control: form.control, name: "topic" }) ?? "";

  const activeCmd =
    actionMode === "ai"
      ? createAiJob.state !== "idle"
        ? createAiJob
        : createContext
      : actionMode === "manual"
        ? createPlan.state !== "idle"
          ? createPlan
          : createContext
        : createContext;

  const unmatchedErrors = useServerErrors(activeCmd.error, form.setError, ["topic"]);

  const ended = cls.state === "ENDED";
  const cancelled = session.state === "CANCELLED";
  const readOnly = ended || cancelled;
  const busy =
    createContext.state === "sending" ||
    createAiJob.state === "sending" ||
    createPlan.state === "sending";
  const hasUnknown =
    createContext.state === "unknown" ||
    createAiJob.state === "unknown" ||
    createPlan.state === "unknown";
  const hasPendingJob = activeJob !== null && isAiJobPending(activeJob.state);
  const blocked = readOnly || busy || hasUnknown;

  const aiQuotaAvailable =
    aiAvailability.enabled &&
    aiAvailability.classDayRemaining > 0 &&
    aiAvailability.tutorDayRemaining > 0;

  const chosenMaterials = readyMaterials.filter((m) => selectedSourceIds.has(m.id));
  const missingAiMaterials = chosenMaterials.filter((m) => !m.capabilities.useAi);
  const missingAiGrant = missingAiMaterials.length > 0;
  const selectedLogs = eligibleLogs.filter((e) => !excludedLogIds.has(e.log.id));
  const longGoal = lengthOf(cls.goal) > 240;

  const toggleSource = (id: string) => {
    if (blocked || hasPendingJob) return;
    onFrozenContext(null);
    setSelectedSourceIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
        setSourceLimitNotice(false);
        return next;
      }
      if (next.size >= MAX_CONTEXT_SOURCES) {
        setSourceLimitNotice(true);
        return prev;
      }
      setSourceLimitNotice(false);
      next.add(id);
      return next;
    });
  };

  const toggleLog = (logId: string) => {
    if (blocked || hasPendingJob) return;
    onFrozenContext(null);
    setExcludedLogIds((prev) => {
      const next = new Set(prev);
      if (next.has(logId)) next.delete(logId);
      else next.add(logId);
      return next;
    });
  };

  const ensureContext = async (topic: string): Promise<Context | null> => {
    if (frozenContext && frozenContext.sessionId === session.id && frozenContext.topic === topic) {
      return frozenContext;
    }
    const created = await createContext.submit({
      sessionId: session.id,
      goalVersionId: cls.effectiveGoalVersionId,
      topic,
      sources: chosenMaterials.map((m) => ({
        materialVersionId: m.id,
        accessEpoch: m.accessEpoch,
      })),
      eligibleLogVersionIds: selectedLogs.map((entry) => entry.log.id),
      configVersion: aiAvailability.policyVersion || "v1",
    });
    if (!created) return null;
    onFrozenContext(created);
    return created;
  };

  const startAiDraft = form.handleSubmit(async (values) => {
    if (missingAiGrant) return;
    onActionMode("ai");
    createContext.reset();
    createAiJob.reset();
    createPlan.reset();
    cancelAiJob.reset();
    const ctx = await ensureContext(values.topic);
    if (!ctx) return;
    const jobRes = await createAiJob.submit({ contextId: ctx.id });
    if (jobRes) {
      onTrackedJob(jobRes.id);
    }
  });

  const startManualDraft = form.handleSubmit(async (values) => {
    onActionMode("manual");
    createContext.reset();
    createAiJob.reset();
    createPlan.reset();
    const ctx = await ensureContext(values.topic);
    if (!ctx) return;
    const goalText = cls.goal.trim() || `Mục tiêu buổi ${session.ordinal}`;
    const planRes = await createPlan.submit({
      contextId: ctx.id,
      title: values.topic,
      goal: goalText,
      activities: [
        {
          ordinal: 1,
          kind: "REVIEW",
          content: "Ôn lại kiến thức trọng tâm trước khi vào bài mới.",
          minutes: Math.min(15, cls.durationMinutes),
        },
      ],
      homework: "",
      privateDraftAnswer: "",
      citations: [],
    });
    if (planRes) {
      onOpenDraft(planRes.data.id);
    }
  });

  const handleRetryActive = async () => {
    if (actionMode === "ai" && createAiJob.state === "unknown") {
      const jobRes = await createAiJob.retry();
      if (jobRes) onTrackedJob(jobRes.id);
      return;
    }
    if (actionMode === "manual" && createPlan.state === "unknown") {
      const planRes = await createPlan.retry();
      if (planRes) onOpenDraft(planRes.data.id);
      return;
    }
    const ctxRes = await createContext.retry();
    if (!ctxRes) return;
    onFrozenContext(ctxRes);
    if (actionMode === "ai") {
      const jobRes = await createAiJob.submit({ contextId: ctxRes.id });
      if (jobRes) onTrackedJob(jobRes.id);
    } else if (actionMode === "manual") {
      const goalText = cls.goal.trim() || `Mục tiêu buổi ${session.ordinal}`;
      const planRes = await createPlan.submit({
        contextId: ctxRes.id,
        title: topicValue.trim() || `Giáo án buổi ${session.ordinal}`,
        goal: goalText,
        activities: [
          {
            ordinal: 1,
            kind: "REVIEW",
            content: "Ôn lại kiến thức trọng tâm trước khi vào bài mới.",
            minutes: Math.min(15, cls.durationMinutes),
          },
        ],
        homework: "",
        privateDraftAnswer: "",
        citations: [],
      });
      if (planRes) onOpenDraft(planRes.data.id);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {staleNotice}

        {readOnly ? (
          <Notice
            tone="info"
            message={
              cancelled
                ? "Buổi học này đã hủy nên không soạn giáo án mới."
                : "Lớp học đã kết thúc nên không tạo giáo án mới."
            }
          />
        ) : null}

        <SectionHeader title="Buổi học" />
        <PaperCard style={styles.sessionCard}>
          <View style={styles.rowHeader}>
            <Text style={styles.bodyStrong}>
              {`Buổi ${session.ordinal} · ${cls.durationMinutes} phút`}
            </Text>
            {selectableSessions.length > 1 && !readOnly && !hasPendingJob ? (
              <LinkButton title="Đổi ›" onPress={() => setSessionPickerOpen(true)} />
            ) : null}
          </View>
          <Text style={styles.rowSub}>{formatWindowVietnam(session.during.start, session.during.end)}</Text>
        </PaperCard>

        {planVersions.length > 0 ? (
          <>
            <SectionHeader title="Bản soạn hiện có" meta={`${planVersions.length} bản`} />
            <PaperCard style={styles.card}>
              {planVersions.map((draft, index) => (
                <View key={draft.id} style={[styles.rowBlock, index > 0 && styles.dividerTop]}>
                  <View style={styles.rowHeader}>
                    <Text style={styles.rowTitle}>{draft.title}</Text>
                    <StatusLabel {...DRAFT_STATE_LABELS[draft.state]} />
                  </View>
                  <Text style={styles.rowSub}>
                    {`Bản ${draft.version} · ${ORIGIN_LABELS[draft.origin]} · ${draft.activities.length} hoạt động`}
                  </Text>
                  <Button singleLine
                    variant="secondary"
                    title={draft.state === "DRAFT" ? "Tiếp tục sửa nháp ›" : "Mở xem lại ›"}
                    onPress={() => onOpenDraft(draft.id)}
                  />
                </View>
              ))}
            </PaperCard>
          </>
        ) : null}

        {activeJob ? (
          <PaperCard style={styles.card}>
            <View style={styles.rowHeader}>
              <Text style={styles.sectionTitle}>Trạng thái tạo nháp AI</Text>
              <StatusLabel {...AI_JOB_STATE_LABELS[activeJob.state]} />
            </View>
            {isAiJobPending(activeJob.state) ? (
              <>
                <Text style={styles.bodyText}>
                  {`Hệ thống đang tạo bản nháp (hạn xử lý lúc ${formatTime(activeJob.deadlineAt)}). Trong lúc chờ bạn không cần thao tác lại.`}
                </Text>
                <Button singleLine
                  variant="secondary"
                  title="Hủy yêu cầu AI"
                  busy={cancelAiJob.state === "sending"}
                  disabled={cancelAiJob.state === "unknown"}
                  onPress={() => {
                    onTrackedJob(activeJob.id);
                    void cancelAiJob.submit({ jobId: activeJob.id, reasonCode: "OTHER" });
                  }}
                />
                {cancelAiJob.state !== "confirmed" ? (
                  <CommandStatus command={cancelAiJob} confirmedMessage="" />
                ) : null}
              </>
            ) : activeJob.state === "COMPLETED" && activeJob.resultPlanVersionId ? (
              <Button singleLine
                title="Mở bản nháp từ AI ›"
                onPress={() => onOpenDraft(activeJob.resultPlanVersionId!)}
              />
            ) : activeJob.state === "CANCELLED" ? (
              <Notice tone="info" message="Yêu cầu AI đã được hủy. Bạn có thể tự soạn thủ công hoặc gửi yêu cầu mới." />
            ) : (
              <Notice tone="warning" message={aiJobFailureMessage(activeJob.failureCode)} />
            )}
          </PaperCard>
        ) : null}

        <SectionHeader title="Mục tiêu lớp học" />
        <PaperCard style={styles.mutedCard}>
          <Text numberOfLines={longGoal && !goalExpanded ? 4 : undefined} style={styles.bodyStrong}>
            {cls.goal || "Chưa có mô tả mục tiêu chi tiết."}
          </Text>
          {longGoal ? (
            <LinkButton
              title={goalExpanded ? "Thu gọn" : "Xem thêm ›"}
              align="start"
              onPress={() => setGoalExpanded((v) => !v)}
            />
          ) : null}
          <Text style={styles.rowSub}>Khóa theo phiên bản mục tiêu đang hiệu lực của lớp</Text>
        </PaperCard>

        <FormTextField
          control={form.control}
          name="topic"
          label="Chủ đề buổi học *"
          hint={`Ví dụ: Hằng đẳng thức đáng nhớ và phân tích đa thức. Tối đa 500 ký tự. (${lengthOf(topicValue)}/${TOPIC_MAX})`}
          multiline
          maxLength={TOPIC_MAX}
          editable={!blocked && !hasPendingJob}
        />

        <SectionHeader title="Nhật ký buổi trước làm ngữ cảnh" meta={`${selectedLogs.length}/${eligibleLogs.length}`} />
        {eligibleLogs.length === 0 ? (
          <PaperCard style={styles.mutedCard}>
            <Text style={styles.rowSub}>
              Chưa có nhật ký buổi trước nào được cả hai phía xác nhận. Bạn vẫn soạn bài bình thường.
            </Text>
          </PaperCard>
        ) : (
          <PaperCard style={styles.card}>
            {eligibleLogs.map((entry) => {
              const checked = !excludedLogIds.has(entry.log.id);
              const detailParts = [
                entry.log.taughtContent.trim(),
                entry.log.nextPlan.trim() ? `Kế hoạch tiếp theo: ${entry.log.nextPlan.trim()}` : "",
              ].filter(Boolean);
              return (
                <Checkbox
                  key={entry.log.id}
                  label={`Buổi ${entry.session.ordinal} · Đã xác nhận hai phía`}
                  hint={detailParts.join(" · ") || "Đã xác nhận tham gia"}
                  checked={checked}
                  disabled={blocked || hasPendingJob}
                  onToggle={() => toggleLog(entry.log.id)}
                />
              );
            })}
          </PaperCard>
        )}

        <SectionHeader
          title="Nguồn dùng cho bài"
          meta={`${selectedSourceIds.size}/${MAX_CONTEXT_SOURCES} đã chọn`}
        />
        {readyMaterials.length === 0 ? (
          <Notice
            tone="info"
            message="Lớp chưa có học liệu ở trạng thái Sẵn sàng. Bạn vẫn có thể tự soạn thủ công."
            action={
              onOpenMaterials ? (
                <LinkButton title="Mở kho học liệu ›" align="start" onPress={onOpenMaterials} />
              ) : undefined
            }
          />
        ) : (
          <PaperCard style={styles.card}>
            {readyMaterials.map((material) => {
              const checked = selectedSourceIds.has(material.id);
              const hitLimit = !checked && selectedSourceIds.size >= MAX_CONTEXT_SOURCES;
              const missingDerivative = !material.capabilities.readDerivative;
              const missingAi = !material.capabilities.useAi;
              const capabilityNote = missingDerivative
                ? " · Chưa cấp quyền đọc bài soạn cho phụ huynh"
                : missingAi
                  ? " · Chưa bật quyền Dùng cho AI (vẫn soạn thủ công được)"
                  : "";
              return (
                <View key={material.id} style={styles.sourceWrap}>
                  <Checkbox
                    label={material.title}
                    hint={`${materialSubtitle(material)}${capabilityNote}`}
                    checked={checked}
                    disabled={blocked || hasPendingJob || hitLimit || missingDerivative}
                    onToggle={() => toggleSource(material.id)}
                  />
                  {(missingDerivative || missingAi) && onOpenMaterial ? (
                    <LinkButton
                      title={`Cấp quyền ${material.title} ›`}
                      align="start"
                      onPress={() => onOpenMaterial(material.id)}
                    />
                  ) : null}
                </View>
              );
            })}
          </PaperCard>
        )}

        {sourceLimitNotice ? (
          <Notice tone="info" message="Mỗi lần soạn chỉ chọn tối đa 5 học liệu sẵn sàng." />
        ) : null}

        <SectionHeader title="Trợ lý AI" />
        {aiQuotaAvailable ? (
          <PaperCard style={styles.card}>
            <Text style={styles.bodyStrong}>
              {`AI sẵn sàng · còn ${aiAvailability.classDayRemaining}/5 lượt của lớp · còn ${aiAvailability.tutorDayRemaining}/20 lượt của bạn`}
            </Text>
            {missingAiGrant ? (
              <Notice
                tone="warning"
                message="Học liệu đã chọn chưa có quyền Dùng cho AI. Bạn vẫn có thể tự soạn thủ công, hoặc mở học liệu để cấp quyền."
                action={
                  onOpenMaterial && missingAiMaterials[0] ? (
                    <LinkButton
                      title={`Cấp quyền ${missingAiMaterials[0].title} ›`}
                      align="start"
                      onPress={() => onOpenMaterial(missingAiMaterials[0].id)}
                    />
                  ) : undefined
                }
              />
            ) : null}
          </PaperCard>
        ) : (
          <Notice
            tone="info"
            message={
              aiAvailability.enabled
                ? "Đã hết lượt tạo AI trong ngày hôm nay. Bạn vẫn có thể tự soạn thủ công."
                : aiDisabledMessage(aiAvailability.reasonCode)
            }
          />
        )}

        {unmatchedErrors.map((message) => (
          <Notice key={message} tone="danger" message={message} />
        ))}
        {activeCmd.state !== "confirmed" ? (
          <CommandStatus
            command={{ ...activeCmd, retry: handleRetryActive }}
            confirmedMessage=""
          />
        ) : null}
      </ScrollView>

      {!readOnly ? (
        <StickyActionBar>
          <View style={styles.footerRow}>
            <View style={styles.manualWrap}>
              <Button singleLine
                variant="secondary"
                title="Soạn thủ công ›"
                size="sm"
                busy={busy && actionMode === "manual"}
                disabled={blocked}
                onPress={startManualDraft}
              />
            </View>
            {aiAvailability.enabled ? <View style={styles.aiWrap}>
              <Button singleLine
                title="Tạo nháp bằng AI ›"
                size="sm"
                busy={busy && actionMode === "ai"}
                disabled={blocked || !aiQuotaAvailable || hasPendingJob || missingAiGrant}
                onPress={startAiDraft}
              />
            </View> : null}
          </View>
        </StickyActionBar>
      ) : null}

      <SessionPickerSheet
        visible={sessionPickerOpen}
        sessions={selectableSessions}
        selectedId={session.id}
        onSelect={(nextId) => {
          setSessionPickerOpen(false);
          if (nextId !== session.id) {
            onSelectSession(nextId);
          }
        }}
        onClose={() => setSessionPickerOpen(false)}
      />
    </KeyboardAvoidingView>
  );
}

function SessionPickerSheet({
  visible,
  sessions,
  selectedId,
  onSelect,
  onClose,
}: {
  visible: boolean;
  sessions: readonly Session[];
  selectedId: string;
  onSelect: (sessionId: string) => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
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
            Chọn buổi học
          </Text>
          <ScrollView contentContainerStyle={styles.sheetList}>
            {sessions.map((item) => {
              const active = item.id === selectedId;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  accessibilityLabel={`Buổi ${item.ordinal}. ${formatWindowVietnam(item.during.start, item.during.end)}`}
                  onPress={() => onSelect(item.id)}
                  style={[styles.sessionOption, active && styles.sessionOptionSelected]}
                >
                  <Text style={styles.rowTitle}>{`Buổi ${item.ordinal}`}</Text>
                  <Text style={styles.rowSub}>{formatWindowVietnam(item.during.start, item.during.end)}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
          <Button singleLine variant="secondary" title="Đóng" onPress={onClose} />
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  padded: { gap: spacing.section },
  scrollContent: { gap: spacing.section, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.sm },
  sessionCard: { gap: spacing.xs, paddingVertical: spacing.sm },
  mutedCard: { gap: spacing.xs, backgroundColor: colors.paperNote, boxShadow: "none" },
  sectionTitle: { ...typography.rowTitle, color: colors.text, flexShrink: 1 },
  rowBlock: { gap: spacing.xs },
  dividerTop: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, paddingTop: spacing.sm },
  rowHeader: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  rowTitle: { ...typography.rowTitle, color: colors.text, flexShrink: 1 },
  rowSub: { ...typography.meta, color: colors.textMuted },
  bodyText: { ...typography.bodySm, color: colors.text },
  bodyStrong: { ...typography.rowTitle, color: colors.text },
  sourceWrap: { gap: spacing.xs },
  footerRow: { flexDirection: "row", gap: spacing.sm },
  manualWrap: { flex: 1 },
  aiWrap: { flex: 1 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: `${colors.text}66` },
  modalFill: { flex: 1 },
  sheet: {
    gap: spacing.section,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    maxHeight: "75%",
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: radius.full, backgroundColor: colors.border },
  sheetTitle: { ...typography.heading, color: colors.text },
  sheetList: { gap: spacing.sm },
  sessionOption: {
    minHeight: minTouchSize,
    gap: spacing.xs,
    padding: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.divider,
    backgroundColor: colors.card,
  },
  sessionOptionSelected: { borderColor: colors.primary, backgroundColor: colors.accentSurface },
});
