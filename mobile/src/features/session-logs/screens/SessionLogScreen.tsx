// CL04 Nhật ký chuyên môn của gia sư (UC09; TX21–TX22; FR-31; AC-UC09-01–04; INV-20, INV-23, INV-50–54).
// Thiết kế: docs/design/ui/screens/CL04.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { combine, useClass, useSessions } from "@/features/classes/api";
import type { Class } from "@/features/classes/labels";
import type { Session } from "@/features/classes/weeks";
import { formatThousands } from "@/features/tutor-profile/schemas";
import { formatWindowVietnam } from "@/shared/form/dateTime";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { Checkbox } from "@/shared/ui/Checkbox";
import { ChoiceGroup } from "@/shared/ui/ChoiceGroup";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import {
  useAttendanceDecisions,
  useCreateLessonLogDraft,
  useCurrentLessonLog,
  useLessonLogVersion,
  useLessonLogVersions,
  usePublishLessonLog,
  useUpdateLessonLogDraft,
} from "../api";
import {
  ATTENDANCE_STATE_LABELS,
  DECISION_LABELS,
  LOG_STATUS_LABELS,
  REPORTED_ATTENDANCE_OPTIONS,
  type AttendanceDecision,
  type LogInput,
  type LogVersion,
} from "../labels";
import {
  initialLessonLogValues,
  lessonLogSchema,
  type LessonLogFormInput,
  type LessonLogFormOutput,
} from "../schemas";

type Props = {
  classId: string;
  sessionId: string;
  onBack: () => void;
  now?: () => Date;
};

const STALE_MESSAGE =
  "Nhật ký buổi học đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập được giữ lại.";
const REMINDER_72H_MS = 72 * 60 * 60 * 1000;

export function SessionLogScreen({ classId, sessionId, onBack, now = () => new Date() }: Props) {
  const clsQuery = useClass(classId);
  const sessionsQuery = useSessions(classId);
  const versionsQuery = useLessonLogVersions(sessionId);

  // Hoist mutation state above QueryScreen so transient refetches on publish do not clear CommandStatus.
  const createDraft = useCreateLessonLogDraft(sessionId);
  const updateDraft = useUpdateLessonLogDraft(sessionId);
  const publishLog = usePublishLessonLog(classId, sessionId);
  const [lastAction, setLastAction] = useState<"create" | "update" | "publish" | null>(null);
  const [reloadSeq, setReloadSeq] = useState(0);

  const versions = versionsQuery.data ?? [];
  const draftSummary = versions.find((v) => v.status === "DRAFT");
  const publishedSummary = versions.find((v) => v.status === "PUBLISHED");

  const draftQuery = useLessonLogVersion(draftSummary?.id ?? null);
  const currentQuery = useCurrentLessonLog(sessionId, publishedSummary !== undefined);
  const decisionsQuery = useAttendanceDecisions(sessionId, publishedSummary !== undefined);

  const parts = [
    clsQuery,
    sessionsQuery,
    versionsQuery,
    ...(draftSummary ? [draftQuery] : []),
    ...(publishedSummary ? [currentQuery, decisionsQuery] : []),
  ];

  const ready =
    clsQuery.data !== undefined &&
    sessionsQuery.data !== undefined &&
    versionsQuery.data !== undefined &&
    (!draftSummary || draftQuery.data !== undefined) &&
    (!publishedSummary || (currentQuery.data !== undefined && decisionsQuery.data !== undefined));

  const combinedData = ready
    ? {
        cls: clsQuery.data!,
        sessions: sessionsQuery.data!,
        versions: versionsQuery.data!,
        draftRevision: draftQuery.data ?? null,
        publishedRevision: currentQuery.data ?? null,
        decisions: decisionsQuery.data ?? [],
      }
    : undefined;

  const session = sessionsQuery.data?.find((s) => s.id === sessionId);
  const title = session ? `Nhật ký buổi ${session.ordinal}` : "Nhật ký buổi học";
  const headerBadge = draftSummary
    ? LOG_STATUS_LABELS.DRAFT
    : publishedSummary
      ? LOG_STATUS_LABELS.PUBLISHED
      : undefined;

  return (
    <QueryScreen
      title={title}
      headerRight={headerBadge ? <StatusLabel {...headerBadge} /> : undefined}
      onBack={onBack}
      query={combine(parts, combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const target = loaded.sessions.find((s) => s.id === sessionId);
        if (!target) {
          return (
            <View style={styles.padded}>
              {staleNotice}
              <Notice tone="danger" message="Không tìm thấy buổi học này trong lớp." />
            </View>
          );
        }
        return (
          <SessionLogBody
            key={`${loaded.draftRevision?.data.id ?? loaded.publishedRevision?.data.id ?? "new"}-${reloadSeq}`}
            cls={loaded.cls}
            session={target}
            versions={loaded.versions}
            draftRevision={loaded.draftRevision}
            publishedRevision={loaded.publishedRevision}
            decisions={loaded.decisions}
            staleNotice={staleNotice}
            createDraft={createDraft}
            updateDraft={updateDraft}
            publishLog={publishLog}
            lastAction={lastAction}
            onAction={setLastAction}
            onReload={async () => {
              const results = await Promise.all([
                clsQuery.refetch(),
                sessionsQuery.refetch(),
                versionsQuery.refetch(),
                ...(draftSummary ? [draftQuery.refetch()] : []),
                ...(publishedSummary ? [currentQuery.refetch(), decisionsQuery.refetch()] : []),
              ]);
              const ok = results.every((res) => !res.isError);
              if (ok) {
                createDraft.reset();
                updateDraft.reset();
                publishLog.reset();
                setLastAction(null);
                setReloadSeq((n) => n + 1);
              }
              return ok;
            }}
            now={now}
          />
        );
      }}
    </QueryScreen>
  );
}

