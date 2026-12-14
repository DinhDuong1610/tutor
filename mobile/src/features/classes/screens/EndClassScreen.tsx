// CL01 Kết thúc lớp học (UC08; TX20; AC-UC08-03; BR08, INV-20, INV-23, INV-61). Thiết kế: docs/design/ui/screens/CL01.md, docs/ai/acceptance/D05.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDate, formatDateTime } from "@tutorbridge/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useEndClass } from "../api";
import { ClassScreenScope } from "../components/ClassScreenScope";
import { CLASS_LABELS, type Class, type EndResult } from "../labels";
import { reasonSchema, type ReasonForm, type ReasonFormInput } from "../schemas";
import type { Session } from "../weeks";

type Props = {
  classId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  /** Returns to CL01 after confirming class end (`INV-72`). */
  onDone: () => void;
  onOtherChild?: () => void;
  onManageStudents?: () => void;
  now?: () => Date;
};

const STALE_MESSAGE = "Dữ liệu lớp đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất.";

export function EndClassScreen({
  classId,
  role,
  onBack,
  onDone,
  onOtherChild,
  onManageStudents,
  now = () => new Date(),
}: Props) {
  return (
    <ClassScreenScope
      title="Kết thúc lớp học"
      classId={classId}
      role={role}
      onBack={onBack}
      onOtherChild={onOtherChild}
      onManageStudents={onManageStudents}
      withClassEtag
      customLayout
    >
      {({ cls, classEtag, sessions, tutorName, childLabel, switcher, staleNotice, refetchAll }) => (
        <EndClassBody
          cls={cls}
          classEtag={classEtag ?? `"${cls.revision}"`}
          sessions={sessions}
          role={role}
          tutorName={tutorName}
          childLabel={childLabel}
          switcher={switcher}
          staleNotice={staleNotice}
          refetchAll={refetchAll}
          onDone={onDone}
          now={now()}
        />
      )}
    </ClassScreenScope>
  );
}

