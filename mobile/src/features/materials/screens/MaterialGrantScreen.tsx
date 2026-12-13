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
import {
  materialSubtitle,
  type Grant,
  type GrantAudience,
  type GrantCapability,
  type MaterialVersion,
} from "../labels";
import { BASIS_MAX, materialGrantSchema, type MaterialGrantForm } from "../schemas";

type Props = {
  classId: string;
  materialVersionId: string;
  onBack: () => void;
  onDone: () => void;
};

type GrantOptionKey = `${GrantAudience}:${GrantCapability}`;
type GrantOption = {
  key: GrantOptionKey;
  audience: GrantAudience;
  capability: GrantCapability;
  label: string;
  hint: string;
};

const PARENT_GRANT_OPTIONS: readonly GrantOption[] = [
  {
    key: "CLASS_MEMBERS:READ_DERIVATIVE",
    audience: "CLASS_MEMBERS",
    capability: "READ_DERIVATIVE",
    label: "Đọc bài soạn công bố",
    hint: "Cần quyền này để dùng học liệu khi soạn và công bố bài cho phụ huynh xem.",
  },
];

const AI_GRANT_OPTIONS: readonly GrantOption[] = [
  {
    key: "OWNER:USE_AI",
    audience: "OWNER",
    capability: "USE_AI",
    label: "Dùng cho AI (người tải nguồn)",
    hint: "Bật quyền dùng học liệu này để AI tạo bản nháp khi gia sư tự tải.",
  },
  {
    key: "CLASS_TUTOR:USE_AI",
    audience: "CLASS_TUTOR",
    capability: "USE_AI",
    label: "Dùng cho AI (gia sư của lớp)",
    hint: "Bật quyền dùng học liệu này cho gia sư của lớp khi phụ huynh là người tải.",
  },
];

const ALL_GRANT_OPTIONS: readonly GrantOption[] = [...PARENT_GRANT_OPTIONS, ...AI_GRANT_OPTIONS];

const optionKey = (audience: GrantAudience, capability: GrantCapability): GrantOptionKey =>
  `${audience}:${capability}`;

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
            existingKeys={
              new Set(
                loaded.grants.map((g) => optionKey(g.audience, g.capability)),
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
  existingKeys,
  staleNotice,
  onReload,
  onBack,
  onDone,
}: {
  classId: string;
  materialVersionId: string;
  initialEtag: string;
  existingKeys: ReadonlySet<GrantOptionKey>;
  staleNotice: React.ReactNode;
  onReload: () => Promise<boolean>;
  onBack: () => void;
  onDone: () => void;
}) {
  const grant = useGrantMaterial(classId, materialVersionId);
  const [selected, setSelected] = useState<Set<GrantOptionKey>>(() => new Set());
  const [batchRemaining, setBatchRemaining] = useState<GrantOption[]>([]);
  const [grantedInBatch, setGrantedInBatch] = useState<Set<GrantOptionKey>>(() => new Set());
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

  const alreadyHas = (key: GrantOptionKey) => existingKeys.has(key) || grantedInBatch.has(key);

  const toggleOption = (key: GrantOptionKey) => {
    if (alreadyHas(key) || busy || unknown || stale) return;
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const runQueue = async (queue: GrantOption[], basis: string, startEtag: string) => {
    let currentEtag = startEtag;
    let remaining = [...queue];
    while (remaining.length > 0) {
      const item = remaining[0];
      const res = await grant.submit({
        etag: currentEtag,
        audience: item.audience,
        capability: item.capability,
        basis,
      });
      if (!res) {
        setBatchRemaining(remaining);
        return;
      }
      currentEtag = res.etag;
      setEtagOverride(res.etag);
      remaining = remaining.slice(1);
      setGrantedInBatch((prev) => new Set(prev).add(item.key));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(item.key);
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
      setGrantedInBatch((prev) => new Set(prev).add(finished.key));
      setSelected((prev) => {
        const next = new Set(prev);
        next.delete(finished.key);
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

  const chosenToGrant = ALL_GRANT_OPTIONS.filter((opt) => selected.has(opt.key) && !alreadyHas(opt.key));
  const canSubmit = chosenToGrant.length > 0 && basisValue.trim().length > 0 && !busy && !unknown && !stale;

  const renderOptions = (options: readonly GrantOption[]) =>
    options.map((item) => {
      const existing = alreadyHas(item.key);
      const checked = existing || selected.has(item.key);
      return (
        <Checkbox
          key={item.key}
          label={existing ? `${item.label} (đã cấp)` : item.label}
          hint={item.hint}
          checked={checked}
          disabled={existing || busy || unknown || stale}
          onToggle={() => toggleOption(item.key)}
        />
      );
    });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : "height"} style={styles.fill}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {staleNotice}
        <Notice
          tone="info"
          message="Quyền đọc bài soạn công bố chỉ cấp cho phụ huynh của lớp. Quyền dùng cho AI cần bật riêng cho người tải hoặc gia sư của lớp trước khi tạo nháp bằng AI."
        />

        <SectionHeader title="Quyền cho phụ huynh của lớp" />
        <PaperCard style={styles.card}>{renderOptions(PARENT_GRANT_OPTIONS)}</PaperCard>

        <SectionHeader title="Quyền dùng cho AI" />
        <PaperCard style={styles.card}>{renderOptions(AI_GRANT_OPTIONS)}</PaperCard>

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
            confirmedMessage="Đã cấp quyền sử dụng học liệu."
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