function SessionLogBody({
  cls,
  session,
  versions,
  draftRevision,
  publishedRevision,
  decisions,
  staleNotice,
  createDraft,
  updateDraft,
  publishLog,
  lastAction,
  onAction,
  onReload,
  now,
}: {
  cls: Class;
  session: Session;
  versions: LogVersion[];
  draftRevision: { data: LogVersion; etag: string } | null;
  publishedRevision: { data: LogVersion; etag: string } | null;
  decisions: AttendanceDecision[];
  staleNotice: React.ReactNode;
  createDraft: ReturnType<typeof useCreateLessonLogDraft>;
  updateDraft: ReturnType<typeof useUpdateLessonLogDraft>;
  publishLog: ReturnType<typeof usePublishLessonLog>;
  lastAction: "create" | "update" | "publish" | null;
  onAction: (action: "create" | "update" | "publish" | null) => void;
  onReload: () => Promise<boolean>;
  now: () => Date;
}) {
  const currentTime = now();
  const hasStarted = Date.parse(session.during.start) <= currentTime.getTime();
  const ended = cls.state === "ENDED";
  const cancelled = session.state === "CANCELLED";

  // When a draft exists, edit it directly; if only published exists, show read-only until "Tạo bản sửa mới".
  const [creatingNewVersion, setCreatingNewVersion] = useState(false);
  const [confirmedReview, setConfirmedReview] = useState(false);
  const [reviewError, setReviewError] = useState<string | undefined>(undefined);
  const [confirmRepublishInput, setConfirmRepublishInput] = useState<LogInput | null>(null);

  const isEditing =
    !ended && !cancelled && hasStarted && (draftRevision !== null || publishedRevision === null || creatingNewVersion);

  const [schema] = useState(() => lessonLogSchema(now));
  const seedSource = draftRevision?.data ?? publishedRevision?.data ?? null;
  const form = useForm<LessonLogFormInput, unknown, LessonLogFormOutput>({
    resolver: zodResolver(schema),
    defaultValues: initialLessonLogValues(seedSource, session.during, currentTime),
  });

  const activeCommand =
    lastAction === "publish"
      ? publishLog.state !== "idle"
        ? publishLog
        : createDraft.state !== "idle"
          ? createDraft
          : updateDraft
      : lastAction === "update"
        ? updateDraft
        : createDraft;

  const activeError =
    publishLog.error ?? updateDraft.error ?? createDraft.error;
  const unmatchedErrors = useServerErrors(activeError, form.setError, [
    "reportedAttendance",
    "actualDate",
    "actualStartTime",
    "actualEndTime",
    "taughtContent",
    "professionalFeedback",
    "nextPlan",
  ]);

  const watchedAttendance = useWatch({ control: form.control, name: "reportedAttendance" });
  const watchedTaught = useWatch({ control: form.control, name: "taughtContent" }) ?? "";
  const watchedFeedback = useWatch({ control: form.control, name: "professionalFeedback" }) ?? "";
  const watchedPlan = useWatch({ control: form.control, name: "nextPlan" }) ?? "";

  const stale = activeCommand.state === "failed" && activeCommand.error?.kind === "stale";
  const busy =
    createDraft.state === "sending" || updateDraft.state === "sending" || publishLog.state === "sending";
  const blocked =
    busy ||
    createDraft.state === "unknown" ||
    updateDraft.state === "unknown" ||
    publishLog.state === "unknown" ||
    stale;

  const resetCommands = () => {
    createDraft.reset();
    updateDraft.reset();
    publishLog.reset();
  };

  const reloadAll = async () => {
    if (!(await onReload())) return;
    setConfirmRepublishInput(null);
  };

  const saveDraftOnly = (input: LogInput) => {
    resetCommands();
    if (draftRevision === null) {
      onAction("create");
      void createDraft.submit({ headEtag: publishedRevision?.etag ?? null, input }).then((saved) => {
        if (saved) setCreatingNewVersion(false);
      });
    } else {
      onAction("update");
      void updateDraft.submit({ logVersionId: draftRevision.data.id, etag: draftRevision.etag, input });
    }
  };

  const runPublishFlow = async (input: LogInput) => {
    onAction("publish");
    resetCommands();
    let targetDraft = draftRevision;
    if (targetDraft === null) {
      const created = await createDraft.submit({ headEtag: publishedRevision?.etag ?? null, input });
      if (!created) return;
      targetDraft = created;
      setCreatingNewVersion(false);
    } else if (form.formState.isDirty) {
      const updated = await updateDraft.submit({
        logVersionId: targetDraft.data.id,
        etag: targetDraft.etag,
        input,
      });
      if (!updated) return;
      targetDraft = updated;
    }
    const headEtag = publishedRevision?.etag ?? `"${targetDraft.data.headRevision}"`;
    await publishLog.submit({ headEtag, logVersionId: targetDraft.data.id });
  };

  const latestPublished = publishedRevision?.data ?? null;
  const latestDecision = decisions[0];
  const overdue72h =
    latestPublished !== null &&
    latestPublished.attendanceState === "PENDING" &&
    latestPublished.publishedAt !== null &&
    currentTime.getTime() - Date.parse(latestPublished.publishedAt) >= REMINDER_72H_MS;

  const confirmedMessage =
    lastAction === "publish" && publishLog.state === "confirmed"
      ? `Đã công bố nhật ký buổi ${session.ordinal} cho phụ huynh.`
      : "Đã lưu bản nháp nhật ký.";

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        <View style={styles.padded}>
          {staleNotice}

          <PaperCard style={styles.card}>
            <Text style={styles.label}>Học sinh</Text>
            <Text style={styles.value}>{cls.studentDisplayName}</Text>
            <Text style={styles.label}>Lịch kế hoạch</Text>
            <Text style={styles.value}>{formatWindowVietnam(session.during.start, session.during.end)}</Text>
            {latestPublished ? (
              <View style={styles.attendanceRow}>
                <StatusLabel {...ATTENDANCE_STATE_LABELS[latestPublished.attendanceState]} />
              </View>
            ) : null}
          </PaperCard>

          {latestPublished && latestPublished.attendanceState === "DISPUTED" ? (
            <Notice
              tone="warning"
              title="Phụ huynh báo khác biệt"
              message={`Buổi học chưa tính vào số buổi hoàn thành.${
                latestDecision?.note ? ` Ghi chú phụ huynh: "${latestDecision.note}"` : ""
              }`}
            />
          ) : null}

          {overdue72h ? (
            <Notice
              tone="info"
              message="Đã quá 72 giờ kể từ lúc công bố; vẫn đang chờ phụ huynh xác nhận tham gia."
            />
          ) : null}

          {latestDecision && latestPublished?.attendanceState !== "DISPUTED" ? (
            <PaperCard style={styles.card}>
              <Text style={styles.label}>Phản hồi của phụ huynh</Text>
              <Text style={styles.valueStrong}>{DECISION_LABELS[latestDecision.decision]}</Text>
              <Text style={styles.caption}>{`Lúc ${formatDateTime(latestDecision.decidedAt)}`}</Text>
              {latestDecision.note ? <Text style={styles.value}>{latestDecision.note}</Text> : null}
            </PaperCard>
          ) : null}

          {cancelled ? (
            <Notice tone="info" message="Buổi học đã bị hủy. Không thể ghi nhật ký cho buổi đã hủy." />
          ) : !hasStarted ? (
            <Notice
              tone="info"
              message="Buổi học chưa tới giờ bắt đầu. Bạn chỉ ghi nhận được nhật ký sau khi buổi học bắt đầu."
            />
          ) : ended && !latestPublished ? (
            <Notice tone="info" message="Lớp đã kết thúc. Không thể tạo hoặc sửa nhật ký mới." />
          ) : isEditing ? (
            <>
              {latestPublished ? (
                <Notice
                  tone="info"
                  message={`Đang có bản đã công bố (bản ${latestPublished.version}). Bản nháp này chỉ mình bạn thấy cho tới khi bạn công bố.`}
                />
              ) : null}

              <SectionHeader title="Tình trạng tham gia buổi học" />
              <PaperCard style={styles.card}>
                <ChoiceGroup
                  control={form.control}
                  name="reportedAttendance"
                  label="Tình trạng tham gia"
                  options={REPORTED_ATTENDANCE_OPTIONS}
                  hint={
                    watchedAttendance === "ABSENT"
                      ? "Buổi vắng sẽ không tính vào số buổi hoàn thành."
                      : undefined
                  }
                />
              </PaperCard>

              {watchedAttendance === "PRESENT" ? (
                <>
                  <SectionHeader title="Thời gian học thực tế (giờ Việt Nam)" />
                  <PaperCard style={styles.card}>
                    <FormTextField
                      control={form.control}
                      name="actualDate"
                      label="Ngày học thực tế"
                      placeholder="dd/mm/yyyy"
                      keyboardType="numbers-and-punctuation"
                    />
                    <FormTextField
                      control={form.control}
                      name="actualStartTime"
                      label="Bắt đầu"
                      placeholder="18:00"
                      keyboardType="numbers-and-punctuation"
                    />
                    <FormTextField
                      control={form.control}
                      name="actualEndTime"
                      label="Kết thúc"
                      placeholder="19:30"
                      keyboardType="numbers-and-punctuation"
                    />
                  </PaperCard>
                </>
              ) : null}

              <SectionHeader title="Nội dung chuyên môn" />
              <PaperCard style={styles.card}>
                <FormTextField
                  control={form.control}
                  name="taughtContent"
                  label="Nội dung đã dạy (tối đa 5.000 ký tự)"
                  hint={`${formatThousands(lengthOf(watchedTaught))}/5.000 ký tự`}
                  multiline
                />
                <FormTextField
                  control={form.control}
                  name="professionalFeedback"
                  label="Nhận xét chuyên môn (tối đa 5.000 ký tự)"
                  hint={`${formatThousands(lengthOf(watchedFeedback))}/5.000 ký tự`}
                  multiline
                />
                <FormTextField
                  control={form.control}
                  name="nextPlan"
                  label="Kế hoạch buổi tiếp theo (tối đa 5.000 ký tự)"
                  hint={`${formatThousands(lengthOf(watchedPlan))}/5.000 ký tự`}
                  multiline
                />
              </PaperCard>

              <PaperCard style={styles.card}>
                <Checkbox
                  label="Tôi xác nhận nội dung chuyên môn và thông tin tham gia buổi học là chính xác."
                  checked={confirmedReview}
                  onToggle={() => {
                    setConfirmedReview((v) => !v);
                    setReviewError(undefined);
                  }}
                  error={reviewError}
                />
              </PaperCard>
            </>
          ) : latestPublished ? (
            <PublishedLogView version={latestPublished} ended={ended} />
          ) : null}

          {versions.length > 0 ? (
            <>
              <SectionHeader title="Lịch sử phiên bản nhật ký" />
              <PaperCard style={styles.card}>
                {versions.map((v) => (
                  <View key={v.id} style={styles.versionRow}>
                    <Text style={styles.valueStrong}>{`Phiên bản ${v.version}`}</Text>
                    <StatusLabel {...LOG_STATUS_LABELS[v.status]} />
                  </View>
                ))}
              </PaperCard>
            </>
          ) : null}
        </View>
      </ScrollView>

      {isEditing || (latestPublished !== null && !ended && !cancelled && hasStarted) ? (
        <StickyActionBar>
          {stale ? (
            <Notice
              tone="warning"
              message={STALE_MESSAGE}
              action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reloadAll()} />}
            />
          ) : (
            <>
              {unmatchedErrors.map((msg) => (
                <Notice key={msg} tone="danger" message={msg} />
              ))}
              <CommandStatus command={activeCommand} confirmedMessage={confirmedMessage} />
            </>
          )}

          {isEditing ? (
            <View style={styles.footerRow}>
              <View style={styles.saveWrap}>
                <Button singleLine
                  variant="secondary"
                  title="Lưu nháp"
                  busy={(lastAction === "create" || lastAction === "update") && busy}
                  disabled={blocked}
                  onPress={form.handleSubmit(saveDraftOnly)}
                />
              </View>
              <View style={styles.publishWrap}>
                <Button singleLine
                  title="Công bố nhật ký ›"
                  busy={lastAction === "publish" && busy && confirmRepublishInput === null}
                  disabled={blocked}
                  onPress={form.handleSubmit((values) => {
                    if (!confirmedReview) {
                      setReviewError("Cần tích xác nhận chuyên môn trước khi công bố.");
                      return;
                    }
                    if (latestPublished !== null) {
                      setConfirmRepublishInput(values);
                      return;
                    }
                    void runPublishFlow(values);
                  })}
                />
              </View>
            </View>
          ) : (
            <Button singleLine
              title="Tạo bản sửa mới"
              onPress={() => {
                resetCommands();
                setCreatingNewVersion(true);
                setConfirmedReview(false);
                setReviewError(undefined);
              }}
            />
          )}
        </StickyActionBar>
      ) : null}

      <ConfirmSheet
        visible={confirmRepublishInput !== null}
        title="Công bố phiên bản nhật ký mới?"
        message={`Phiên bản ${(latestPublished?.version ?? 1) + 1} sẽ thay thế bản hiển thị hiện tại và yêu cầu phụ huynh xác nhận lại từ đầu. Các bản cũ và bài soạn lịch sử vẫn giữ nguyên.`}
        confirmTitle="Công bố nhật ký"
        busy={lastAction === "publish" && busy}
        confirmDisabled={publishLog.state === "unknown" || stale}
        onConfirm={() => {
          if (!confirmRepublishInput) return;
          const values = confirmRepublishInput;
          setConfirmRepublishInput(null);
          void runPublishFlow(values);
        }}
        onCancel={() => setConfirmRepublishInput(null)}
      />
    </KeyboardAvoidingView>
  );
}