function EndClassBody({
  cls,
  classEtag,
  sessions,
  role,
  tutorName,
  childLabel,
  switcher,
  staleNotice,
  refetchAll,
  onDone,
  now,
}: {
  cls: Class;
  classEtag: string;
  sessions: Session[];
  role: "PARENT" | "TUTOR";
  tutorName: string | undefined;
  childLabel: string | undefined;
  switcher: React.ReactNode;
  staleNotice: React.ReactNode;
  refetchAll: () => Promise<boolean>;
  onDone: () => void;
  now: Date;
}) {
  const endCommand = useEndClass(cls.id);
  const [schema] = useState(() => reasonSchema("lý do kết thúc lớp"));
  const form = useForm<ReasonFormInput, unknown, ReasonForm>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "" },
  });
  const unmatchedErrors = useServerErrors(endCommand.error, form.setError, ["reason"]);
  const reasonText = useWatch({ control: form.control, name: "reason" }) ?? "";
  const [confirmReason, setConfirmReason] = useState<string | null>(null);

  const futureCount = sessions.filter(
    (s) => s.state === "SCHEDULED" && Date.parse(s.during.start) > now.getTime(),
  ).length;

  const stale = endCommand.state === "failed" && endCommand.error?.kind === "stale";
  const busy = endCommand.state === "sending";
  const blocked = busy || endCommand.state === "unknown" || stale;

  const reload = async () => {
    if (!(await refetchAll())) return;
    endCommand.reset();
    setConfirmReason(null);
  };

  const result: EndResult | undefined = endCommand.state === "confirmed" ? endCommand.result : undefined;
  const alreadyEnded = cls.state === "ENDED" && result === undefined;
  const statusLabel = result ? CLASS_LABELS.ENDED : CLASS_LABELS[cls.state];

  if (result) {
    return (
      <View style={styles.fill}>
        <ScrollView contentContainerStyle={styles.scrollContent}>
          {switcher}
          <View style={styles.padded}>
            {staleNotice}
            <Notice tone="success" title="Đã kết thúc lớp học." message="Mọi buổi học tương lai đã được hủy và giải phóng lịch cho cả hai bên." />
            <PaperCard style={styles.card}>
              <StatusLabel {...CLASS_LABELS.ENDED} />
              <Field label="Thời điểm kết thúc" value={formatDateTime(result.endedAt)} />
              <Field label="Buổi tương lai đã hủy" value={`${result.cancelledFutureSessions} buổi`} />
              <Field label="Hạn đọc bản công bố cũ" value={`Đến ${formatDate(result.readUntil)}`} />
              <Field label="Soạn bài / AI mới" value={result.aiAllowed ? "Cho phép" : "Đã tắt"} />
            </PaperCard>
          </View>
        </ScrollView>
        <StickyActionBar>
          <Button singleLine title="Quay lại chi tiết lớp" onPress={onDone} />
        </StickyActionBar>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <PaperCard style={styles.card}>
            <StatusLabel {...statusLabel} />
            {role === "PARENT" && tutorName ? <Field label="Gia sư" value={tutorName} /> : null}
            {childLabel ? <Field label={role === "PARENT" ? "Cho con" : "Học sinh"} value={childLabel} /> : null}
          </PaperCard>

          {alreadyEnded ? (
            <Notice
              tone="info"
              message="Lớp học này đã kết thúc. Không thể tạo đề nghị đổi lịch, đổi mục tiêu hoặc soạn bài mới."
            />
          ) : (
            <>
              <Notice
                tone="warning"
                title="Lưu ý trước khi kết thúc lớp"
                message="Kết thúc lớp sẽ hủy toàn bộ buổi học chưa diễn ra, đóng các đề nghị đổi lịch đang chờ và chặn tạo hoặc soạn bài mới. Các buổi đã học vẫn giữ lịch sử; bản công bố đã có vẫn đọc được tối đa 90 ngày."
              />
              <SectionHeader title="Tác động dự kiến" />
              <PaperCard style={styles.card}>
                <Text style={styles.impact}>
                  {futureCount > 0
                    ? `${futureCount} buổi sắp tới sẽ bị hủy và giải phóng lịch hai bên.`
                    : "Không có buổi sắp tới nào cần hủy."}
                </Text>
                <Text style={styles.caption}>
                  Học liệu và bài soạn đã công bố trước đó vẫn đọc được tối đa 90 ngày theo chính sách dữ liệu.
                </Text>
              </PaperCard>

              <PaperCard style={styles.card}>
                <FormTextField
                  control={form.control}
                  name="reason"
                  label="Lý do kết thúc lớp (1–500 ký tự)"
                  hint={`${lengthOf(reasonText.trim())}/500 ký tự`}
                  multiline
                />
              </PaperCard>
            </>
          )}
        </View>
      </ScrollView>

      {alreadyEnded ? null : (
        <StickyActionBar>
          {stale ? (
            <Notice
              tone="warning"
              message={STALE_MESSAGE}
              action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void reload()} />}
            />
          ) : (
            <>
              {unmatchedErrors.map((msg) => (
                <Notice key={msg} tone="danger" message={msg} />
              ))}
              <CommandStatus command={endCommand} confirmedMessage="Đã kết thúc lớp học." />
            </>
          )}
          <Button singleLine
            title="Kết thúc lớp"
            busy={busy && confirmReason === null}
            disabled={blocked}
            onPress={form.handleSubmit((values) => {
              setConfirmReason(values.reason);
            })}
          />
        </StickyActionBar>
      )}

      <ConfirmSheet
        visible={confirmReason !== null}
        title="Kết thúc lớp học này?"
        message={`${futureCount > 0 ? `${futureCount} buổi sắp tới sẽ bị hủy và giải phóng lịch cho cả hai bên. ` : ""}Lớp sẽ chuyển sang trạng thái đã kết thúc và không thể tự mở lại.`}
        confirmTitle="Xác nhận kết thúc lớp"
        busy={busy}
        confirmDisabled={endCommand.state === "unknown" || stale}
        onConfirm={() => {
          if (confirmReason === null) return;
          const reason = confirmReason;
          setConfirmReason(null);
          void endCommand.submit({ etag: classEtag, reason });
        }}
        onCancel={() => setConfirmReason(null)}
      />
    </KeyboardAvoidingView>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <Text style={styles.value}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrollContent: { gap: spacing.md, paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
  card: { gap: spacing.sm },
  field: { gap: 2 },
  label: { ...typography.caption, color: colors.textMuted },
  value: { ...typography.body, color: colors.text },
  impact: { ...typography.bodyStrong, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
});
