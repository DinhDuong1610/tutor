"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { RevokeAccessAnswer, RevokeAccessInput } from "./actions";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "./command-feedback";
import { makeRevokeAccessScreenSchema, type RevokeAccessScreen } from "./schemas";
import { shortCode } from "./status";

type Props = {
  grantId: string;
  /** ETag from getSupportGrant or approveSupportAccess; fallback manual input only when omitted. */
  initialEtag?: string | null;
  /** Refresh server view on confirm (true on SupportGrantView; false when embedded after approve). */
  refreshOnConfirm?: boolean;
  action: (input: RevokeAccessInput, idempotencyKey: string) => Promise<RevokeAccessAnswer>;
};

/**
 * AD07 revokeSupportAccess (DELETE /support/grants/{grantId}): revokes temporary access immediately at commit.
 */
export function GrantRevokeForm({ grantId, initialEtag = null, refreshOnConfirm = false, action }: Props) {
  const hasInitialEtag = Boolean(initialEtag && initialEtag.trim().length > 0);
  const schema = useMemo(() => makeRevokeAccessScreenSchema(hasInitialEtag), [hasInitialEtag]);
  const form = useForm<RevokeAccessScreen>({
    resolver: zodResolver(schema),
    defaultValues: { reason: "", etag: initialEtag ?? "" },
  });
  const [submittedEtag, setSubmittedEtag] = useState<string | null>(initialEtag);
  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["reason", "etag"]);
  const { locked, busy, markSubmitted } = useEtagLock(submittedEtag, command);
  useRefreshOnConfirm(refreshOnConfirm ? command.result : null);

  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const revoked = command.state === "confirmed" && command.result?.state === "confirmed";

  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã thu hồi quyền tạm (mã lệnh ${shortCode(command.result.data.operationId)}). Lần đọc tiếp theo sẽ bị chặn.`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        const effectiveEtag = (initialEtag ?? values.etag).trim();
        setSubmittedEtag(effectiveEtag);
        markSubmitted(effectiveEtag);
        command.submit({ grantId, etag: effectiveEtag, reason: values.reason });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Thu hồi quyền tạm</h2>
        <p className="text-sm text-muted-foreground">
          Thu hồi có hiệu lực ngay sau khi máy chủ xác nhận; mọi lần đọc bản gốc kế tiếp đều bị chặn.
        </p>
      </div>
      {!hasInitialEtag ? (
        <FormField
          id="grant-etag"
          label="ETag phiên bản quyền tạm (If-Match)"
          hint="Nhập ETag nhận được khi cấp quyền tạm (ví dụ: &quot;1&quot;)."
          error={form.formState.errors.etag?.message}
          {...form.register("etag")}
        />
      ) : null}
      <TextareaField
        id="revoke-reason"
        label="Lý do thu hồi"
        hint="1–500 ký tự. Được ghi vào nhật ký kiểm toán."
        rows={3}
        count={reasonValue.length}
        maxCount={500}
        error={form.formState.errors.reason?.message}
        {...form.register("reason")}
      />
      <CommandFeedback
        command={command}
        otherErrors={otherErrors}
        locked={locked}
        confirmedMessage={confirmedMessage}
      />
      <Button type="submit" variant="destructive" disabled={busy || revoked} className="self-start">
        Thu hồi quyền tạm
      </Button>
    </form>
  );
}
