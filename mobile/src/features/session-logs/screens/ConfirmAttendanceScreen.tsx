// CL05 Xác nhận tham gia buổi học (UC09; TX22; FR-31; AC-UC09-04–05; INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/CL05.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { combine, useClass, useSessions } from "@/features/classes/api";
import { ClassChild } from "@/features/classes/components/ClassChild";
import type { Class } from "@/features/classes/labels";
import type { Session } from "@/features/classes/weeks";
import { useStudents } from "@/features/students/api";
import { formatWindowVietnam } from "@/shared/form/dateTime";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { WashiNoteCard, type WashiNoteSection } from "@/shared/ui/WashiNoteCard";
import { colors, radius, spacing, typography } from "@/shared/ui/theme";
import {
  useAttendanceDecisions,
  useOptionalCurrentLessonLog,
  useRespondToLessonLog,
  type OptionalLessonLog,
} from "../api";
import {
  ATTENDANCE_STATE_LABELS,
  DECISION_LABELS,
  type AttendanceDecision,
} from "../labels";
import {
  disputeAttendanceSchema,
  SECTION_MAX,
  type DisputeAttendanceForm,
} from "../schemas";

type Props = {
  classId: string;
  sessionId: string;
  onBack: () => void;
  /** Opens COM03 support screen after a dispute; omitted while COM03 is unbuilt. */
  onSupport?: () => void;
  /** Parent switched to another child in StudentSwitcher (`AC-UC02-01`). */
  onOtherChild?: () => void;
  /** Opens PH02 student management from StudentSwitcher. */
  onManageStudents?: () => void;
  /** Clock override for 72h pending reminder checks (`INV-51`). */
  now?: () => Date;
};

const STALE_MESSAGE =
  "Nhật ký buổi học đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập được giữ lại.";
const REMINDER_72H_MS = 72 * 60 * 60 * 1000;

