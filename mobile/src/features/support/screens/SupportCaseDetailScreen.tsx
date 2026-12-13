// COM03 Theo dõi và phản hồi vụ việc hỗ trợ (UC14; FR-40, FR-37; AC-UC14-03; INV-01, INV-20, INV-23).
// Thiết kế: docs/design/ui/screens/COM03.md
import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from "react-native";
import { combine } from "@/features/classes/api";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { useSession } from "@/shared/session/SessionProvider";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StatusLabel } from "@/shared/ui/StatusLabel";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, spacing, typography } from "@/shared/ui/theme";
import {
  useAppendSupportMessage,
  useCaseMessages,
  useOptionalCaseGrantRequests,
  useSupportCase,
} from "../api";
import {
  CASE_STATE_LABELS,
  GRANT_REQUEST_STATE_LABELS,
  shortSupportId,
  type SupportCase,
  type SupportGrantRequestView,
  type SupportMessage,
} from "../labels";
import { MESSAGE_MAX, supportMessageSchema, type SupportMessageForm } from "../schemas";

type Props = {
  caseId: string;
  onBack: () => void;
  /** Opens COM03 temporary access grant screen when the viewer owns a material cited in a grant request. */
  onOpenGrantRequest?: (grantRequestId: string) => void;
};

const STALE_MESSAGE =
  "Vụ việc hoặc yêu cầu quyền tạm đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập vẫn được giữ.";

export function SupportCaseDetailScreen({ caseId, onBack, onOpenGrantRequest }: Props) {
  const session = useSession();
  const accountId = session.status === "signedIn" ? session.session.accountId : "";
  const caseQuery = useSupportCase(caseId);
  const messagesQuery = useCaseMessages(caseId);
  const grantRequestsQuery = useOptionalCaseGrantRequests(caseId, caseQuery.data !== undefined);

  const combinedData =
    caseQuery.data && messagesQuery.data
      ? {
          caseRevision: caseQuery.data,
          messages: messagesQuery.data.pages.flatMap((page) => page.items),
          grantRequests: grantRequestsQuery.data ?? [],
        }
      : undefined;

  const badge = caseQuery.data ? CASE_STATE_LABELS[caseQuery.data.data.state] : undefined;

  return (
    <QueryScreen
      title={`Vụ việc #${shortSupportId(caseId)}`}
      headerRight={badge ? <StatusLabel {...badge} /> : undefined}
      onBack={onBack}
      query={combine([caseQuery, messagesQuery], combinedData)}
      placesStaleNotice
    >
      {(loaded, staleNotice) => (
        <CaseDetailBody
          supportCase={loaded.caseRevision.data}
          caseEtag={loaded.caseRevision.etag}
          messages={loaded.messages}
          grantRequests={loaded.grantRequests}
          accountId={accountId}
          hasMoreMessages={Boolean(messagesQuery.hasNextPage)}
          loadingMoreMessages={messagesQuery.isFetchingNextPage}
          onLoadMoreMessages={() => void messagesQuery.fetchNextPage()}
          grantRequestsError={grantRequestsQuery.isError}
          onRetryGrants={() => void grantRequestsQuery.refetch()}
          staleNotice={staleNotice}
          onReload={async () => {
            const [cRes, mRes] = await Promise.all([
              caseQuery.refetch(),
              messagesQuery.refetch(),
              grantRequestsQuery.refetch(),
            ]);
            return !cRes.isError && !mRes.isError;
          }}
          onOpenGrantRequest={onOpenGrantRequest}
        />
      )}
    </QueryScreen>
  );
}

