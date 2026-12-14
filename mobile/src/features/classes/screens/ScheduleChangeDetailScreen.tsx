// CL03 Chi tiết và phản hồi đề nghị đổi lịch / học bù (UC08; TX18; INV-15, INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/CL03.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatWindowVietnam, remainingDuration } from "@/shared/form/dateTime";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { useSession } from "@/shared/session/SessionProvider";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryBody } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import {
  useAcceptScheduleChange,
  useRejectScheduleChange,
  useScheduleChange,
  useWithdrawScheduleChange,
} from "../api";
import { ClassScreenScope } from "../components/ClassScreenScope";
import {
  CHANGE_KIND_LABELS,
  CHANGE_REQUEST_STATE_LABELS,
  changeFailureReason,
  type ChangeRequest,
  type Class,
} from "../labels";
import { reasonSchema, type ReasonForm, type ReasonFormInput } from "../schemas";
import type { Session } from "../weeks";

type Props = {
  classId: string;
  requestId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  onOpenSessions?: (classId: string) => void;
  onProposeAnother?: (sessionId: string) => void;
  onOtherChild?: () => void;
  onManageStudents?: () => void;
  now?: () => Date;
};

const STALE_MESSAGE = "Lịch buổi học hoặc đề nghị đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất.";
const CONFLICT_MESSAGE =
  "Chưa áp dụng được lịch mới: khung giờ này trùng lịch của gia sư hoặc học sinh. Lịch buổi cũ vẫn giữ nguyên.";
const ENDED_TERMINAL = new Set(["REQUEST_NOT_PENDING", "REQUEST_EXPIRED", "CLASS_ENDED"]);

export function ScheduleChangeDetailScreen({
  classId,
  requestId,
  role,
  onBack,
  onOpenSessions,
  onProposeAnother,
  onOtherChild,
  onManageStudents,
  now = () => new Date(),
}: Props) {
  const sessionState = useSession();
  const accountId = sessionState.status === "signedIn" ? sessionState.session.accountId : undefined;
  const requestQuery = useScheduleChange(requestId);

  return (
    <ClassScreenScope
      title="Chi tiết đề nghị"
      classId={classId}
      role={role}
      onBack={onBack}
      onOtherChild={onOtherChild}
      onManageStudents={onManageStudents}
      customLayout
    >
      {({ cls, sessions, switcher, staleNotice, refetchAll }) => (
        <QueryBody query={requestQuery}>
          {(loaded) => (
            <DetailBody
              cls={cls}
              sessions={sessions}
              revision={loaded}
              accountId={accountId}
              switcher={switcher}
              staleNotice={staleNotice}
              onReload={async () => {
                const [rRes, scopeOk] = await Promise.all([requestQuery.refetch(), refetchAll()]);
                return !rRes.isError && scopeOk;
              }}
              onOpenSessions={onOpenSessions}
              onProposeAnother={onProposeAnother}
              now={now()}
            />
          )}
        </QueryBody>
      )}
    </ClassScreenScope>
  );
}

