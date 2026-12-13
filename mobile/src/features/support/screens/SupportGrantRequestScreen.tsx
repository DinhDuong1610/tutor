// COM03 Xem và quyết định quyền tạm 24h cho chủ sở hữu nguồn (UC14; FR-40; AC-UC14-01; CR-006, INV-04, INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/COM03.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { combine } from "@/features/classes/api";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { ConfirmSheet } from "@/shared/ui/ConfirmSheet";
import { Icon } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import {
  useApproveSupportAccess,
  useOptionalCaseGrantRequests,
  useOptionalMaterialTitle,
  useRejectSupportAccess,
  useRevokeSupportAccess,
  useSupportGrant,
  useSupportGrantRequest,
} from "../api";
import {
  computeGrantExpiresAt,
  GRANT_DURATION_OPTIONS,
  GRANT_REQUEST_STATE_LABELS,
  shortSupportId,
  type GrantDurationChoice,
  type SupportAccessGrant,
  type SupportGrantRequest,
} from "../labels";
import { grantReasonSchema, REASON_MAX, type GrantReasonForm } from "../schemas";

type Props = {
  grantRequestId: string;
  onBack: () => void;
  now?: () => Date;
};

const STALE_MESSAGE =
  "Yêu cầu quyền tạm đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập vẫn được giữ.";