function CaseDetailBody({
  supportCase,
  caseEtag,
  messages,
  grantRequests,
  accountId,
  hasMoreMessages,
  loadingMoreMessages,
  onLoadMoreMessages,
  grantRequestsError,
  onRetryGrants,
  staleNotice,
  onReload,
  onOpenGrantRequest,
}: {
  supportCase: SupportCase;
  caseEtag: string;
  messages: readonly SupportMessage[];
  grantRequests: readonly SupportGrantRequestView[];
  accountId: string;
  hasMoreMessages: boolean;
  loadingMoreMessages: boolean;
  onLoadMoreMessages: () => void;
  grantRequestsError: boolean;
  onRetryGrants: () => void;
  staleNotice: React.ReactNode;
  onReload: () => Promise<boolean>;
  onOpenGrantRequest?: (grantRequestId: string) => void;
}) {
  const append = useAppendSupportMessage(supportCase.id);
  const form = useForm<SupportMessageForm>({
    resolver: zodResolver(supportMessageSchema),
    defaultValues: { text: "" },
  });
  const textValue = useWatch({ control: form.control, name: "text" }) ?? "";
  const unmatchedErrors = useServerErrors(append.error, form.setError, ["text"]);

  const confirmed = append.state === "confirmed";
  useEffect(() => {
    if (confirmed) {
      form.reset({ text: "" });
    }
  }, [confirmed, form]);

  const stale = append.state === "failed" && append.error?.kind === "stale";
  const busy = append.state === "sending";
  const unknown = append.state === "unknown";
  const closed = supportCase.state === "CLOSED";

  // Defense-in-depth: never render internal support notes even if ever present.
  const visibleMessages = messages.filter((msg) => msg.audience !== "INTERNAL_SUPPORT");

  const reloadAll = async () => {
    if (!(await onReload())) return;
    append.reset();
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === "ios" ? "padding" : "height"}
      style={styles.flex}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {staleNotice}

        <PaperCard style={styles.card}>
          <Field label="Mã đầy đủ" value={supportCase.id} />
          <Field label="Phân loại" value={supportCase.category} />
          <Field label="Tạo lúc" value={formatDateTime(supportCase.createdAt)} />
          <Field label="Cập nhật gần nhất" value={formatDateTime(supportCase.updatedAt)} />
          {supportCase.relatedClassId ? (
            <Field label="Lớp liên quan" value={`#${shortSupportId(supportCase.relatedClassId)}`} />
          ) : null}
          <Field label="Mô tả chi tiết" value={supportCase.description} />
        </PaperCard>

        {supportCase.resolution !== null ? (
          <>
            <SectionHeader title="Kết quả từ bộ phận hỗ trợ" />
            <Notice tone="success" message={supportCase.resolution} />
          </>
        ) : null}

        {grantRequestsError ? (
          <Notice
            tone="warning"
            message="Không tải được danh sách yêu cầu quyền tạm."
            action={<Button variant="secondary" title="Thử lại" onPress={onRetryGrants} />}
          />
        ) : null}

        {grantRequests.length > 0 ? (
          <>
            <SectionHeader title="Yêu cầu quyền tạm học liệu" />
            <View style={styles.list}>
              {grantRequests.map((view) => {
                const stateLabel = GRANT_REQUEST_STATE_LABELS[view.request.state];
                return (
                  <PaperCard key={view.request.id} style={styles.card}>
                    <View style={styles.topRow}>
                      <Text style={styles.code}>{`Yêu cầu #${shortSupportId(view.request.id)}`}</Text>
                      <StatusLabel {...stateLabel} />
                    </View>
                    <Text style={styles.bodyText}>{view.request.purpose}</Text>
                    <Text style={styles.meta}>
                      {`Hạn đề nghị: ${formatDateTime(view.request.requestedUntil)}`}
                    </Text>
                    {onOpenGrantRequest ? (
                      <Button
                        variant="secondary"
                        title="Xem quyền tạm ›"
                        onPress={() => onOpenGrantRequest(view.request.id)}
                      />
                    ) : null}
                  </PaperCard>
                );
              })}
            </View>
          </>
        ) : null}

        <SectionHeader title="Lịch sử trao đổi" />
        {visibleMessages.length === 0 ? (
          <Notice tone="info" message="Chưa có phản hồi nào trong vụ việc này." />
        ) : (
          <View style={styles.list}>
            {visibleMessages.map((msg) => {
              const isOwn = accountId.length > 0 && msg.authorId === accountId;
              return (
                <PaperCard key={msg.id} style={styles.card}>
                  <View style={styles.topRow}>
                    <Text style={styles.sender}>{isOwn ? "Bạn" : "Bộ phận hỗ trợ"}</Text>
                    <Text style={styles.meta}>{formatDateTime(msg.createdAt)}</Text>
                  </View>
                  <Text style={styles.bodyText}>{msg.text}</Text>
                </PaperCard>
              );
            })}
            {hasMoreMessages ? (
              <Button
                variant="secondary"
                title="Xem thêm"
                busy={loadingMoreMessages}
                onPress={onLoadMoreMessages}
              />
            ) : null}
          </View>
        )}

        {closed ? (
          <Notice
            tone="info"
            message="Vụ việc đã đóng. Nếu phát sinh vấn đề mới, hãy tạo yêu cầu hỗ trợ mới."
          />
        ) : (
          <PaperCard style={styles.card}>
            <FormTextField
              control={form.control}
              name="text"
              label="Thêm phản hồi (1–2.000 ký tự)"
              hint={`Không gửi mật khẩu hoặc thông tin nhạy cảm ngoài phạm vi vụ việc. (${lengthOf(textValue.trim())}/${MESSAGE_MAX} ký tự)`}
              multiline
              editable={!busy}
            />
          </PaperCard>
        )}
      </ScrollView>

      {closed ? null : (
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
              <CommandStatus command={append} confirmedMessage="Đã gửi phản hồi." />
            </>
          )}
          <Button
            title="Gửi phản hồi"
            busy={busy}
            disabled={busy || unknown || stale}
            onPress={form.handleSubmit((values) => {
              void append.submit({ etag: caseEtag, text: values.text.trim() });
            })}
          />
        </StickyActionBar>
      )}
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
  list: { gap: spacing.sm },
  card: { gap: spacing.xs },
  topRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: spacing.xs,
  },
  code: { ...typography.label, color: colors.textMuted, fontVariant: ["tabular-nums"] },
  sender: { ...typography.bodyStrong, color: colors.text },
  meta: { ...typography.caption, color: colors.textMuted },
  bodyText: { ...typography.body, color: colors.text },
  field: { gap: 2 },
});
