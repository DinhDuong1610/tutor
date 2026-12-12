// GS07 Cấp quyền học liệu cho phụ huynh của lớp (UC10; FR-23; TX09). Thiết kế: docs/design/ui/screens/GS07.md & GS08.md
import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from "react-native";
import { combine } from "@/features/classes/api";
import { FormTextField } from "@/shared/form/FormTextField";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { Checkbox } from "@/shared/ui/Checkbox";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeader } from "@/shared/ui/SectionHeader";
import { StickyActionBar } from "@/shared/ui/StickyActionBar";
import { spacing } from "@/shared/ui/theme";
import { useGrantMaterial, useMaterialGrants, useMaterialVersion } from "../api";
import { materialSubtitle, type Grant, type GrantCapability, type MaterialVersion } from "../labels";
import { BASIS_MAX, materialGrantSchema, type MaterialGrantForm } from "../schemas";

type Props = {
  classId: string;
  materialVersionId: string;
  onBack: () => void;
  onDone: () => void;
};

const CAPABILITIES: readonly { capability: GrantCapability; label: string; hint: string }[] = [
  {
    capability: "READ_DERIVATIVE",
    label: "Đọc bài soạn công bố",
    hint: "Cần quyền này để dùng học liệu khi soạn và công bố bài cho phụ huynh xem.",
  },
  {
    capability: "VIEW_ORIGINAL",
    label: "Xem tệp gốc và đoạn nguồn",
    hint: "Cho phép phụ huynh mở xem tệp gốc qua ứng dụng, không tải về máy.",
  },
  {
    capability: "DOWNLOAD_ORIGINAL",
    label: "Tải tệp gốc về máy",
    hint: "Bản phụ huynh đã tải về máy trước khi thu hồi không xóa được.",
  },
];

export function MaterialGrantScreen({ classId, materialVersionId, onBack, onDone }: Props) {
  const versionQuery = useMaterialVersion(materialVersionId);
  const grantsQuery = useMaterialGrants(materialVersionId, versionQuery.data?.data.state === "READY");

  const isReady = versionQuery.data?.data.state === "READY";
  type CombinedGrantData = { revision: { data: MaterialVersion; etag: string }; grants: Grant[] };
  const combined = isReady
    ? combine<CombinedGrantData>(
        [versionQuery, grantsQuery],
        versionQuery.data && grantsQuery.data ? { revision: versionQuery.data, grants: grantsQuery.data } : undefined,
      )
    : combine<CombinedGrantData>(
        [versionQuery],
        versionQuery.data ? { revision: versionQuery.data, grants: [] } : undefined,
      );

  const version = versionQuery.data?.data;

  return (
    <QueryScreen
      title="Cấp quyền học liệu"
      subtitle={version ? materialSubtitle(version) : undefined}
      onBack={onBack}
      query={combined}
      placesStaleNotice
    >
      {(loaded, staleNotice) =>
        loaded.revision.data.state !== "READY" ? (
          <View style={styles.plain}>
            {staleNotice}
            <Notice
              tone="info"
              message="Chỉ cấp quyền được cho học liệu ở trạng thái Sẵn sàng."
              action={<Button variant="secondary" title="Quay lại" onPress={onBack} />}
            />
          </View>
        ) : (
          <GrantFormBody
            classId={classId}
            materialVersionId={materialVersionId}
            initialEtag={loaded.revision.etag}
            existingCapabilities={
              new Set(
                loaded.grants
                  .filter((g) => g.audience === "CLASS_MEMBERS")
                  .map((g) => g.capability),
              )
            }
            staleNotice={staleNotice}
            onReload={async () => {
              const v = await versionQuery.refetch();
              const g = await grantsQuery.refetch();
              return !v.isError && !g.isError;
            }}
            onBack={onBack}
            onDone={onDone}
          />
        )
      }
    </QueryScreen>
  );
}

