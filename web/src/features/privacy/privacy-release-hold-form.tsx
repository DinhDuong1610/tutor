"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useCallback, useEffect, useRef, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "@/shared/form/etag-command";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { ReleaseHoldActionInput, ReleaseHoldAnswer } from "./actions";
import { releaseHoldSchema, type ReleaseHoldForm } from "./schemas";
import { shortCode } from "./status";

type Props = {
  requestId: string;
  holdId: string;
  etag: string;
  action: (input: ReleaseHoldActionInput, idempotencyKey: string) => Promise<ReleaseHoldAnswer>;
};

/**
 * AD09 releaseMinimalPrivacyHold inline form (UC16, FK-15): opened via "Giải phóng" for PRIVACY
 * operators; requires reason, sends Idempotency-Key and If-Match, and uses standard 409/412 feedback.
 */
export function PrivacyReleaseHoldForm({ requestId, holdId, etag, action }: Props) {
  const [open, setOpen] = useState(false);
  const reasonRef = useRef<HTMLTextAreaElement | null>(null);

  const form = useForm<ReleaseHoldForm>({
    resolver: zodResolver(releaseHoldSchema),
    defaultValues: { reason: "" },
  });

  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["reason"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const clearReasonOnConfirm = useCallback(() => form.reset({ reason: "" }), [form]);
  useRefreshOnConfirm(command.result, clearReasonOnConfirm);

  const { ref: registerReasonRef, ...reasonField } = form.register("reason");
  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const released = command.result?.state === "confirmed";
  const canClose = command.state !== "sending" && command.state !== "unknown";

  useEffect(() => {
    if (open) {
      reasonRef.current?.focus();
    }
  }, [open]);

  if (!open) {
    return (
      <div className="pt-1">
        <Button
          type="button"
          variant="outline"
          size="sm"
          aria-describedby={`hold-id-${holdId}`}
          onClick={() => setOpen(true)}
        >
          Giải phóng
        </Button>
      </div>
    );
  }

  const holdCode = shortCode(holdId);
  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã giải phóng giữ tối thiểu ${holdCode}${command.result.data.releasedAt ? ` lúc ${formatDateTime(command.result.data.releasedAt)}` : ""}. Quá trình xóa phần dữ liệu được giữ sẽ tiếp tục.`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        markSubmitted(etag);
        command.submit({ requestId, holdId, etag, reason: values.reason });
      })}
      className="mt-1 flex flex-col gap-3 rounded-md border bg-muted p-3"
    >
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold">{`Giải phóng giữ tối thiểu ${holdCode}`}</h3>
        <p className="text-sm text-muted-foreground">
          Sau khi giải phóng, quá trình xóa phần dữ liệu đang giữ sẽ tiếp tục và hệ thống sẽ thông báo cho người yêu cầu.
        </p>
      </div>

      <TextareaField
        id={`release-reason-${holdId}`}
        label="Lý do giải phóng giữ tối thiểu"
        hint="1–2.000 ký tự. Được ghi vào nhật ký kiểm toán và thông báo cho người yêu cầu."
        rows={3}
        count={reasonValue.length}
        maxCount={2000}
        error={form.formState.errors.reason?.message}
        {...reasonField}
        ref={(el) => {
          registerReasonRef(el);
          reasonRef.current = el;
        }}
      />

      <CommandFeedback
        command={command}
        otherErrors={otherErrors}
        locked={locked}
        confirmedMessage={confirmedMessage}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" variant="destructive" size="sm" disabled={busy || released}>
          Giải phóng giữ tối thiểu
        </Button>
        {!released ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!canClose}
            onClick={() => setOpen(false)}
          >
            Hủy
          </Button>
        ) : null}
      </div>
    </form>
  );
}
