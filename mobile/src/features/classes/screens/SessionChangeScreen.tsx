// CL03 Tạo đề nghị đổi lịch / học bù hoặc hủy buổi tương lai (UC08; TX17, TX19; INV-15, INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/CL03.md
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import {
  addMinutesIso,
  formatWindowVietnam,
  parseVietnamDate,
  parseVietnamTime,
  vietnamMinutesToIso,
} from "@/shared/form/dateTime";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { SegmentTabs } from "@/shared/ui/SegmentTabs";
import { SessionCard } from "@/shared/ui/SessionCard";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useCancelFutureSession, useProposeScheduleChange } from "../api";
import { ClassScreenScope } from "../components/ClassScreenScope";
import { sessionRevisionEtag, type Class } from "../labels";
import {
  reasonSchema,
  scheduleChangeSchema,
  type ReasonForm,
  type ReasonFormInput,
  type ScheduleChangeForm,
  type ScheduleChangeFormInput,
} from "../schemas";
import { dateBlock, sessionLook, vietnamDay, type Session } from "../weeks";

type Props = {
  classId: string;
  sessionId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  /** Called once `proposeScheduleChange` is confirmed by the server (INV-72). */
  onProposed: (requestId: string) => void;
  /** Called once `cancelFutureSession` is confirmed by the server (INV-72). */
  onCancelled: () => void;
  onOtherChild?: () => void;
  onManageStudents?: () => void;
  now?: () => Date;
};

const STALE_MESSAGE = "Lịch buổi học hoặc đề nghị đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất.";
const CONFLICT_MESSAGE =
  "Chưa áp dụng được lịch mới: khung giờ này trùng lịch của gia sư hoặc học sinh. Lịch buổi cũ vẫn giữ nguyên.";

export function SessionChangeScreen({
  classId,
  sessionId,
  role,
  onBack,
  onProposed,
  onCancelled,
  onOtherChild,
  onManageStudents,
  now = () => new Date(),
}: Props) {
  return (
    <ClassScreenScope
      title="Thay đổi buổi học"
      classId={classId}
      role={role}
      onBack={onBack}
      onOtherChild={onOtherChild}
      onManageStudents={onManageStudents}
      customLayout
    >
      {({ cls, sessions, tutorName, switcher, staleNotice, refetchAll }) => {
        const session = sessions.find((s) => s.id === sessionId);
        if (!session) {
          return (
            <ScrollView contentContainerStyle={styles.plain}>
              {switcher}
              <View style={styles.padded}>
                {staleNotice}
                <Notice tone="danger" message="Không tìm thấy buổi học này trong lớp." />
              </View>
            </ScrollView>
          );
        }
        const hasExistingMakeup = sessions.some((s) => s.makeupForId === session.id && s.state !== "CANCELLED");
        return (
          <SessionChangeBody
            cls={cls}
            session={session}
            total={sessions.length}
            role={role}
            tutorName={tutorName}
            hasExistingMakeup={hasExistingMakeup}
            switcher={switcher}
            staleNotice={staleNotice}
            refetchAll={refetchAll}
            onProposed={onProposed}
            onCancelled={onCancelled}
            now={now}
          />
        );
      }}
    </ClassScreenScope>
  );
}