export function SupportGrantRequestScreen({ grantRequestId, onBack, now = () => new Date() }: Props) {
  const requestQuery = useSupportGrantRequest(grantRequestId);
  const req = requestQuery.data?.data;

  const approve = useApproveSupportAccess(grantRequestId, req?.caseId);
  const approvedGrantRevision = approve.state === "confirmed" ? approve.result : undefined;

  const caseGrantsQuery = useOptionalCaseGrantRequests(
    req?.caseId,
    req !== undefined && req.state === "APPROVED",
  );
  const matchingView = caseGrantsQuery.data?.find((v) => v.request.id === grantRequestId);
  const resolvedGrantId = matchingView?.grant?.id ?? approvedGrantRevision?.data.id ?? null;

  const grantQuery = useSupportGrant(resolvedGrantId);
  const materialTitleQuery = useOptionalMaterialTitle(req?.materialVersionId);

  const waitingForGrantLookup =
    req?.state === "APPROVED" && approvedGrantRevision === undefined;

  const parts = [
    requestQuery,
    ...(waitingForGrantLookup ? [caseGrantsQuery] : []),
    ...(waitingForGrantLookup && resolvedGrantId ? [grantQuery] : []),
  ];

  const ready =
    requestQuery.data !== undefined &&
    (!waitingForGrantLookup ||
      (caseGrantsQuery.data !== undefined &&
        (!resolvedGrantId || grantQuery.data !== undefined)));

  const combinedData = ready
    ? {
        requestRevision: requestQuery.data!,
        grantRevision: grantQuery.data ?? approvedGrantRevision ?? null,
        materialTitle: materialTitleQuery.data ?? null,
      }
    : undefined;

  const badge = req ? GRANT_REQUEST_STATE_LABELS[req.state] : undefined;

  return (
    <QueryScreen
      title="Yêu cầu quyền tạm học liệu"
      headerRight={badge ? <StatusLabel {...badge} /> : undefined}
      onBack={onBack}
      query={combine(parts, combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => (
        <GrantRequestBody
          request={loaded.requestRevision.data}
          requestEtag={loaded.requestRevision.etag}
          grantRevision={loaded.grantRevision}
          materialTitle={loaded.materialTitle}
          approve={approve}
          staleNotice={staleNotice}
          onReload={async () => {
            const reqRes = await requestQuery.refetch();
            const cgRes =
              reqRes.data?.data.state === "APPROVED" ? await caseGrantsQuery.refetch() : null;
            const gRes = resolvedGrantId ? await grantQuery.refetch() : null;
            return !reqRes.isError && !(cgRes?.isError ?? false) && !(gRes?.isError ?? false);
          }}
          now={now}
        />
      )}
    </QueryScreen>
  );
}

function GrantRequestBody({
  request,
  requestEtag,
  grantRevision,
  materialTitle,
  approve,
  staleNotice,
  onReload,
  now,
}: {
  request: SupportGrantRequest;
  requestEtag: string;
  grantRevision: { data: SupportAccessGrant; etag: string } | null;
  materialTitle: string | null;
  approve: ReturnType<typeof useApproveSupportAccess>;
  staleNotice: React.ReactNode;
  onReload: () => Promise<boolean>;
  now: () => Date;
}) {
  const [durationChoice, setDurationChoice] = useState<GrantDurationChoice>("keep");
  const [confirmApproveAt, setConfirmApproveAt] = useState<string | null>(null);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [confirmRevokeReason, setConfirmRevokeReason] = useState<string | null>(null);

  const reject = useRejectSupportAccess(request.id, request.caseId);

  const activeGrantRevision = grantRevision;
  const activeGrantId = activeGrantRevision?.data.id ?? null;

  const revoke = useRevokeSupportAccess(activeGrantId, request.id, request.caseId);

  const rejectForm = useForm<GrantReasonForm>({
    resolver: zodResolver(grantReasonSchema),
    defaultValues: { reason: "" },
  });
  const revokeForm = useForm<GrantReasonForm>({
    resolver: zodResolver(grantReasonSchema),
    defaultValues: { reason: "" },
  });

  const rejectReasonText = useWatch({ control: rejectForm.control, name: "reason" }) ?? "";
  const revokeReasonText = useWatch({ control: revokeForm.control, name: "reason" }) ?? "";

  const rejectUnmatched = useServerErrors(reject.error, rejectForm.setError, ["reason"]);
  const revokeUnmatched = useServerErrors(revoke.error, revokeForm.setError, ["reason"]);

  const effectiveRequestState =
    approve.state === "confirmed"
      ? "APPROVED"
      : reject.state === "confirmed"
        ? reject.result?.data.state ?? "REJECTED"
        : request.state;

  const activeCommand =
    revoke.state !== "idle"
      ? revoke
      : reject.state !== "idle"
        ? reject
        : approve;

  const stale = activeCommand.state === "failed" && activeCommand.error?.kind === "stale";
  const busy = activeCommand.state === "sending";
  const unknown = activeCommand.state === "unknown";

  const reloadAll = async () => {
    if (!(await onReload())) return;
    approve.reset();
    reject.reset();
    revoke.reset();
    setConfirmApproveAt(null);
    setConfirmRevokeReason(null);
  };

  const currentNow = now();
  const computedExpiresAt = computeGrantExpiresAt(request.requestedUntil, durationChoice, currentNow);
  const requestExpired = computedExpiresAt === null;

  const grantRevoked =
    revoke.state === "confirmed" ||
    (activeGrantRevision?.data.revokedAt !== null && activeGrantRevision?.data.revokedAt !== undefined);

  const confirmedMessage =
    revoke.state === "confirmed"
      ? "Đã thu hồi quyền tạm."
      : reject.state === "confirmed"
        ? "Đã từ chối yêu cầu quyền tạm."
        : approve.state === "confirmed" && approve.result
          ? `Đã cấp quyền tạm đến ${formatDateTime(approve.result.data.expiresAt)}.`
          : "";

  const unmatchedErrors =
    revoke.state !== "idle"
      ? revokeUnmatched
      : reject.state !== "idle"
        ? rejectUnmatched
        : [];

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.flex}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {staleNotice}

        <Notice
          tone="info"
          message="Yêu cầu quyền xem bản gốc (VIEW_ORIGINAL). Nhân sự hỗ trợ chỉ xem trực tiếp bản gốc trong thời hạn bạn chọn (tối đa 24 giờ), không tải hàng loạt, không dùng AI và không xem đáp án. Bạn có thể thu hồi bất kỳ lúc nào."
        />

        <PaperCard style={styles.card}>
          <Field label="Mã yêu cầu" value={`#${shortSupportId(request.id)}`} />
          <Field label="Vụ việc liên quan" value={`#${shortSupportId(request.caseId)}`} />
          <Field
            label="Học liệu"
            value={materialTitle ?? `#${shortSupportId(request.materialVersionId)}`}
          />
          <Field label="Phạm vi quyền" value="VIEW_ORIGINAL (chỉ xem tại chỗ bản gốc)" />
          <Field label="Lý do hỗ trợ" value={request.purpose} />
          <Field label="Thời hạn đề nghị" value={formatDateTime(request.requestedUntil)} />
        </PaperCard>

        {effectiveRequestState === "PENDING" ? (
          <>
            {requestExpired ? (
              <Notice
                tone="warning"
                message="Thời hạn đề nghị đã qua. Không thể cấp quyền cho yêu cầu này."
              />
            ) : (
              <>
                <SectionHeader title="Chọn thời hạn cấp quyền (tối đa 24 giờ)" />
                <PaperCard style={styles.card}>
                  <View
                    accessibilityRole="radiogroup"
                    accessibilityLabel="Thời hạn cấp quyền"
                    style={styles.durationRow}
                  >
                    {GRANT_DURATION_OPTIONS.map((opt) => {
                      const selected = durationChoice === opt.value;
                      return (
                        <Pressable
                          key={opt.value}
                          accessibilityRole="radio"
                          accessibilityLabel={opt.label}
                          accessibilityState={{ checked: selected, disabled: busy }}
                          disabled={busy}
                          onPress={() => setDurationChoice(opt.value as GrantDurationChoice)}
                          style={[styles.choiceChip, selected && styles.choiceChipSelected]}
                        >
                          {selected ? <Icon name="check" color={colors.onPrimary} size={16} /> : null}
                          <Text
                            style={[
                              styles.choiceText,
                              selected && styles.choiceTextSelected,
                            ]}
                          >
                            {opt.label}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                  <Text style={styles.strong}>
                    {`Hiệu lực tới: ${formatDateTime(computedExpiresAt)}`}
                  </Text>
                </PaperCard>
              </>
            )}

            <PaperCard style={styles.card}>
              {!rejectOpen ? (
                <Button
                  variant="secondary"
                  title="Từ chối yêu cầu"
                  disabled={busy || unknown || stale}
                  onPress={() => setRejectOpen(true)}
                />
              ) : (
                <>
                  <FormTextField
                    control={rejectForm.control}
                    name="reason"
                    label="Lý do từ chối (1–500 ký tự)"
                    hint={`${lengthOf(rejectReasonText.trim())}/${REASON_MAX} ký tự`}
                    multiline
                    editable={!busy}
                  />
                  <View style={styles.inlineActions}>
                    <Button
                      variant="secondary"
                      title="Đóng"
                      disabled={busy}
                      onPress={() => setRejectOpen(false)}
                    />
                    <Button
                      variant="secondary"
                      title="Xác nhận từ chối"
                      busy={reject.state === "sending"}
                      disabled={busy || unknown || stale}
                      onPress={rejectForm.handleSubmit((values) => {
                        approve.reset();
                        void reject.submit({ etag: requestEtag, reason: values.reason });
                      })}
                    />
                  </View>
                </>
              )}
            </PaperCard>
          </>
        ) : effectiveRequestState === "APPROVED" ? (
          <>
            <SectionHeader title="Quyền tạm đang quản lý" />
            <PaperCard style={styles.card}>
              {activeGrantRevision ? (
                <>
                  <Field label="Phạm vi" value="VIEW_ORIGINAL" />
                  <Field
                    label="Hết hạn lúc"
                    value={formatDateTime(activeGrantRevision.data.expiresAt)}
                  />
                  {grantRevoked ? (
                    <Notice
                      tone="info"
                      message={
                        activeGrantRevision.data.revokedAt
                          ? `Quyền tạm đã được thu hồi lúc ${formatDateTime(activeGrantRevision.data.revokedAt)}.`
                          : "Quyền tạm đã được thu hồi. Bộ phận hỗ trợ bị chặn xem bản gốc ở lần truy cập tiếp theo."
                      }
                    />
                  ) : (
                    <>
                      <FormTextField
                        control={revokeForm.control}
                        name="reason"
                        label="Lý do thu hồi (1–500 ký tự)"
                        hint={`${lengthOf(revokeReasonText.trim())}/${REASON_MAX} ký tự`}
                        multiline
                        editable={!busy}
                      />
                      <Button
                        variant="secondary"
                        title="Thu hồi quyền tạm"
                        busy={revoke.state === "sending"}
                        disabled={busy || unknown || stale}
                        onPress={revokeForm.handleSubmit((values) => {
                          setConfirmRevokeReason(values.reason);
                        })}
                      />
                    </>
                  )}
                </>
              ) : (
                <Notice
                  tone="info"
                  message="Không tìm thấy bản ghi quyền tạm đang hiệu lực cho yêu cầu này."
                />
              )}
            </PaperCard>
          </>
        ) : (
          <Notice
            tone="info"
            message={
              effectiveRequestState === "REJECTED"
                ? "Bạn đã từ chối yêu cầu quyền tạm này."
                : "Yêu cầu quyền tạm này đã được hủy."
            }
          />
        )}
      </ScrollView>

      {effectiveRequestState === "PENDING" || activeCommand.state !== "idle" ? (
        <StickyActionBar>
          {stale ? (
            <Notice
              tone="warning"
              message={STALE_MESSAGE}
              action={<Button variant="secondary" title="Tải lại" onPress={() => void reloadAll()} />}
            />
          ) : (
            <>
              {unmatchedErrors.map((msg) => (
                <Notice key={msg} tone="danger" message={msg} />
              ))}
              <CommandStatus command={activeCommand} confirmedMessage={confirmedMessage} />
            </>
          )}
          {effectiveRequestState === "PENDING" && !requestExpired ? (
            <Button
              title="Cấp quyền tạm ›"
              busy={approve.state === "sending" && confirmApproveAt === null}
              disabled={busy || unknown || stale}
              onPress={() => {
                if (computedExpiresAt) setConfirmApproveAt(computedExpiresAt);
              }}
            />
          ) : null}
        </StickyActionBar>
      ) : null}

      <ConfirmSheet
        visible={confirmApproveAt !== null}
        title="Cấp quyền tạm đọc học liệu?"
        message={
          confirmApproveAt
            ? `Bộ phận hỗ trợ sẽ xem được bản gốc học liệu này đến ${formatDateTime(confirmApproveAt)} (tối đa 24 giờ). Bạn vẫn thu hồi được trước hạn.`
            : ""
        }
        confirmTitle="Cấp quyền tạm"
        busy={approve.state === "sending"}
        confirmDisabled={unknown || stale}
        onConfirm={() => {
          if (!confirmApproveAt) return;
          const expiresAt = confirmApproveAt;
          setConfirmApproveAt(null);
          reject.reset();
          void approve.submit({ etag: requestEtag, expiresAt });
        }}
        onCancel={() => setConfirmApproveAt(null)}
      />

      <ConfirmSheet
        visible={confirmRevokeReason !== null}
        title="Thu hồi quyền tạm ngay?"
        message="Bộ phận hỗ trợ sẽ bị chặn xem bản gốc ở lần truy cập tiếp theo."
        confirmTitle="Thu hồi quyền"
        busy={revoke.state === "sending"}
        confirmDisabled={unknown || stale}
        onConfirm={() => {
          if (confirmRevokeReason === null || !activeGrantRevision) return;
          const reason = confirmRevokeReason;
          setConfirmRevokeReason(null);
          void revoke.submit({ etag: activeGrantRevision.etag, reason });
        }}
        onCancel={() => setConfirmRevokeReason(null)}
      />
    </KeyboardAvoidingView>
  );
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.meta}>{label}</Text>
      <Text style={styles.bodyText}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollContent: { paddingHorizontal: spacing.md, gap: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.sm },
  field: { gap: 2 },
  meta: { ...typography.caption, color: colors.textMuted },
  bodyText: { ...typography.body, color: colors.text },
  strong: { ...typography.bodyStrong, color: colors.text },
  durationRow: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
  choiceChip: {
    flexGrow: 1,
    flexBasis: 120,
    minHeight: minTouchSize,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  choiceChipSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primary,
    boxShadow: shadows.tactilePrimary,
  },
  choiceText: { ...typography.body, color: colors.text, flexShrink: 1, textAlign: "center" },
  choiceTextSelected: { ...typography.bodyStrong, color: colors.onPrimary },
  inlineActions: { gap: spacing.xs },
});