export function ConfirmAttendanceScreen({
  classId,
  sessionId,
  onBack,
  onSupport,
  onOtherChild,
  onManageStudents,
  now = () => new Date(),
}: Props) {
  const clsQuery = useClass(classId);
  const sessionsQuery = useSessions(classId);
  const studentsQuery = useStudents();
  const currentLogQuery = useOptionalCurrentLessonLog(sessionId);
  const isPublished = currentLogQuery.data?.kind === "published";
  const decisionsQuery = useAttendanceDecisions(sessionId, isPublished);

  // Hoist mutation above QueryScreen so transient refetches after respondToLessonLog never wipe CommandStatus.
  const respond = useRespondToLessonLog(classId, sessionId);

  const parts = [
    clsQuery,
    sessionsQuery,
    studentsQuery,
    currentLogQuery,
    ...(isPublished ? [decisionsQuery] : []),
  ];

  const allStudents = studentsQuery.data?.pages.flatMap((page) => page.items);

  const ready =
    clsQuery.data !== undefined &&
    sessionsQuery.data !== undefined &&
    allStudents !== undefined &&
    currentLogQuery.data !== undefined &&
    (!isPublished || decisionsQuery.data !== undefined);

  const combinedData = ready
    ? {
        cls: clsQuery.data!,
        sessions: sessionsQuery.data!,
        students: allStudents!,
        currentLog: currentLogQuery.data!,
        decisions: decisionsQuery.data ?? [],
      }
    : undefined;

  const session = sessionsQuery.data?.find((s) => s.id === sessionId);
  const subtitle = session
    ? `Buổi ${session.ordinal} · ${formatWindowVietnam(session.during.start, session.during.end)}`
    : undefined;

  const publishedLog = currentLogQuery.data?.kind === "published" ? currentLogQuery.data.data : null;
  const headerAttendanceState =
    respond.state === "confirmed" && respond.result
      ? respond.result.data.decision === "AGREE"
        ? "AGREED"
        : "DISPUTED"
      : ready
        ? publishedLog?.attendanceState
        : undefined;
  const headerBadge =
    headerAttendanceState === "AGREED" && publishedLog?.reportedAttendance === "ABSENT"
      ? ({ label: "Đã xác nhận vắng", tone: "neutral", icon: "check_circle" } as const)
      : headerAttendanceState
        ? ATTENDANCE_STATE_LABELS[headerAttendanceState]
        : undefined;

  return (
    <QueryScreen
      title="Xác nhận tham gia buổi"
      subtitle={subtitle}
      headerRight={headerBadge ? <StatusLabel {...headerBadge} /> : undefined}
      onBack={onBack}
      query={combine(parts, combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => {
        const child = loaded.students.find((s) => s.id === loaded.cls.studentId);
        const switcher = child ? (
          <ClassChild
            students={loaded.students}
            childId={child.id}
            onOtherChild={onOtherChild}
            onManageStudents={onManageStudents}
          />
        ) : null;
        const target = loaded.sessions.find((s) => s.id === sessionId);
        if (!target) {
          return (
            <View style={styles.fill}>
              {switcher}
              <View style={[styles.padded, styles.paddedHorizontal]}>
                {staleNotice}
                <Notice
                  tone="danger"
                  message="Không tìm thấy buổi học này trong lớp."
                  action={<Button variant="secondary" title="Quay lại" onPress={onBack} />}
                />
              </View>
            </View>
          );
        }
        return (
          <ConfirmAttendanceBody
            key={loaded.currentLog.kind}
            cls={loaded.cls}
            session={target}
            switcher={switcher}
            currentLog={loaded.currentLog}
            decisions={loaded.decisions}
            staleNotice={staleNotice}
            respond={respond}
            now={now}
            onReload={async () => {
              const results = await Promise.all([
                clsQuery.refetch(),
                sessionsQuery.refetch(),
                studentsQuery.refetch(),
                currentLogQuery.refetch(),
                ...(isPublished ? [decisionsQuery.refetch()] : []),
              ]);
              const ok = results.every((res) => !res.isError);
              if (ok) {
                respond.reset();
              }
              return ok;
            }}
            onBack={onBack}
            onSupport={onSupport}
          />
        );
      }}
    </QueryScreen>
  );
}

function ConfirmAttendanceBody({
  cls,
  session,
  switcher,
  currentLog,
  decisions,
  staleNotice,
  respond,
  now,
  onReload,
  onBack,
  onSupport,
}: {
  cls: Pick<Class, "id" | "state" | "durationMinutes">;
  session: Session;
  switcher: React.ReactNode;
  currentLog: OptionalLessonLog;
  decisions: readonly AttendanceDecision[];
  staleNotice: React.ReactNode;
  respond: ReturnType<typeof useRespondToLessonLog>;
  now: () => Date;
  onReload: () => Promise<boolean>;
  onBack: () => void;
  onSupport?: () => void;
}) {
  const [disputeOpen, setDisputeOpen] = useState(false);
  const [supportDeferredVisible, setSupportDeferredVisible] = useState(false);

  const form = useForm<DisputeAttendanceForm>({
    resolver: zodResolver(disputeAttendanceSchema),
    defaultValues: { note: "" },
  });
  const noteValue = useWatch({ control: form.control, name: "note" }) ?? "";
  const unmatchedErrors = useServerErrors(respond.error, form.setError, ["note"]);

  if (currentLog.kind === "unpublished") {
    return (
      <View style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollPlain}>
          {switcher}
          <View style={styles.paddedHorizontal}>
            {staleNotice}
            <Notice
              tone="info"
              title="Chưa có nhật ký buổi học"
              message="Gia sư chưa công bố nhật ký cho buổi học này. Bạn sẽ nhận được thông báo khi nhật ký được công bố."
              action={<Button variant="secondary" title="Quay lại" onPress={onBack} />}
            />
          </View>
        </ScrollView>
      </View>
    );
  }

  const log = currentLog.data;
  const headEtag = currentLog.etag;
  const effectiveDecision =
    respond.state === "confirmed" && respond.result
      ? respond.result.data.decision === "AGREE"
        ? "AGREED"
        : "DISPUTED"
      : log.attendanceState;

  const ended = cls.state === "ENDED";
  const cancelled = session.state === "CANCELLED";
  const canRespond =
    !ended &&
    !cancelled &&
    (effectiveDecision === "PENDING" || effectiveDecision === "NOT_REQUESTED");

  const stale = respond.state === "failed" && respond.error?.kind === "stale";
  const busy = respond.state === "sending";
  const unknown = respond.state === "unknown";
  const blocked = busy || unknown || stale;
  const disputeBlocked = blocked || lengthOf(noteValue.trim()) === 0;
  const isAbsent = log.reportedAttendance === "ABSENT";
  const overdue72h =
    effectiveDecision === "PENDING" &&
    log.publishedAt !== null &&
    now().getTime() - Date.parse(log.publishedAt) >= REMINDER_72H_MS;

  const sections: WashiNoteSection[] = [
    ...(log.taughtContent.trim() ? [{ label: "Nội dung đã dạy", value: log.taughtContent }] : []),
    ...(log.professionalFeedback.trim()
      ? [{ label: "Nhận xét chuyên môn", value: log.professionalFeedback }]
      : []),
    ...(log.nextPlan.trim() ? [{ label: "Kế hoạch buổi tiếp theo", value: log.nextPlan }] : []),
  ];

  const handleAgree = () => {
    void respond.submit({
      headEtag,
      logVersionId: log.id,
      decision: "AGREE",
    });
  };

  const handleDispute = form.handleSubmit((values) => {
    void respond
      .submit({
        headEtag,
        logVersionId: log.id,
        decision: "DISPUTE",
        note: values.note,
      })
      .then((res) => {
        if (res) setDisputeOpen(false);
      });
  });

  const handleReloadKeepingDisputeNote = async () => {
    const noteDraft = noteValue;
    const ok = await onReload();
    if (ok && noteDraft) {
      form.setValue("note", noteDraft, { shouldDirty: true });
    }
    return ok;
  };

  return (
    <View style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollOuter} keyboardShouldPersistTaps="handled">
        {switcher}
        <View style={styles.paddedHorizontal}>
          {staleNotice}

          {ended || cancelled ? (
            <Notice
              tone="info"
              message={
                cancelled
                  ? "Buổi học này đã hủy nên không cần xác nhận tham gia."
                  : "Lớp học đã kết thúc. Đây là bản lưu nhật ký của buổi học."
              }
            />
          ) : null}

          {log.version > 1 && effectiveDecision === "PENDING" ? (
            <Notice
              tone="info"
              message={`Gia sư vừa cập nhật phiên bản nhật ký mới (Bản ${log.version}). Vui lòng kiểm tra và xác nhận lại cho phiên bản này.`}
            />
          ) : null}

          {overdue72h ? (
            <Notice
              tone="warning"
              message="Nhật ký đã công bố quá 72 giờ và vẫn đang chờ bạn xác nhận."
            />
          ) : null}

          {canRespond && isAbsent ? (
            <Notice
              tone="info"
              message="Gia sư ghi nhận buổi này vắng. Xác nhận đúng thực tế sẽ ghi buổi là Vắng, không tính hoàn thành."
            />
          ) : null}

          {effectiveDecision === "AGREED" ? (
            isAbsent ? (
              <Notice
                tone="info"
                title="Đã xác nhận buổi học vắng"
                message="Buổi này được ghi nhận vắng, không tính hoàn thành."
              />
            ) : (
              <Notice
                tone="success"
                title="Đã xác nhận tham gia buổi học"
                message="Cảm ơn bạn đã xác nhận điểm danh và nhật ký buổi học này."
              />
            )
          ) : null}

          {effectiveDecision === "DISPUTED" ? (
            <>
              <Notice
                tone="warning"
                title="Đã ghi nhận phản hồi khác biệt"
                message="Buổi học chưa được tính hoàn thành. Hai bên giữ nguyên ý kiến riêng; bạn có thể trao đổi lại với gia sư hoặc gửi yêu cầu hỗ trợ."
                action={
                  <Button
                    variant="secondary"
                    title="Gửi yêu cầu hỗ trợ ›"
                    onPress={() => (onSupport ? onSupport() : setSupportDeferredVisible(true))}
                  />
                }
              />
              {supportDeferredVisible ? (
                <Notice
                  tone="info"
                  message="Màn hình gửi yêu cầu hỗ trợ (COM03) sẽ được nối ở phần tiếp theo."
                />
              ) : null}
            </>
          ) : null}

          <PaperCard style={styles.attendanceCard}>
            <Text accessibilityRole="header" style={styles.cardHeading}>
              Điểm danh gia sư ghi
            </Text>
            <Text style={styles.bodyStrongText}>
              {log.reportedAttendance === "PRESENT" ? "Có mặt" : "Vắng (không tính buổi hoàn thành)"}
            </Text>
            {log.reportedAttendance === "PRESENT" && log.actualDuring ? (
              <View style={styles.metaGroup}>
                <Text style={styles.metaLabel}>Giờ học thực tế</Text>
                <Text style={styles.bodyText}>
                  {formatWindowVietnam(log.actualDuring.start, log.actualDuring.end)}
                </Text>
              </View>
            ) : null}
          </PaperCard>

          <WashiNoteCard
            title="Nhật ký chuyên môn"
            sections={sections}
            emptyMessage="Gia sư chỉ ghi điểm danh cho buổi học này."
            signature={
              log.publishedAt
                ? `Bản ${log.version} · Gia sư · Công bố ${formatDateTime(log.publishedAt)}`
                : `Bản ${log.version} · Gia sư`
            }
          />

          {decisions.length > 0 ? (
            <>
              <SectionHeader title="Phản hồi của bạn" meta={`${decisions.length} lần`} />
              <PaperCard style={styles.decisionsCard}>
                {decisions.map((decision, index) => (
                  <View
                    key={decision.id}
                    style={[styles.decisionRow, index > 0 && styles.decisionDivider]}
                  >
                    <View style={styles.decisionHeader}>
                      <Text style={styles.decisionTitle}>
                        {decision.decision === "AGREE" && isAbsent
                          ? "Phụ huynh đã xác nhận vắng"
                          : DECISION_LABELS[decision.decision]}
                      </Text>
                      <Text style={styles.decisionTime}>{formatDateTime(decision.decidedAt)}</Text>
                    </View>
                    {decision.note.trim().length > 0 ? (
                      <Text style={styles.bodyText}>{decision.note}</Text>
                    ) : null}
                  </View>
                ))}
              </PaperCard>
            </>
          ) : null}

          {!disputeOpen ? (
            stale ? (
              <Notice
                tone="warning"
                title="Nhật ký vừa thay đổi"
                message={STALE_MESSAGE}
                action={<Button variant="secondary" title="Tải lại" onPress={() => void onReload()} />}
              />
            ) : (
              <>
                {unmatchedErrors.map((msg) => (
                  <Notice key={msg} tone="danger" message={msg} />
                ))}
                {respond.state !== "confirmed" ? <CommandStatus command={respond} confirmedMessage="" /> : null}
              </>
            )
          ) : null}
        </View>
      </ScrollView>

      {canRespond ? (
        <StickyActionBar>
          <View style={styles.actionRow}>
            <View style={styles.disputeBtnWrap}>
              <Button
                variant="secondary"
                title="Báo khác biệt"
                disabled={blocked}
                onPress={() => {
                  respond.reset();
                  setDisputeOpen(true);
                }}
              />
            </View>
            <View style={styles.agreeBtnWrap}>
              <Button
                title={isAbsent ? "Xác nhận buổi học vắng" : "Xác nhận tham gia"}
                busy={busy && !disputeOpen}
                disabled={blocked}
                onPress={handleAgree}
              />
            </View>
          </View>
        </StickyActionBar>
      ) : null}

      <DisputeSheet
        visible={disputeOpen}
        form={form}
        noteLength={lengthOf(noteValue)}
        busy={busy}
        stale={stale}
        disabled={disputeBlocked}
        unmatchedErrors={unmatchedErrors}
        respond={respond}
        onSubmit={handleDispute}
        onReload={() => void handleReloadKeepingDisputeNote()}
        onClose={() => {
          if (!busy) setDisputeOpen(false);
        }}
      />
    </View>
  );
}

