"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import type { ApproveAccessAnswer, ApproveAccessInput, RevokeAccessAnswer, RevokeAccessInput } from "./actions";
import { CommandFeedback, useEtagLock } from "./command-feedback";
import { GrantRevokeForm } from "./grant-revoke-form";
import { makeApproveAccessScreenSchema, type ApproveAccessScreen } from "./schemas";
import {
  grantCapabilityLabel,
  grantStatusOf,
  shortCode,
  toVietnamDatetimeLocal,
  vietnamDatetimeLocalToIso,
} from "./status";

type Props = {
  grantRequestId: string;
  caseId: string;
  etag: string;
  requestedUntil: string;
  approveAction: (input: ApproveAccessInput, idempotencyKey: string) => Promise<ApproveAccessAnswer>;
  revokeAction: (input: RevokeAccessInput, idempotencyKey: string) => Promise<RevokeAccessAnswer>;
};

/**
 * Approves a pending SupportGrantRequest (CR-006: current source owner only, <= 24h, VIEW_ORIGINAL).
 * Stays mounted on confirmation so the caller can open readSupportOriginal or revoke immediately
 * using the ETag returned by the approval response.
 */
export function GrantApproveForm({ grantRequestId, caseId, etag, requestedUntil, approveAction, revokeAction }: Props) {
  const schema = useMemo(() => makeApproveAccessScreenSchema(requestedUntil), [requestedUntil]);
  const form = useForm<ApproveAccessScreen>({
    resolver: zodResolver(schema),
    defaultValues: { expiresAtLocal: toVietnamDatetimeLocal(requestedUntil) },
  });
  const command = useServerCommand(approveAction);
  const mappedResult = useMemo(() => {
    if (command.result?.state !== "failed" || !command.result.fields.expiresAt) {
      return command.result;
    }
    const { expiresAt, ...rest } = command.result.fields;
    return { ...command.result, fields: { expiresAtLocal: expiresAt, ...rest } };
  }, [command.result]);
  const otherErrors = useServerFieldErrors(mappedResult, form.setError, ["expiresAtLocal"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);

  const expiresLocalValue = useWatch({ control: form.control, name: "expiresAtLocal" }) ?? "";
  const expiresIsoPreview = vietnamDatetimeLocalToIso(expiresLocalValue);

  if (command.state === "confirmed" && command.result?.state === "confirmed") {
    const { grant, etag: grantEtag } = command.result.data;
    const status = grantStatusOf(grant);
    return (
      <div className="flex flex-col gap-4">
        <Notice
          tone="success"
          message={`Đã cấp quyền tạm ${shortCode(grant.id)} (${grantCapabilityLabel(grant.capability)}), hết hạn lúc ${formatDateTime(grant.expiresAt)}.`}
        />
        <section className="flex flex-col gap-3 rounded-lg border bg-background p-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="font-semibold">Quyền tạm đã cấp</h2>
            <StatusLabel label={status.label} tone={status.tone} />
          </div>
          <dl className="grid grid-cols-[12rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted-foreground">Mã quyền tạm</dt>
            <dd className="font-mono break-all">{grant.id}</dd>
            <dt className="text-muted-foreground">Phạm vi</dt>
            <dd>{grantCapabilityLabel(grant.capability)}</dd>
            <dt className="text-muted-foreground">Hiệu lực đến</dt>
            <dd className="tabular-nums">{formatDateTime(grant.expiresAt)}</dd>
            <dt className="text-muted-foreground">Phiên bản</dt>
            <dd>{grant.revision}</dd>
          </dl>
          <div className="flex flex-wrap gap-3">
            <a
              href={`/admin/support-grants/${grant.id}/original`}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Xem tài liệu gốc
            </a>
            <Link
              href={`/admin/support-grants/${grant.id}`}
              className="rounded-md border px-4 py-2 text-sm font-medium text-primary"
            >
              Mở trang quản lý quyền tạm
            </Link>
            <Link
              href={`/admin/cases/${caseId}`}
              className="rounded-md border px-4 py-2 text-sm font-medium text-foreground"
            >
              Về vụ việc
            </Link>
          </div>
        </section>
        <GrantRevokeForm grantId={grant.id} initialEtag={grantEtag} refreshOnConfirm={false} action={revokeAction} />
      </div>
    );
  }

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        const expiresAt = vietnamDatetimeLocalToIso(values.expiresAtLocal);
        if (!expiresAt) return;
        markSubmitted(etag);
        command.submit({ grantRequestId, etag, expiresAt });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Chấp thuận quyền tạm</h2>
        <p className="text-sm text-muted-foreground">
          Chỉ chủ sở hữu nguồn hiện tại mới được chấp thuận quyền xem tài liệu gốc; người hỗ trợ không thể tự cấp quyền cho chính mình.
        </p>
      </div>
      <FormField
        id="expiresAtLocal"
        label="Hiệu lực đến (giờ Việt Nam)"
        type="datetime-local"
        hint={
          expiresIsoPreview
            ? `Hết hạn lúc ${formatDateTime(expiresIsoPreview)} (tối đa tới ${formatDateTime(requestedUntil)}).`
            : `Không vượt quá ${formatDateTime(requestedUntil)} và tối đa 24 giờ.`
        }
        error={form.formState.errors.expiresAtLocal?.message}
        {...form.register("expiresAtLocal")}
      />
      <CommandFeedback command={command} otherErrors={otherErrors} locked={locked} confirmedMessage="" />
      <Button type="submit" disabled={busy} className="self-start">
        Chấp thuận quyền tạm
      </Button>
    </form>
  );
}
