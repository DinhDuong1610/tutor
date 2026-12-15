"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { CommandStatus } from "@/shared/ui/command-status";
import { FormField } from "@/shared/ui/form-field";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import { cn } from "@/shared/lib/utils";
import type { DecisionAnswer, DecisionInput } from "./actions";
import { CONTACT_CHECK, decisionScreen, toDecision, type DecisionForm, type DecisionScreen } from "./schemas";
import {
  RESULTS,
  VERIFICATION_KINDS,
  criminalRecordExpiryText,
  normalizeVerifiedKinds,
  recordedLine,
  verificationKindLabel,
  type VerificationKind,
} from "./status";

type Props = {
  verificationId: string;
  profileVersionId: string;
  /** The ETag of the record on screen: If-Match of the decision (INV-23). */
  etag: string;
  /** The scope the tutor asked for, as the frame fills "Phạm vi đã kiểm" in. */
  scope: string;
  action: (input: DecisionInput, idempotencyKey: string) => Promise<DecisionAnswer>;
};

const STALE = "Dữ liệu đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới; phần bạn đã nhập hợp lệ được giữ lại.";

/**
 * AD04 "Kết quả": one result, the scope checked and the reason, sent once with one key. After a 412 or a
 * superseded version (409) the form stays locked until the page brings a new revision: what was typed is
 * kept, and nothing is sent again against the old ETag.
 */