function DisputeSheet({
  visible,
  form,
  noteLength,
  busy,
  stale,
  disabled,
  unmatchedErrors,
  respond,
  onSubmit,
  onReload,
  onClose,
}: {
  visible: boolean;
  form: ReturnType<typeof useForm<DisputeAttendanceForm>>;
  noteLength: number;
  busy: boolean;
  stale: boolean;
  disabled: boolean;
  unmatchedErrors: readonly string[];
  respond: ReturnType<typeof useRespondToLessonLog>;
  onSubmit: () => void;
  onReload: () => void;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.backdrop}>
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
            Báo điểm khác biệt
          </Text>
          <Text style={styles.bodyText}>
            Ghi rõ điều bạn thấy khác với nhật ký của gia sư (ví dụ: giờ học thực tế hoặc con nghỉ buổi này).
          </Text>
          <FormTextField
            control={form.control}
            name="note"
            label="Mô tả điểm khác biệt"
            hint={`Tối đa 5.000 ký tự. (${noteLength}/${SECTION_MAX})`}
            multiline
            maxLength={SECTION_MAX}
            editable={!busy && !stale && respond.state !== "unknown"}
          />
          {stale ? (
            <Notice
              tone="warning"
              title="Nhật ký vừa thay đổi"
              message={STALE_MESSAGE}
              action={<Button variant="secondary" title="Tải lại" onPress={onReload} />}
            />
          ) : (
            <>
              {unmatchedErrors.map((msg) => (
                <Notice key={msg} tone="danger" message={msg} />
              ))}
              {respond.state !== "confirmed" ? <CommandStatus command={respond} confirmedMessage="" /> : null}
            </>
          )}
          <Button
            title="Gửi báo khác biệt"
            busy={busy}
            disabled={disabled}
            onPress={onSubmit}
          />
          <Button variant="secondary" title="Quay lại" disabled={busy} onPress={onClose} />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  padded: { gap: spacing.md },
  paddedHorizontal: { gap: spacing.md, paddingHorizontal: spacing.md },
  scrollPlain: { gap: spacing.md, paddingBottom: spacing.lg },
  scrollOuter: { gap: spacing.md, paddingBottom: spacing.lg },
  attendanceCard: { gap: spacing.xs },
  cardHeading: { ...typography.label, color: colors.textMuted },
  bodyStrongText: { ...typography.bodyStrong, color: colors.text },
  bodyText: { ...typography.body, color: colors.text },
  metaGroup: { gap: 2, paddingTop: spacing.xs },
  metaLabel: { ...typography.caption, color: colors.textMuted },
  decisionsCard: { gap: spacing.sm },
  decisionRow: { gap: spacing.xs },
  decisionDivider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.divider, paddingTop: spacing.sm },
  decisionHeader: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: spacing.xs },
  decisionTitle: { ...typography.bodyStrong, color: colors.text },
  decisionTime: { ...typography.caption, color: colors.textMuted },
  actionRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  disputeBtnWrap: { flexGrow: 1, flexBasis: 128 },
  agreeBtnWrap: { flexGrow: 2, flexBasis: 196 },
  backdrop: { flex: 1, justifyContent: "flex-end", backgroundColor: `${colors.text}66` },
  modalFill: { flex: 1 },
  sheet: {
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
    backgroundColor: colors.background,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
  },
  handle: { alignSelf: "center", width: 32, height: 4, borderRadius: radius.full, backgroundColor: colors.border },
  sheetTitle: { ...typography.heading, color: colors.text },
});
