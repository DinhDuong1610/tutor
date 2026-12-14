// GS06 Tải học liệu của lớp (UC10; FR-21; TX07). Thiết kế: docs/design/ui/screens/GS06.md
import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useClass } from "@/features/classes/api";
import { FormTextField } from "@/shared/form/FormTextField";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { Checkbox } from "@/shared/ui/Checkbox";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Icon } from "@/shared/ui/Icon";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { colors, minTouchSize, radius, spacing, typography } from "@/shared/ui/theme";
import {
  materialsKey,
  useCompleteMaterialUpload,
  useCreateMaterialUpload,
  useUploadMaterialContent,
} from "../api";
import {
  describeMaterialFile,
  MATERIAL_LIMIT_CODES,
} from "../labels";
import {
  isAcceptableMaterial,
  materialSha256,
  type MaterialSha256,
  type PickedMaterialFile,
} from "../pickFile";
import {
  BASIS_MAX,
  materialUploadSchema,
  TITLE_MAX,
  type MaterialUploadForm,
  type MaterialUploadFormInput,
} from "../schemas";

type Props = {
  classId: string;
  initialFile?: PickedMaterialFile | null;
  onBack: () => void;
  onDone: () => void;
  pickFile: () => Promise<PickedMaterialFile | null>;
  hash?: MaterialSha256;
};

type StagedTicket = {
  materialVersionId: string;
  uploadUrl: string;
  mediaType: "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  sha256: string;
  bytes: Uint8Array<ArrayBuffer>;
  etag: string;
};