function GrantFormBody({
  classId,
  materialVersionId,
  initialEtag,
  existingCapabilities,
  staleNotice,
  onReload,
  onBack,
  onDone,
}: {
  classId: string;
  materialVersionId: string;
  initialEtag: string;
  existingCapabilities: ReadonlySet<GrantCapability>;
  staleNotice: React.ReactNode;
  onReload: () => Promise<boolean>;
  onBack: () => void;
  onDone: () => void;
}) {
  const grant = useGrantMaterial(classId, materialVersionId);
  const [selected, setSelected] = useState<Set<GrantCapability>>(() => new Set());
  const [batchRemaining, setBatchRemaining] = useState<GrantCapability[]>([]);
  const [grantedInBatch, setGrantedInBatch] = useState<Set<GrantCapability>>(() => new Set());
  const [etagOverride, setEtagOverride] = useState<string | null>(null);
  const [submittedBasis, setSubmittedBasis] = useState("");
  const latestEtag = etagOverride ?? initialEtag;

  const form = useForm<MaterialGrantForm>({
    resolver: zodResolver(materialGrantSchema),
    defaultValues: { basis: "" },
  });

  const basisValue = useWatch({ control: form.control, name: "basis" }) ?? "";
  const otherErrors = useServerErrors(grant.error, form.setError, ["basis"]);
  const stale = grant.state === "failed" && grant.error?.kind === "stale";
  const busy = grant.state === "sending";
  const unknown = grant.state === "unknown";

  const alreadyHas = (cap: GrantCapability) => existingCapabilities.has(cap) || grantedInBatch.has(cap);

  const toggleCapability = (cap: GrantCapability) => {
    if (alreadyHas(cap) || busy || unknown || stale) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(cap)) next.delete(cap);
      else next.add(cap);
      return next;
    });
  };

  const runQueue = async (queue: GrantCapability[], basis: string, startEtag: string) => {
    let currentEtag = startEtag;
    let remaining = [...queue];
    while (remaining.length > 0) {
      const cap = remaining[0];
      const res = await grant.submit({
        etag: currentEtag,
        audience: "CLASS_MEMBERS",
        capability: cap,
        basis,
      });
      if (!res) {
        setBatchRemaining(remaining);
        return;
      }
      currentEtag = res.etag;
      setEtagOverride(res.etag);
      remaining = remaining.slice(1);
      setGrantedInBatch((prev) => new Set(prev).add(cap));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(cap);
        return next;
      });
    }
    setBatchRemaining([]);
    onDone();
  };

  const retryUnknown = async () => {
    const res = await grant.retry();
    if (!res) return;
    const finished = batchRemaining[0];
    setEtagOverride(res.etag);
    if (finished) {
      setGrantedInBatch((prev) => new Set(prev).add(finished));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(finished);
        return next;
      });
    }
    const rest = batchRemaining.slice(1);
    if (rest.length === 0) {
      setBatchRemaining([]);
      onDone();
      return;
    }
    await runQueue(rest, submittedBasis, res.etag);
  };

  const reload = async () => {
    if (!(await onReload())) return;
    setEtagOverride(null);
    grant.reset();
    setBatchRemaining([]);
  };

  const chosenToGrant = CAPABILITIES.map((c) => c.capability).filter((cap) => selected.has(cap) && !alreadyHas(cap));
  const canSubmit = chosenToGrant.length > 0 && basisValue.trim().length > 0 && !busy && !unknown && !stale;

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {staleNotice}
        <Notice
          tone="info"
          message="Chọn quyền cấp cho phụ huynh của lớp. Quyền đọc bài soạn công bố độc lập với quyền xem hoặc tải tệp gốc."
        />

        <SectionHeader title="Quyền cho phụ huynh của lớp" />
        <PaperCard style={styles.card}>
          {CAPABILITIES.map((item) => {
            const existing = alreadyHas(item.capability);
            const checked = existing || selected.has(item.capability);
            return (
              <Checkbox
                key={item.capability}
                label={existing ? `${item.label} (đã cấp)` : item.label}
                hint={item.hint}
                checked={checked}
                disabled={existing || busy || unknown || stale}
                onToggle={() => toggleCapability(item.capability)}
              />
            );
          })}
        </PaperCard>

        <FormTextField
          control={form.control}
          name="basis"
          label="Căn cứ cấp quyền"
          hint={`Ví dụ: tài liệu tự soạn cho lớp, phụ huynh đã đồng ý. Tối đa ${BASIS_MAX} ký tự. (${basisValue.length}/${BASIS_MAX})`}
          multiline
          maxLength={BASIS_MAX}
          editable={!busy && !unknown && !stale}
        />

        {otherErrors.map((message) => (
          <Notice key={message} tone="danger" message={message} />
        ))}

        {stale ? (
          <Notice
            tone="warning"
            message="Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới."
            action={<Button variant="secondary" title="Tải lại" onPress={() => void reload()} />}
          />
        ) : (
          <CommandStatus
            command={{ ...grant, retry: retryUnknown }}
            confirmedMessage="Đã cấp quyền cho phụ huynh của lớp."
          />
        )}
      </ScrollView>

      <StickyActionBar>
        <View style={styles.footerRow}>
          <View style={styles.cancelWrap}>
            <Button variant="secondary" title="Hủy" disabled={busy} onPress={onBack} />
          </View>
          <View style={styles.submitWrap}>
            <Button
              title="Cấp quyền ›"
              busy={busy}
              disabled={!canSubmit}
              onPress={form.handleSubmit((values) => {
                setSubmittedBasis(values.basis);
                void runQueue(chosenToGrant, values.basis, latestEtag);
              })}
            />
          </View>
        </View>
      </StickyActionBar>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, marginHorizontal: -spacing.md, marginBottom: -spacing.md },
  plain: { gap: spacing.md },
  content: { gap: spacing.md, paddingHorizontal: spacing.md, paddingBottom: spacing.lg },
  card: { gap: spacing.xs },
  footerRow: { flexDirection: "row", gap: spacing.sm },
  cancelWrap: { flexGrow: 1, flexBasis: 96 },
  submitWrap: { flexGrow: 2, flexBasis: 180 },
});