function DetailBody({
  cls,
  sessions,
  revision,
  accountId,
  switcher,
  staleNotice,
  onReload,
  onOpenSessions,
  onProposeAnother,
  now,
}: {
  cls: Class;
  sessions: Session[];
  revision: { data: ChangeRequest; etag: string };
  accountId: string | undefined;
  switcher: React.ReactNode;
  staleNotice: React.ReactNode;
  onReload: () => Promise<boolean>;
  onOpenSessions?: (classId: string) => void;
  onProposeAnother?: (sessionId: string) => void;
  now: Date;
}) {
  const req = revision.data;
  const origin = sessions.find((s) => s.id === req.originalSessionId);

  const accept = useAcceptScheduleChange(cls.id, req.id);
  const reject = useRejectScheduleChange(cls.id, req.id);
  const withdraw = useWithdrawScheduleChange(cls.id, req.id);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [confirmAccept, setConfirmAccept] = useState(false);
  const [confirmWithdrawReason, setConfirmWithdrawReason] = useState<string | null>(null);

  const [rejectFormSchema] = useState(() => reasonSchema("lý do từ chối"));
  const [withdrawFormSchema] = useState(() => reasonSchema("lý do rút đề nghị"));

  const rejectForm = useForm<ReasonFormInput, unknown, ReasonForm>({
    resolver: zodResolver(rejectFormSchema),
    defaultValues: { reason: "" },
  });
  const withdrawForm = useForm<ReasonFormInput, unknown, ReasonForm>({
    resolver: zodResolver(withdrawFormSchema),
    defaultValues: { reason: "" },
  });

  useServerErrors(reject.error, rejectForm.setError, ["reason"]);
  useServerErrors(withdraw.error, withdrawForm.setError, ["reason"]);

  const rejectReasonText = useWatch({ control: rejectForm.control, name: "reason" }) ?? "";
  const withdrawReasonText = useWatch({ control: withdrawForm.control, name: "reason" }) ?? "";

  const activeCommand =
    reject.state !== "idle" ? reject : withdraw.state !== "idle" ? withdraw : accept;
  const stale = activeCommand.state === "failed" && activeCommand.error?.kind === "stale";
  const conflict =
    accept.state === "failed" && accept.error?.code === "SCHEDULE_CONFLICT";
  const terminalError =
    activeCommand.state === "failed" && ENDED_TERMINAL.has(activeCommand.error?.code ?? "");

  const reloadRef = useRef(onReload);
  useEffect(() => {
    reloadRef.current = onReload;
  });
  useEffect(() => {
    if (terminalError) void reloadRef.current();
  }, [terminalError]);

  const reloadAll = async () => {
    if (!(await onReload())) return;
    accept.reset();
    reject.reset();
    withdraw.reset();
    setConfirmAccept(false);
    setConfirmWithdrawReason(null);
  };

  // Never show schedule success when the request ended as NOT_APPLICABLE or EXPIRED (`contracts/openapi.yaml:3381`).
  const acceptConfirmedUnsafe =
    accept.state === "confirmed" &&
    (accept.result?.data.state === "EXPIRED" || accept.result?.data.state === "NOT_APPLICABLE");
  const effectiveReq =
    accept.state === "confirmed" && accept.result
      ? accept.result.data
      : reject.state === "confirmed" && reject.result
        ? reject.result.data
        : withdraw.state === "confirmed" && withdraw.result
          ? withdraw.result.data
          : req;

  const isPending = effectiveReq.state === "PENDING";
  const isClientExpired = isPending && Date.parse(effectiveReq.expiresAt) <= now.getTime();
  const isProposer = accountId !== undefined && effectiveReq.proposerId === accountId;
  const isCounterparty = accountId !== undefined && effectiveReq.proposerId !== accountId;
  const canAct = isPending && cls.state !== "ENDED";

  const status = CHANGE_REQUEST_STATE_LABELS[effectiveReq.state];
  const failureDetail = changeFailureReason(effectiveReq.failureCode);

  const busy = activeCommand.state === "sending";
  const blocked = busy || activeCommand.state === "unknown" || stale;

  const confirmedMessage =
    accept.state === "confirmed"
      ? "Đã áp dụng lịch học mới."
      : reject.state === "confirmed"
        ? "Đã từ chối đề nghị."
        : "Đã rút đề nghị.";

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <Text accessibilityRole="header" style={styles.screenTitle}>
            {effectiveReq.kind === "RESCHEDULE" ? "Chi tiết đề nghị đổi lịch" : "Chi tiết đề nghị học bù"}
          </Text>

          <PaperCard style={styles.card}>
            <View style={styles.topRow}>
              <Text style={styles.kind}>{CHANGE_KIND_LABELS[effectiveReq.kind]}</Text>
              <StatusLabel {...status} />
            </View>
            {isPending ? (
              <Text style={styles.strong}>
                {`Hạn trả lời: ${formatDateTime(effectiveReq.expiresAt)} (${remainingDuration(effectiveReq.expiresAt, now)})`}
              </Text>
            ) : null}
          </PaperCard>

          {effectiveReq.state === "EXPIRED" || effectiveReq.state === "NOT_APPLICABLE" || acceptConfirmedUnsafe ? (
            <Notice
              tone="warning"
              message={`Đề nghị này đã hết hạn hoặc không còn hiệu lực (buổi gốc đã thay đổi/hủy). Lịch buổi gốc không đổi.${failureDetail ? ` ${failureDetail}` : ""}`}
            />
          ) : isClientExpired ? (
            <Notice
              tone="warning"
              message="Đề nghị này đã hết hạn trả lời. Lịch buổi gốc vẫn giữ nguyên."
            />
          ) : isPending ? (
            <Notice
              tone="info"
              message="Lịch buổi cũ vẫn giữ nguyên cho tới khi bên còn lại chấp thuận và hệ thống kiểm tra không trùng lịch của cả hai bên."
            />
          ) : null}

          <SectionHeader title="So sánh lịch" />
          <PaperCard style={styles.card}>
            <View style={styles.field}>
              <Text style={styles.label}>Buổi gốc (trước)</Text>
              <Text style={styles.value}>
                {origin
                  ? `Buổi ${origin.ordinal} · ${formatWindowVietnam(origin.during.start, origin.during.end)}`
                  : "Buổi học gốc trong lớp"}
              </Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Giờ đề xuất mới (sau)</Text>
              <Text style={styles.value}>
                {`${formatWindowVietnam(effectiveReq.proposedDuring.start, effectiveReq.proposedDuring.end)} (${cls.durationMinutes} phút)`}
              </Text>
            </View>
            <View style={styles.field}>
              <Text style={styles.label}>Lý do</Text>
              <Text style={styles.value}>{effectiveReq.reason}</Text>
            </View>
            {effectiveReq.state === "APPLIED" && effectiveReq.resultSessionId ? (
              <View style={styles.field}>
                <Text style={styles.label}>Kết quả</Text>
                <Text style={styles.value}>Buổi học đã được cập nhật theo lịch mới.</Text>
                {onOpenSessions ? (
                  <LinkButton title="Xem lịch lớp ›" align="start" onPress={() => onOpenSessions(cls.id)} />
                ) : null}
              </View>
            ) : null}
          </PaperCard>

          {canAct && isCounterparty && rejectOpen ? (
            <PaperCard style={styles.card}>
              <FormTextField
                control={rejectForm.control}
                name="reason"
                label="Lý do từ chối (1–500 ký tự)"
                hint={`${lengthOf(rejectReasonText.trim())}/500 ký tự`}
                multiline
              />
              <View style={styles.inlineActions}>
                <Button singleLine
                  title="Gửi từ chối"
                  busy={reject.state === "sending"}
                  disabled={blocked}
                  onPress={rejectForm.handleSubmit((values) => {
                    accept.reset();
                    void reject.submit({ etag: revision.etag, reason: values.reason });
                  })}
                />
                <Button singleLine
                  variant="secondary"
                  title="Đóng"
                  disabled={busy}
                  onPress={() => setRejectOpen(false)}
                />
              </View>
            </PaperCard>
          ) : null}

          {canAct && isProposer ? (
            <PaperCard style={styles.card}>
              <FormTextField
                control={withdrawForm.control}
                name="reason"
                label="Lý do rút đề nghị (1–500 ký tự)"
                hint={`${lengthOf(withdrawReasonText.trim())}/500 ký tự`}
                multiline
              />
            </PaperCard>
          ) : null}
        </View>
      </ScrollView>

      {canAct || activeCommand.state !== "idle" ? (
        <StickyActionBar>
          {stale ? (
            <Notice
              tone="warning"
              message={STALE_MESSAGE}
              action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reloadAll()} />}
            />
          ) : conflict ? (
            <Notice
              tone="danger"
              message={CONFLICT_MESSAGE}
              action={
                onProposeAnother && origin && origin.state !== "COMPLETED" ? (
                  <Button singleLine
                    variant="secondary"
                    title="Chọn giờ khác"
                    onPress={() => onProposeAnother(origin.id)}
                  />
                ) : undefined
              }
            />
          ) : acceptConfirmedUnsafe ? null : (
            <CommandStatus command={activeCommand} confirmedMessage={confirmedMessage} />
          )}

          {canAct && isCounterparty ? (
            <View style={styles.footerRow}>
              <View style={styles.rejectWrap}>
                <Button singleLine
                  variant="secondary"
                  title="Từ chối đề nghị"
                  disabled={blocked}
                  onPress={() => setRejectOpen(true)}
                />
              </View>
              <View style={styles.acceptWrap}>
                <Button singleLine
                  title="Chấp thuận đề nghị"
                  busy={accept.state === "sending"}
                  disabled={blocked || isClientExpired}
                  onPress={() => setConfirmAccept(true)}
                />
              </View>
            </View>
          ) : canAct && isProposer ? (
            <Button singleLine
              title="Rút đề nghị"
              busy={withdraw.state === "sending" && confirmWithdrawReason === null}
              disabled={blocked}
              onPress={withdrawForm.handleSubmit((values) => {
                setConfirmWithdrawReason(values.reason);
              })}
            />
          ) : null}
        </StickyActionBar>
      ) : null}

      <ConfirmSheet
        visible={confirmAccept}
        title={effectiveReq.kind === "RESCHEDULE" ? "Chấp thuận đề nghị đổi lịch?" : "Chấp thuận đề nghị học bù?"}
        message={`Buổi học sẽ chuyển sang ${formatWindowVietnam(effectiveReq.proposedDuring.start, effectiveReq.proposedDuring.end)}. Nếu trùng lịch của gia sư hoặc học sinh, lịch cũ vẫn giữ nguyên.`}
        confirmTitle="Chấp thuận đề nghị"
        busy={accept.state === "sending"}
        confirmDisabled={accept.state === "unknown" || stale}
        onConfirm={() => {
          setConfirmAccept(false);
          reject.reset();
          void accept.submit({ etag: revision.etag });
        }}
        onCancel={() => setConfirmAccept(false)}
      />

      <ConfirmSheet
        visible={confirmWithdrawReason !== null}
        title="Rút đề nghị này?"
        message="Đề nghị đang chờ sẽ bị hủy và không áp dụng."
        confirmTitle="Xác nhận rút đề nghị"
        busy={withdraw.state === "sending"}
        confirmDisabled={withdraw.state === "unknown" || stale}
        onConfirm={() => {
          if (confirmWithdrawReason === null) return;
          const reason = confirmWithdrawReason;
          setConfirmWithdrawReason(null);
          void withdraw.submit({ etag: revision.etag, reason });
        }}
        onCancel={() => setConfirmWithdrawReason(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrollContent: { gap: spacing.section, paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.section },
  screenTitle: { ...typography.heading, color: colors.text },
  card: { gap: spacing.sm },
  topRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  kind: { ...typography.rowTitle, color: colors.text },
  strong: { ...typography.rowTitle, color: colors.text },
  field: { gap: spacing.xs / 2 },
  label: { ...typography.meta, color: colors.textMuted },
  value: { ...typography.bodySm, color: colors.text },
  inlineActions: { gap: spacing.sm },
  footerRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  rejectWrap: { flexGrow: 1, flexBasis: 140 },
  acceptWrap: { flexGrow: 2, flexBasis: 160 },
});
