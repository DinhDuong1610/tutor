// CL01 Mục tiêu lớp học và đề xuất đổi mục tiêu (UC04 bước 5; AC-UC04-03, AC-UC04-04; INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/CL01.md, docs/ai/acceptance/D05.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { formatThousands } from "@/features/tutor-profile/schemas";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryBody } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import { useClassGoals, useDecideClassGoal, useProposeClassGoal } from "../api";
import { ClassScreenScope } from "../components/ClassScreenScope";
import { GOAL_STATUS_LABELS, type Class, type ClassGoalVersion } from "../labels";
import { goalProposalSchema, type GoalProposalForm, type GoalProposalFormInput } from "../schemas";

type Props = {
  classId: string;
  role: "PARENT" | "TUTOR";
  onBack: () => void;
  onOtherChild?: () => void;
  onManageStudents?: () => void;
};

const STALE_MESSAGE = "Dữ liệu lớp đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất.";

export function ClassGoalsScreen({
  classId,
  role,
  onBack,
  onOtherChild,
  onManageStudents,
}: Props) {
  const goalsQuery = useClassGoals(classId);

  return (
    <ClassScreenScope
      title="Mục tiêu lớp học"
      classId={classId}
      role={role}
      onBack={onBack}
      onOtherChild={onOtherChild}
      onManageStudents={onManageStudents}
      withClassEtag
      customLayout
    >
      {({ cls, classEtag, switcher, staleNotice, refetchAll }) => (
        <GoalsBody
          cls={cls}
          classEtag={classEtag ?? `"${cls.revision}"`}
          role={role}
          goalsQuery={goalsQuery}
          switcher={switcher}
          staleNotice={staleNotice}
          onReload={async () => {
            const [gRes, scopeOk] = await Promise.all([goalsQuery.refetch(), refetchAll()]);
            return !gRes.isError && scopeOk;
          }}
        />
      )}
    </ClassScreenScope>
  );
}

function GoalsBody({
  cls,
  classEtag,
  role,
  goalsQuery,
  switcher,
  staleNotice,
  onReload,
}: {
  cls: Class;
  classEtag: string;
  role: "PARENT" | "TUTOR";
  goalsQuery: ReturnType<typeof useClassGoals>;
  switcher: React.ReactNode;
  staleNotice: React.ReactNode;
  onReload: () => Promise<boolean>;
}) {
  const propose = useProposeClassGoal(cls.id);
  const decide = useDecideClassGoal(cls.id);

  const form = useForm<GoalProposalFormInput, unknown, GoalProposalForm>({
    resolver: zodResolver(goalProposalSchema),
    defaultValues: { goal: "" },
  });
  const unmatchedErrors = useServerErrors(propose.error, form.setError, ["goal"]);
  const goalText = useWatch({ control: form.control, name: "goal" }) ?? "";

  const [pendingDecision, setPendingDecision] = useState<{
    goalVersionId: string;
    decision: "APPROVE" | "REJECT";
  } | null>(null);

  const activeCommand = decide.state !== "idle" ? decide : propose;
  const stale = activeCommand.state === "failed" && activeCommand.error?.kind === "stale";
  const busy = activeCommand.state === "sending";
  const blocked = busy || activeCommand.state === "unknown" || stale;

  const reload = async () => {
    if (!(await onReload())) return;
    propose.reset();
    decide.reset();
    setPendingDecision(null);
  };

  const ended = cls.state === "ENDED";

  const confirmedMessage =
    decide.state === "confirmed"
      ? decide.result?.status === "EFFECTIVE"
        ? "Đã chấp thuận mục tiêu mới. Mục tiêu mới đã có hiệu lực cho các lần soạn bài tiếp theo."
        : decide.result?.status === "REJECTED"
          ? "Đã từ chối đề xuất mục tiêu. Mục tiêu hiệu lực vẫn giữ nguyên."
          : "Đã ghi nhận đồng ý mục tiêu."
      : "Đã gửi đề xuất mục tiêu mới. Mục tiêu cũ vẫn giữ hiệu lực cho tới khi bên còn lại đồng ý.";

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {switcher}
        <View style={styles.padded}>
          {staleNotice}
          <SectionHeader title="Mục tiêu đang hiệu lực" />
          <PaperCard style={styles.card}>
            <Text style={styles.goalBody}>{cls.goal}</Text>
            <Text style={styles.caption}>
              Mục tiêu mới chỉ có hiệu lực khi cả phụ huynh và gia sư cùng đồng ý đúng phiên bản.
            </Text>
          </PaperCard>

          {ended ? (
            <Notice tone="info" message="Lớp đã kết thúc. Không thể đề xuất hoặc duyệt đổi mục tiêu mới." />
          ) : (
            <>
              <SectionHeader title="Đề xuất đổi mục tiêu" />
              <PaperCard style={styles.card}>
                <FormTextField
                  control={form.control}
                  name="goal"
                  label="Mục tiêu mới (20–2.000 ký tự)"
                  hint={`${formatThousands(lengthOf(goalText.trim()))}/2.000 ký tự, tối thiểu 20.`}
                  multiline
                />
              </PaperCard>
            </>
          )}

          <SectionHeader title="Các phiên bản mục tiêu" />
          <QueryBody
            query={goalsQuery}
            empty={{
              when: (page) => page.items.length === 0,
              message: "Chưa có lịch sử phiên bản mục tiêu nào.",
            }}
          >
            {(page) => (
              <View style={styles.list}>
                {page.items.map((item) => (
                  <GoalVersionCard
                    key={item.id}
                    item={item}
                    role={role}
                    ended={ended}
                    blocked={blocked}
                    onApprove={() => setPendingDecision({ goalVersionId: item.id, decision: "APPROVE" })}
                    onReject={() => setPendingDecision({ goalVersionId: item.id, decision: "REJECT" })}
                  />
                ))}
              </View>
            )}
          </QueryBody>
        </View>
      </ScrollView>

      {!ended || activeCommand.state !== "idle" ? (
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
              <CommandStatus command={activeCommand} confirmedMessage={confirmedMessage} />
            </>
          )}
          {!ended ? (
            <Button singleLine
              title="Gửi đề xuất mục tiêu"
              busy={propose.state === "sending"}
              disabled={blocked}
              onPress={form.handleSubmit((values) => {
                decide.reset();
                void propose.submit({ etag: classEtag, goal: values.goal }).then((saved) => {
                  if (saved) form.reset({ goal: "" });
                });
              })}
            />
          ) : null}
        </StickyActionBar>
      ) : null}

      <ConfirmSheet
        visible={pendingDecision !== null}
        title={pendingDecision?.decision === "APPROVE" ? "Chấp thuận mục tiêu mới?" : "Từ chối đề xuất mục tiêu?"}
        message={
          pendingDecision?.decision === "APPROVE"
            ? "Khi cả hai bên cùng đồng ý đúng phiên bản này, mục tiêu mới sẽ có hiệu lực cho các lần soạn bài tiếp theo. Bản cũ vẫn được lưu trong lịch sử."
            : "Mục tiêu đang hiệu lực hiện tại vẫn được giữ nguyên."
        }
        confirmTitle={pendingDecision?.decision === "APPROVE" ? "Xác nhận chấp thuận" : "Xác nhận từ chối"}
        busy={decide.state === "sending"}
        confirmDisabled={decide.state === "unknown" || stale}
        onConfirm={() => {
          if (!pendingDecision) return;
          const next = pendingDecision;
          setPendingDecision(null);
          propose.reset();
          void decide.submit({ etag: classEtag, ...next });
        }}
        onCancel={() => setPendingDecision(null)}
      />
    </KeyboardAvoidingView>
  );
}