function SessionChangeBody({
  cls,
  session,
  total,
  role,
  tutorName,
  hasExistingMakeup,
  switcher,
  staleNotice,
  refetchAll,
  onProposed,
  onCancelled,
  now,
}: {
  cls: Class;
  session: Session;
  total: number;
  role: "PARENT" | "TUTOR";
  tutorName: string | undefined;
  hasExistingMakeup: boolean;
  switcher: React.ReactNode;
  staleNotice: React.ReactNode;
  refetchAll: () => Promise<boolean>;
  onProposed: (requestId: string) => void;
  onCancelled: () => void;
  now: () => Date;
}) {
  const isMakeup = session.state === "CANCELLED" || session.state === "ABSENT";
  const isFutureScheduled = session.state === "SCHEDULED" && Date.parse(session.during.start) > now().getTime();
  const isStartedOrCompleted = !isMakeup && !isFutureScheduled;

  const [tab, setTab] = useState<"propose" | "cancel">("propose");
  const activeTab = isMakeup ? "propose" : tab;

  const propose = useProposeScheduleChange(cls.id);
  const cancel = useCancelFutureSession(cls.id, session.id);

  const [changeSchema] = useState(() => scheduleChangeSchema(cls.durationMinutes, now));
  const [cancelFormSchema] = useState(() => reasonSchema("lý do hủy buổi"));

  const changeForm = useForm<ScheduleChangeFormInput, unknown, ScheduleChangeForm>({
    resolver: zodResolver(changeSchema),
    defaultValues: { date: "", startTime: "", reason: "" },
  });
  const cancelForm = useForm<ReasonFormInput, unknown, ReasonForm>({
    resolver: zodResolver(cancelFormSchema),
    defaultValues: { reason: "" },
  });

  const proposeUnmatched = useServerErrors(propose.error, changeForm.setError, ["date", "startTime", "reason"]);
  const cancelUnmatched = useServerErrors(cancel.error, cancelForm.setError, ["reason"]);

  const watchedDate = useWatch({ control: changeForm.control, name: "date" }) ?? "";
  const watchedStart = useWatch({ control: changeForm.control, name: "startTime" }) ?? "";
  const watchedReason = useWatch({ control: changeForm.control, name: "reason" }) ?? "";
  const watchedCancelReason = useWatch({ control: cancelForm.control, name: "reason" }) ?? "";

  const [confirmCancelReason, setConfirmCancelReason] = useState<string | null>(null);

  const proposedId = propose.state === "confirmed" ? propose.result?.data.id : undefined;
  useEffect(() => {
    if (proposedId) onProposed(proposedId);
  }, [proposedId, onProposed]);

  const cancelledOk = cancel.state === "confirmed";
  useEffect(() => {
    if (cancelledOk) onCancelled();
  }, [cancelledOk, onCancelled]);

  const previewWindow = (() => {
    const isoDate = parseVietnamDate(watchedDate);
    const startMins = parseVietnamTime(watchedStart);
    if (isoDate === null || startMins === null) return null;
    const startIso = vietnamMinutesToIso(isoDate, startMins);
    const endIso = addMinutesIso(startIso, cls.durationMinutes);
    return formatWindowVietnam(startIso, endIso);
  })();

  const labelScope = role === "PARENT" ? (tutorName ? `Toán 8 với ${tutorName}` : "Toán 8") : "lớp Toán 8 đại số";
  const sessionCardDetail = `Buổi ${session.ordinal} trên ${total}. ${cls.durationMinutes} phút, ${labelScope}`;

  const activeCommand = activeTab === "propose" ? propose : cancel;
  const stale = activeCommand.state === "failed" && activeCommand.error?.kind === "stale";
  const conflict =
    activeCommand.state === "failed" && activeCommand.error?.code === "SCHEDULE_CONFLICT";
  const busy = activeCommand.state === "sending";
  const blocked = busy || activeCommand.state === "unknown" || stale;

  const reload = async () => {
    if (!(await refetchAll())) return;
    propose.reset();
    cancel.reset();
    setConfirmCancelReason(null);
  };

  if (cls.state === "ENDED" || isStartedOrCompleted) {
    return (
      <ScrollView contentContainerStyle={styles.plain}>
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <SessionCard
            variant={sessionLook(session, now())}
            date={dateBlock(vietnamDay(session.during.start))}
            time={formatWindowVietnam(session.during.start, session.during.end).split(", ").slice(-1)[0]}
            detail={sessionCardDetail}
          />
          <Notice
            tone="info"
            message={
              cls.state === "ENDED"
                ? "Lớp đã kết thúc. Không thể tạo đề nghị đổi lịch, học bù hoặc hủy buổi mới."
                : "Buổi học đã đến giờ bắt đầu nên không thể đổi hoặc hủy lịch kế hoạch."
            }
          />
        </View>
      </ScrollView>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <Text accessibilityRole="header" style={styles.sectionTitle}>{`Buổi ${session.ordinal}`}</Text>
          <SessionCard
            variant={sessionLook(session, now())}
            date={dateBlock(vietnamDay(session.during.start))}
            time={formatWindowVietnam(session.during.start, session.during.end).split(", ").slice(-1)[0]}
            detail={sessionCardDetail}
          />

          {isMakeup ? (
            <SegmentTabs
              label="Chọn tác vụ buổi học"
              tabs={[{ key: "propose", label: "Đề nghị học bù" }]}
              selectedKey="propose"
              onSelect={() => undefined}
            />
          ) : (
            <SegmentTabs
              label="Chọn tác vụ buổi học"
              tabs={[
                { key: "propose", label: "Đổi lịch" },
                { key: "cancel", label: "Hủy buổi" },
              ]}
              selectedKey={activeTab}
              onSelect={(next) => {
                setTab(next);
                propose.reset();
                cancel.reset();
                setConfirmCancelReason(null);
              }}
            />
          )}

          {activeTab === "propose" ? (
            <>
              <Notice
                tone="info"
                message="Lịch buổi cũ vẫn giữ nguyên cho tới khi bên còn lại chấp thuận và hệ thống kiểm tra không trùng lịch của cả hai bên."
              />
              <Notice
                tone="info"
                message={
                  isMakeup
                    ? "Buổi học bù sẽ là buổi mới liên kết với buổi gốc và không làm đổi trạng thái buổi đã hủy/vắng."
                    : "Đề nghị đổi lịch tự hết hạn sau 48 giờ hoặc khi đến giờ bắt đầu buổi gốc, tùy mốc nào tới trước."
                }
              />
              {isMakeup && hasExistingMakeup ? (
                <Notice tone="info" message="Buổi này đã có buổi học bù liên kết." />
              ) : null}
              <PaperCard style={styles.card}>
                <FormTextField
                  control={changeForm.control}
                  name="date"
                  label="Ngày học mới"
                  placeholder="dd/mm/yyyy"
                  hint="Ngày theo giờ Việt Nam, ví dụ 25/11/2026."
                  keyboardType="numbers-and-punctuation"
                />
                <FormTextField
                  control={changeForm.control}
                  name="startTime"
                  label="Giờ bắt đầu mới (24 giờ)"
                  placeholder="18:00"
                  hint={
                    previewWindow
                      ? `Giờ mới: ${previewWindow} (${cls.durationMinutes} phút).`
                      : `Thời lượng giữ nguyên ${cls.durationMinutes} phút (giờ Việt Nam).`
                  }
                  keyboardType="numbers-and-punctuation"
                />
                <FormTextField
                  control={changeForm.control}
                  name="reason"
                  label="Lý do (1–500 ký tự)"
                  hint={`${lengthOf(watchedReason.trim())}/500 ký tự · Ví dụ: bận lịch kiểm tra trên trường, xin dời sang tối Thứ 6.`}
                  multiline
                />
              </PaperCard>
            </>
          ) : (
            <>
              <Notice
                tone="warning"
                message="Hủy buổi không tính phí hủy ở giai đoạn thí điểm, sẽ giải phóng lịch cho cả hai bên và vô hiệu các đề nghị đổi lịch đang chờ của buổi này."
              />
              <PaperCard style={styles.card}>
                <FormTextField
                  control={cancelForm.control}
                  name="reason"
                  label="Lý do hủy buổi (1–500 ký tự)"
                  hint={`${lengthOf(watchedCancelReason.trim())}/500 ký tự`}
                  multiline
                />
              </PaperCard>
            </>
          )}
        </View>
      </ScrollView>

      <StickyActionBar>
        {stale ? (
          <Notice
            tone="warning"
            message={STALE_MESSAGE}
            action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reload()} />}
          />
        ) : conflict ? (
          <Notice tone="danger" message={CONFLICT_MESSAGE} />
        ) : activeTab === "propose" ? (
          <>
            {proposeUnmatched.map((msg) => (
              <Notice key={msg} tone="danger" message={msg} />
            ))}
            <CommandStatus
              command={propose}
              confirmedMessage={isMakeup ? "Đã gửi đề nghị học bù." : "Đã gửi đề nghị đổi lịch."}
            />
          </>
        ) : (
          <>
            {cancelUnmatched.map((msg) => (
              <Notice key={msg} tone="danger" message={msg} />
            ))}
            <CommandStatus command={cancel} confirmedMessage="Đã hủy buổi học." />
          </>
        )}

        {activeTab === "propose" ? (
          <Button singleLine
            title={isMakeup ? "Gửi đề nghị học bù" : "Gửi đề nghị đổi lịch"}
            busy={busy}
            disabled={blocked}
            onPress={changeForm.handleSubmit((values) => {
              void propose.submit({
                etag: sessionRevisionEtag(session.revision),
                input: {
                  kind: isMakeup ? "MAKEUP" : "RESCHEDULE",
                  originalSessionId: session.id,
                  proposedDuring: values.proposedDuring,
                  reason: values.reason,
                  originalSessionRevision: session.revision,
                },
              });
            })}
          />
        ) : (
          <Button singleLine
            title="Hủy buổi học này"
            busy={busy && confirmCancelReason === null}
            disabled={blocked}
            onPress={cancelForm.handleSubmit((values) => {
              setConfirmCancelReason(values.reason);
            })}
          />
        )}
      </StickyActionBar>

      <ConfirmSheet
        visible={confirmCancelReason !== null}
        title="Hủy buổi học này?"
        message={`Buổi ${session.ordinal} (${formatWindowVietnam(session.during.start, session.during.end)}) sẽ bị hủy và giải phóng lịch cho cả hai bên. Các đề nghị đổi lịch đang chờ của buổi này sẽ hết hiệu lực. Không tính phí hủy.`}
        confirmTitle="Hủy buổi học"
        busy={cancel.state === "sending"}
        confirmDisabled={cancel.state === "unknown" || stale}
        onConfirm={() => {
          if (confirmCancelReason === null) return;
          const reason = confirmCancelReason;
          setConfirmCancelReason(null);
          void cancel.submit({ etag: sessionRevisionEtag(session.revision), reason });
        }}
        onCancel={() => setConfirmCancelReason(null)}
      />
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  plain: { gap: spacing.section, paddingBottom: spacing.lg },
  scrollContent: { gap: spacing.section, paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.section },
  sectionTitle: { ...typography.heading, color: colors.text },
  card: { gap: spacing.section },
});