export function DecisionForm({ verificationId, profileVersionId, etag, scope, action }: Props) {
  const router = useRouter();
  const form = useForm<DecisionScreen>({
    resolver: zodResolver(decisionScreen),
    defaultValues: {
      result: undefined,
      scope,
      reason: "",
      descriptionChecked: false,
      verifiedKinds: [],
      criminalRecordIssuedOn: "",
    },
  });
  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, [
    "result",
    "scope",
    "reason",
    "verifiedKinds",
    "criminalRecordIssuedOn",
  ]);
  // The ETag the last decision was sent against: a refusal about it locks the form until the reload brings
  // another one. A reload that fails leaves the same ETag on screen, so the form stays locked.
  const [sentEtag, setSentEtag] = useState<string | null>(null);
  // The result of the last submit: a retry resends that input even if the radio changed meanwhile, so the
  // recorded line names what was sent, not what the form shows now (Codex, #291).
  const [sentResult, setSentResult] = useState<DecisionForm["result"] | null>(null);
  const failed = command.state === "failed" && command.result?.state === "failed" ? command.result : null;
  const refused = failed && (failed.kind === "stale" || failed.code === "VERIFICATION_SUPERSEDED") ? failed : null;
  const locked = refused !== null && sentEtag === etag;
  const result = useWatch({ control: form.control, name: "result" });
  const verifiedKinds = useWatch({ control: form.control, name: "verifiedKinds" });
  const criminalRecordIssuedOn = useWatch({ control: form.control, name: "criminalRecordIssuedOn" });
  const selectedKinds = normalizeVerifiedKinds(verifiedKinds);
  const hasCriminalRecord = result === "VERIFIED" && selectedKinds.includes("CRIMINAL_RECORD");
  const criminalRecordExpiry = criminalRecordExpiryText(criminalRecordIssuedOn);

  useEffect(() => {
    if (result !== "VERIFIED") {
      form.clearErrors(["verifiedKinds", "criminalRecordIssuedOn"]);
    } else if (!hasCriminalRecord) {
      form.clearErrors("criminalRecordIssuedOn");
    }
  }, [result, hasCriminalRecord, form]);

  function toggleKind(kind: VerificationKind) {
    const next = new Set(selectedKinds);
    if (next.has(kind)) {
      next.delete(kind);
    } else {
      next.add(kind);
    }
    form.setValue("verifiedKinds", normalizeVerifiedKinds(Array.from(next)), {
      shouldDirty: true,
      shouldValidate: form.formState.isSubmitted,
    });
  }

  if (command.state === "confirmed" && command.result?.state === "confirmed" && sentResult !== null) {
    const confirmedKinds = normalizeVerifiedKinds(command.result.data.verifiedKinds);
    return (
      <div className="flex flex-col gap-4">
        <Notice tone="success" message={recordedLine(sentResult, command.result.data.scope)} />
        {confirmedKinds.length > 0 ? (
          <section aria-label="Loại xác minh đã ghi" className="flex flex-col gap-2 rounded-lg border bg-background p-4">
            <h2 className="text-sm font-semibold">Đã kiểm</h2>
            <ul className="flex flex-wrap gap-2">
              {confirmedKinds.map((kind) => (
                <li key={kind}>
                  <StatusLabel label={verificationKindLabel(kind)} tone="success" />
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <Link href="/admin/verifications" className="self-start rounded-md border px-4 py-2 font-medium text-primary">
          Về hàng chờ
        </Link>
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((screenValues) => {
        const values = toDecision(screenValues);
        setSentEtag(etag);
        setSentResult(values.result);
        command.submit({ ...values, verificationId, profileVersionId, etag });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <h2 className="sr-only">Ghi kết quả thẩm định</h2>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 font-semibold">Kết quả</legend>
        {RESULTS.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-md border p-3",
              result === option.value && "border-2 border-primary bg-accent",
            )}
          >
            <input type="radio" value={option.value} className="mt-1 size-4 accent-primary" {...form.register("result")} />
            <span className="flex flex-col">
              <span className="font-medium">{option.label}</span>
              <span className="text-sm text-muted-foreground">{option.hint}</span>
            </span>
          </label>
        ))}
        {form.formState.errors.result ? (
          <p role="alert" className="text-sm text-destructive">
            Lỗi: {form.formState.errors.result.message}
          </p>
        ) : null}
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label className="flex cursor-pointer items-start gap-3">
          <input
            type="checkbox"
            className="mt-1 size-4 accent-primary"
            aria-invalid={form.formState.errors.descriptionChecked ? true : undefined}
            aria-describedby={form.formState.errors.descriptionChecked ? "contact-error" : undefined}
            {...form.register("descriptionChecked")}
          />
          <span>{CONTACT_CHECK}</span>
        </label>
        {form.formState.errors.descriptionChecked ? (
          <p id="contact-error" role="alert" className="text-sm text-destructive">
            Lỗi: {form.formState.errors.descriptionChecked.message}
          </p>
        ) : null}
      </div>
      <FormField
        id="scope"
        label="Phạm vi đã kiểm"
        hint="1–200 ký tự. Ghi đúng phạm vi đã kiểm, không dùng từ “đảm bảo”."
        error={form.formState.errors.scope?.message}
        {...form.register("scope")}
      />
      {result === "VERIFIED" ? (
        <div className="flex flex-col gap-4">
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-semibold">Đã kiểm (chọn khi xác minh)</legend>
            {VERIFICATION_KINDS.map((option) => (
              <label key={option.value} className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  value={option.value}
                  checked={selectedKinds.includes(option.value)}
                  onChange={() => toggleKind(option.value)}
                  className="size-4 accent-primary"
                />
                <span>{option.label}</span>
              </label>
            ))}
            {form.formState.errors.verifiedKinds ? (
              <p role="alert" className="text-sm text-destructive">
                Lỗi: {form.formState.errors.verifiedKinds.message}
              </p>
            ) : null}
          </fieldset>
          {hasCriminalRecord ? (
            <>
              <FormField
                id="criminalRecordIssuedOn"
                label="Ngày cấp phiếu lý lịch tư pháp"
                type="date"
                hint={
                  criminalRecordExpiry
                    ? `Bắt buộc khi chọn Lý lịch tư pháp. Phiếu có giá trị 12 tháng từ ngày cấp (đến ${criminalRecordExpiry}).`
                    : "Bắt buộc khi chọn Lý lịch tư pháp. Phiếu có giá trị 12 tháng từ ngày cấp."
                }
                error={form.formState.errors.criminalRecordIssuedOn?.message}
                {...form.register("criminalRecordIssuedOn")}
              />
              <Notice
                tone="info"
                title="Không lưu bản phiếu"
                message="Hệ thống chỉ ghi đã xác minh và ngày cấp. Bản phiếu không được tải lên hay lưu lại."
              />
            </>
          ) : null}
        </div>
      ) : null}
      <ReasonField
        error={form.formState.errors.reason?.message}
        // Read by the tutor word for word on NEEDS_INFO and REJECTED (#129; Đính, #68, 30/11/2026).
        tutorReads={result === "NEEDS_INFO" || result === "REJECTED"}
        {...form.register("reason")}
      />
      {otherErrors.map((message) => (
        <Notice key={message} tone="danger" message={message} />
      ))}
      {locked && refused.kind === "stale" ? (
        <Notice
          tone="warning"
          message={STALE}
          action={
            <Button type="button" variant="outline" className="self-start" onClick={() => router.refresh()}>
              Tải lại
            </Button>
          }
        />
      ) : locked ? (
        <Notice
          tone="warning"
          message={refused.title}
          action={
            <Button type="button" variant="outline" className="self-start" onClick={() => router.refresh()}>
              Tải lại
            </Button>
          }
        />
      ) : (
        <CommandStatus command={command} confirmedMessage="" />
      )}
      <Button type="submit" disabled={command.state === "sending" || command.state === "unknown" || locked}>
        Ghi kết quả
      </Button>
    </form>
  );
}

function ReasonField({
  error,
  tutorReads,
  ...textarea
}: { error?: string; tutorReads: boolean } & React.ComponentProps<"textarea">) {
  const hint = "reason-hint";
  const describedBy = [error ? "reason-error" : null, hint].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor="reason" className="text-sm font-semibold">
        Lý do
      </label>
      <textarea
        id="reason"
        rows={4}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className="w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive"
        {...textarea}
      />
      {error ? (
        <p id="reason-error" role="alert" className="text-sm text-destructive">
          Lỗi: {error}
        </p>
      ) : null}
      <p id={hint} className="text-sm text-muted-foreground">
        1–2.000 ký tự. Được lưu cùng người, thời điểm và phiên bản.
        {tutorReads ? " Gia sư sẽ đọc nguyên văn lý do này. Không ghi ghi chú nội bộ." : null}
      </p>
    </div>
  );
}