function GoalVersionCard({
  item,
  role,
  ended,
  blocked,
  onApprove,
  onReject,
}: {
  item: ClassGoalVersion;
  role: "PARENT" | "TUTOR";
  ended: boolean;
  blocked: boolean;
  onApprove: () => void;
  onReject: () => void;
}) {
  const status = GOAL_STATUS_LABELS[item.status];
  const myApproved = role === "PARENT" ? item.parentApprovedAt !== null : item.tutorApprovedAt !== null;
  const awaitingMe = item.status === "PROPOSED" && !ended && !myApproved;

  return (
    <PaperCard style={styles.card}>
      <View style={styles.topRow}>
        <Text style={styles.version}>{`Phiên bản ${item.version}`}</Text>
        <StatusLabel {...status} />
      </View>
      <Text style={styles.goalBody}>{item.goal}</Text>
      <Text style={styles.caption}>
        {`Phụ huynh: ${item.parentApprovedAt ? `Đã đồng ý (${formatDateTime(item.parentApprovedAt)})` : "Chưa đồng ý"}`}
      </Text>
      <Text style={styles.caption}>
        {`Gia sư: ${item.tutorApprovedAt ? `Đã đồng ý (${formatDateTime(item.tutorApprovedAt)})` : "Chưa đồng ý"}`}
      </Text>

      {item.status === "PROPOSED" && myApproved && !ended ? (
        <Notice
          tone="info"
          message="Đã ghi nhận đồng ý của bạn. Đang chờ bên còn lại xác nhận; mục tiêu hiệu lực hiện tại chưa đổi."
        />
      ) : null}

      {awaitingMe ? (
        <View style={styles.decisionRow}>
          <View style={styles.rejectWrap}>
            <Button singleLine variant="secondary" title="Từ chối" disabled={blocked} onPress={onReject} />
          </View>
          <View style={styles.approveWrap}>
            <Button singleLine title="Chấp thuận mục tiêu" disabled={blocked} onPress={onApprove} />
          </View>
        </View>
      ) : null}
    </PaperCard>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  scrollContent: { gap: spacing.md, paddingBottom: spacing.lg },
  padded: { paddingHorizontal: spacing.md, gap: spacing.md },
  list: { gap: spacing.md },
  card: { gap: spacing.sm },
  topRow: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: spacing.xs },
  version: { ...typography.bodyStrong, color: colors.text },
  goalBody: { ...typography.body, color: colors.text },
  caption: { ...typography.caption, color: colors.textMuted },
  decisionRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm, marginTop: spacing.xs },
  rejectWrap: { flexGrow: 1, flexBasis: 110 },
  approveWrap: { flexGrow: 2, flexBasis: 160 },
});