export function MaterialUploadScreen({
  classId,
  initialFile = null,
  onBack,
  onDone,
  pickFile,
  hash = materialSha256,
}: Props) {
  const queryClient = useQueryClient();
  const cls = useClass(classId);
  const [file, setFile] = useState<PickedMaterialFile | null>(initialFile);
  const [preparing, setPreparing] = useState(false);
  const [readError, setReadError] = useState<string | null>(null);
  const staged = useRef<StagedTicket | null>(null);

  const form = useForm<MaterialUploadFormInput, unknown, MaterialUploadForm>({
    resolver: zodResolver(materialUploadSchema),
    defaultValues: { title: "", permissionBasis: "", confirmed: false },
  });

  const create = useCreateMaterialUpload(classId);
  const put = useUploadMaterialContent();
  const complete = useCompleteMaterialUpload(classId);

  const activeError =
    complete.state === "failed"
      ? complete.error
      : put.state === "failed"
        ? put.error
        : create.state === "failed"
          ? create.error
          : null;
  const otherErrors = useServerErrors(activeError, form.setError, ["title", "permissionBasis"]);

  const closedCode =
    (put.state === "failed" && put.error?.code === "MATERIAL_UPLOAD_CLOSED") ||
    (complete.state === "failed" && complete.error?.code === "MATERIAL_UPLOAD_CLOSED");

  const latest = useRef(onDone);
  useEffect(() => {
    latest.current = onDone;
  });

  useEffect(() => {
    if (!closedCode) return;
    void queryClient.invalidateQueries({ queryKey: materialsKey(classId) });
    latest.current();
  }, [closedCode, classId, queryClient]);

  const titleValue = useWatch({ control: form.control, name: "title" }) ?? "";
  const basisValue = useWatch({ control: form.control, name: "permissionBasis" }) ?? "";
  const confirmedValue = useWatch({ control: form.control, name: "confirmed" }) === true;

  const acceptable = file !== null && isAcceptableMaterial(file);
  const sending = preparing || create.state === "sending" || put.state === "sending" || complete.state === "sending";
  const unknownStep =
    create.state === "unknown"
      ? "create"
      : put.state === "unknown"
        ? "put"
        : complete.state === "unknown"
          ? "complete"
          : null;
  const expired = put.state === "failed" && put.error?.code === "MATERIAL_UPLOAD_EXPIRED";
  const atLimit = create.state === "failed" && MATERIAL_LIMIT_CODES.has(create.error?.code ?? "");

  const chooseFile = async () => {
    if (sending || unknownStep !== null) return;
    const picked = await pickFile();
    if (!picked) return;
    staged.current = null;
    setReadError(null);
    create.reset();
    put.reset();
    complete.reset();
    setFile(picked);
  };

  const runComplete = async (materialVersionId: string, etag: string, sha256: string) => {
    const completed = await complete.submit({ materialVersionId, etag, sha256 });
    if (completed) onDone();
  };

  const runFromPut = async (ticket: StagedTicket) => {
    staged.current = ticket;
    const putResult = await put.submit({
      materialVersionId: ticket.materialVersionId,
      uploadUrl: ticket.uploadUrl,
      mediaType: ticket.mediaType,
      sha256: ticket.sha256,
      bytes: ticket.bytes,
    });
    if (!putResult) return;
    staged.current = { ...ticket, etag: putResult.etag };
    await runComplete(ticket.materialVersionId, putResult.etag, ticket.sha256);
  };

  const startUpload = async (values: MaterialUploadForm) => {
    if (!file || !isAcceptableMaterial(file)) return;
    setReadError(null);
    create.reset();
    put.reset();
    complete.reset();
    staged.current = null;
    setPreparing(true);
    let bytes: Uint8Array<ArrayBuffer>;
    let sha256: string;
    try {
      bytes = await file.read();
      if (bytes.byteLength < 1 || bytes.byteLength > 10 * 1024 * 1024) {
        setReadError("Dung lượng tệp thực tế không hợp lệ (tối đa 10 MiB). Chọn lại tệp khác.");
        return;
      }
      sha256 = await hash(bytes);
    } catch {
      setReadError("Không đọc được nội dung tệp. Hãy chọn lại tệp.");
      return;
    } finally {
      setPreparing(false);
    }

    staged.current = {
      materialVersionId: "",
      uploadUrl: "",
      mediaType: file.mediaType,
      sha256,
      bytes,
      etag: "",
    };

    const created = await create.submit({
      filename: file.name,
      mediaType: file.mediaType,
      sizeBytes: bytes.byteLength,
      sha256,
      title: values.title,
      permissionBasis: values.permissionBasis,
    });
    if (!created) return;

    await runFromPut({
      materialVersionId: created.data.materialVersionId,
      uploadUrl: created.data.uploadUrl,
      mediaType: file.mediaType,
      sha256,
      bytes,
      etag: created.etag,
    });
  };

  const retryUnknown = async () => {
    const current = staged.current;
    if (unknownStep === "create" && current) {
      const created = await create.retry();
      if (!created) return;
      await runFromPut({
        ...current,
        materialVersionId: created.data.materialVersionId,
        uploadUrl: created.data.uploadUrl,
        etag: created.etag,
      });
      return;
    }
    if (unknownStep === "put" && current) {
      const putResult = await put.retry();
      if (!putResult) return;
      staged.current = { ...current, etag: putResult.etag };
      await runComplete(current.materialVersionId, putResult.etag, current.sha256);
      return;
    }
    if (unknownStep === "complete") {
      const done = await complete.retry();
      if (done) onDone();
    }
  };

  const readyToSubmit =
    acceptable &&
    titleValue.trim().length > 0 &&
    basisValue.trim().length > 0 &&
    confirmedValue &&
    !sending &&
    unknownStep === null;

  return (
    <QueryScreen title="Tải học liệu" subtitle="Lớp Toán 8 · đại số" onBack={onBack} query={cls}>
      {(loaded) => {
        const ended = loaded.state === "ENDED";
        return (
          <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
            <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
              {ended ? <Notice tone="info" message="Lớp đã kết thúc. Không thể tải thêm học liệu mới." /> : null}

              {file ? (
                <PaperCard style={styles.fileCard}>
                  <View style={styles.fileRow}>
                    <View style={[styles.fileBadge, !acceptable && styles.fileBadgeError]}>
                      <Icon
                        name={acceptable ? "check_circle" : "error"}
                        color={acceptable ? colors.success : colors.danger}
                        size={18}
                      />
                    </View>
                    <View style={styles.fileBody}>
                      <Text style={styles.fileName} numberOfLines={2}>
                        {file.name}
                      </Text>
                      <Text style={styles.fileDetail}>{`${describeMaterialFile(file.name, file.mediaType, file.sizeBytes)} · Đổi tệp`}</Text>
                    </View>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel="Đổi tệp"
                      disabled={sending || unknownStep !== null}
                      onPress={() => void chooseFile()}
                      style={({ pressed }) => [styles.changeButton, pressed && styles.changePressed]}
                    >
                      <Text style={styles.changeText}>Đổi ›</Text>
                    </Pressable>
                  </View>
                  {!acceptable ? (
                    <Notice
                      tone="danger"
                      message="Chỉ nhận tệp PDF có văn bản hoặc DOCX, dung lượng tối đa 10 MiB."
                    />
                  ) : null}
                </PaperCard>
              ) : (
                <Notice
                  tone="info"
                  message="Chưa chọn tệp học liệu. Chọn PDF có văn bản hoặc DOCX, tối đa 10 MiB."
                  action={<Button singleLine variant="secondary" title="Chọn tệp ›" onPress={() => void chooseFile()} />}
                />
              )}

              <FormTextField
                control={form.control}
                name="title"
                label="Tên hiển thị"
                hint={`Tối đa ${TITLE_MAX} ký tự. Phụ huynh thấy tên này khi được cấp quyền. (${titleValue.length}/${TITLE_MAX})`}
                maxLength={TITLE_MAX}
                editable={!sending && unknownStep === null}
              />

              <FormTextField
                control={form.control}
                name="permissionBasis"
                label="Căn cứ được dùng tệp"
                hint={`Ví dụ: tự soạn, sách giáo khoa của học sinh, phụ huynh gửi. Tối đa ${BASIS_MAX} ký tự. (${basisValue.length}/${BASIS_MAX})`}
                multiline
                maxLength={BASIS_MAX}
                editable={!sending && unknownStep === null}
              />

              <Controller
                control={form.control}
                name="confirmed"
                render={({ field, fieldState }) => (
                  <Checkbox
                    label="Tôi xác nhận được phép dùng tệp này cho lớp và không đưa thông tin liên hệ cá nhân vào tệp."
                    checked={field.value === true}
                    disabled={sending || unknownStep !== null}
                    onToggle={() => field.onChange(field.value !== true)}
                    error={fieldState.error?.message}
                  />
                )}
              />

              {unknownStep !== null ? (
                <Notice
                  tone="warning"
                  title="Chưa rõ kết quả."
                  message="Yêu cầu có thể đã được ghi nhận. Thử lại sẽ không tạo bản trùng."
                  action={<Button singleLine title="Thử lại ›" busy={sending} onPress={() => void retryUnknown()} />}
                />
              ) : expired ? (
                <Notice
                  tone="danger"
                  title="Hết thời gian gửi tệp."
                  message="Tệp không gửi kịp trong thời gian cho phép. Bấm thử lại để gửi lại cùng tệp."
                  action={
                    <Button singleLine
                      title="Thử lại ›"
                      busy={sending}
                      onPress={form.handleSubmit((values) => void startUpload(values))}
                    />
                  }
                />
              ) : atLimit ? (
                <Notice
                  tone="warning"
                  title="Lớp đã có 20 học liệu đang dùng."
                  message="Thu hồi bớt học liệu không còn dùng rồi tải tệp mới."
                />
              ) : null}

              {readError ? <Notice tone="danger" message={readError} /> : null}
              {otherErrors.map((message) => (
                <Notice key={message} tone="danger" message={message} />
              ))}

              {unknownStep === null && !expired && !atLimit ? (
                <CommandStatus
                  command={complete.state !== "idle" ? complete : put.state !== "idle" ? put : create}
                  confirmedMessage="Đã tải học liệu lên hệ thống."
                />
              ) : null}
            </ScrollView>

            <StickyActionBar>
              <View style={styles.footerRow}>
                <View style={styles.cancelWrap}>
                  <Button singleLine variant="secondary" title="Hủy" disabled={sending} onPress={onBack} />
                </View>
                <View style={styles.submitWrap}>
                  <Button singleLine
                    title="Tải lên ›"
                    busy={sending}
                    disabled={ended || !readyToSubmit}
                    onPress={form.handleSubmit((values) => void startUpload(values))}
                  />
                </View>
              </View>
            </StickyActionBar>
          </KeyboardAvoidingView>
        );
      }}
    </QueryScreen>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  content: { gap: spacing.section, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  fileCard: { gap: spacing.sm },
  fileRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm },
  fileBadge: { width: 32, height: 32, borderRadius: radius.full, backgroundColor: colors.successSurface, alignItems: "center", justifyContent: "center" },
  fileBadgeError: { backgroundColor: colors.dangerSurface },
  fileBody: { flex: 1, gap: 2 },
  fileName: { ...typography.rowTitle, color: colors.text },
  fileDetail: { ...typography.meta, color: colors.textMuted },
  changeButton: { minHeight: minTouchSize, minWidth: minTouchSize, alignItems: "center", justifyContent: "center", paddingHorizontal: spacing.sm, borderRadius: radius.sm },
  changePressed: { backgroundColor: colors.surface },
  changeText: { ...typography.micro, color: colors.primary },
  footerRow: { flexDirection: "row", gap: spacing.sm },
  cancelWrap: { flexGrow: 1, flexBasis: 96 },
  submitWrap: { flexGrow: 2, flexBasis: 180 },
});