function PublishedLogView({ version, ended }: { version: LogVersion; ended: boolean }) {
  return (
    <>
      {ended ? (
        <Notice tone="info" message="Lớp đã kết thúc. Chỉ xem nhật ký đã công bố." />
      ) : null}
      <SectionHeader title={`Bản đã công bố (bản ${version.version})`} />
      <PaperCard style={styles.card}>
        <Text style={styles.label}>Tình trạng tham gia</Text>
        <Text style={styles.valueStrong}>{version.reportedAttendance === "PRESENT" ? "Có mặt" : "Vắng"}</Text>
        {version.actualDuring ? (
          <>
            <Text style={styles.label}>Thời gian thực tế</Text>
            <Text style={styles.value}>
              {formatWindowVietnam(version.actualDuring.start, version.actualDuring.end)}
            </Text>
          </>
        ) : null}
        <Text style={styles.label}>Nội dung đã dạy</Text>
        <Text style={styles.value}>{version.taughtContent || "Chưa ghi."}</Text>
        <Text style={styles.label}>Nhận xét chuyên môn</Text>
        <Text style={styles.value}>{version.professionalFeedback || "Chưa ghi."}</Text>
        <Text style={styles.label}>Kế hoạch buổi tiếp theo</Text>
        <Text style={styles.value}>{version.nextPlan || "Chưa ghi."}</Text>
      </PaperCard>
    </>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollContent: { gap: spacing.section, paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.section },
  card: { gap: spacing.sm },
  attendanceRow: { marginTop: spacing.xs },
  label: { ...typography.meta, color: colors.textMuted },
  value: { ...typography.bodySm, color: colors.text },
  valueStrong: { ...typography.rowTitle, color: colors.text },
  caption: { ...typography.meta, color: colors.textMuted },
  versionRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  footerRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  saveWrap: { flexGrow: 1, flexBasis: 120 },
  publishWrap: { flexGrow: 2, flexBasis: 170 },
});
