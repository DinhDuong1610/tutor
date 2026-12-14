// GS09 Chỉnh sửa bài tập về nhà và đáp án riêng tư (UC11; INV-20, INV-23, INV-42).
// Thiết kế: docs/design/ui/screens/GS09.md
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { formatThousands } from "@/features/tutor-profile/schemas";
import { FormTextField } from "@/shared/form/FormTextField";
import { lengthOf } from "@/shared/form/length";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { spacing } from "@/shared/ui/theme";
import { usePlanDraft, useSavePlanDraft } from "../api";
import type { PlanDraft } from "../labels";
import {
  HOMEWORK_MAX,
  PRIVATE_ANSWER_MAX,
  buildDraftInput,
  homeworkSchema,
  type HomeworkForm,
} from "../schemas";

type Props = {
  planVersionId: string;
  onBack: () => void;
  onSaved: (savedPlanVersionId: string) => void;
};

const STALE_MESSAGE =
  "Giáo án đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập được giữ lại.";

export function HomeworkEditorScreen({ planVersionId, onBack, onSaved }: Props) {
  const draftQuery = usePlanDraft(planVersionId);
  const draft = draftQuery.data?.data;
  const savePlan = useSavePlanDraft(draft?.classId ?? "", draft?.sessionId ?? "", planVersionId);

  return (
    <QueryScreen title="Bài tập & đáp án" onBack={onBack} query={draftQuery} placesStaleNotice>
      {(loaded, staleNotice) => (
        <HomeworkEditorBody
          draft={loaded.data}
          etag={loaded.etag}
          staleNotice={staleNotice}
          savePlan={savePlan}
          onReload={async () => {
            const res = await draftQuery.refetch();
            if (!res.isError) savePlan.reset();
            return !res.isError;
          }}
          onSaved={onSaved}
        />
      )}
    </QueryScreen>
  );
}

function HomeworkEditorBody({
  draft,
  etag,
  staleNotice,
  savePlan,
  onReload,
  onSaved,
}: {
  draft: PlanDraft;
  etag: string;
  staleNotice: React.ReactNode;
  savePlan: ReturnType<typeof useSavePlanDraft>;
  onReload: () => Promise<boolean>;
  onSaved: (savedPlanVersionId: string) => void;
}) {
  const form = useForm<HomeworkForm>({
    resolver: zodResolver(homeworkSchema),
    defaultValues: {
      homework: draft.homework,
      privateDraftAnswer: draft.privateDraftAnswer,
    },
  });

  const serverStamp = useRef(`${draft.id}:${draft.revision}`);
  useEffect(() => {
    const stamp = `${draft.id}:${draft.revision}`;
    if (stamp === serverStamp.current) return;
    serverStamp.current = stamp;
    form.reset(
      {
        homework: draft.homework,
        privateDraftAnswer: draft.privateDraftAnswer,
      },
      { keepDirtyValues: true },
    );
  }, [draft.id, draft.revision, draft.homework, draft.privateDraftAnswer, form]);

  const homeworkValue = useWatch({ control: form.control, name: "homework" }) ?? "";
  const answerValue = useWatch({ control: form.control, name: "privateDraftAnswer" }) ?? "";
  const unmatchedErrors = useServerErrors(savePlan.error, form.setError, ["homework", "privateDraftAnswer"]);

  const stale = savePlan.state === "failed" && savePlan.error?.kind === "stale";
  const busy = savePlan.state === "sending";
  const unknown = savePlan.state === "unknown";
  const blocked = busy || unknown || stale;

  const handleSave = form.handleSubmit(async (values) => {
    const res = await savePlan.submit({
      state: draft.state,
      etag,
      input: buildDraftInput(draft, {
        homework: values.homework,
        privateDraftAnswer: values.privateDraftAnswer,
      }),
    });
    if (res) {
      onSaved(res.data.id);
    }
  });

  const retrySave = async () => {
    const res = await savePlan.retry();
    if (res) {
      onSaved(res.data.id);
    }
    return res;
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
        {staleNotice}

        <PaperCard style={styles.card}>
          <FormTextField
            control={form.control}
            name="homework"
            label="Bài tập về nhà cho học sinh"
            hint={`Hiển thị cho phụ huynh sau khi công bố. (${formatThousands(lengthOf(homeworkValue))}/20.000)`}
            multiline
            maxLength={HOMEWORK_MAX}
            editable={!blocked}
          />
        </PaperCard>

        <Notice
          tone="info"
          title="Riêng tư gia sư"
          message="Đáp án và hướng dẫn chấm chỉ hiển thị cho mình bạn, tuyệt đối không xuất hiện trong bản công bố gửi phụ huynh."
        />

        <PaperCard style={styles.card}>
          <FormTextField
            control={form.control}
            name="privateDraftAnswer"
            label="Đáp án / hướng dẫn chấm riêng tư"
            hint={`Không gửi cho phụ huynh. (${formatThousands(lengthOf(answerValue))}/20.000)`}
            multiline
            maxLength={PRIVATE_ANSWER_MAX}
            editable={!blocked}
          />
        </PaperCard>

        {stale ? (
          <Notice
            tone="warning"
            title="Giáo án vừa thay đổi"
            message={STALE_MESSAGE}
            action={<Button singleLine variant="secondary" title="Tải lại" onPress={() => void onReload()} />}
          />
        ) : (
          <>
            {unmatchedErrors.map((msg) => (
              <Notice key={msg} tone="danger" message={msg} />
            ))}
            {savePlan.state !== "confirmed" ? (
              <CommandStatus command={{ ...savePlan, retry: retrySave }} confirmedMessage="" />
            ) : null}
          </>
        )}
      </ScrollView>

      <StickyActionBar>
        <View style={styles.saveWrap}>
          <Button singleLine
            title="Lưu bài tập & đáp án"
            busy={busy}
            disabled={blocked}
            onPress={handleSave}
          />
        </View>
      </StickyActionBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  scrollContent: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.md },
  saveWrap: { width: "100%" },
});
