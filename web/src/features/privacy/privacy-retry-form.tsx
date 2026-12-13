"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "@/shared/form/etag-command";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { RetryStoresActionInput, RetryStoresAnswer } from "./actions";
import { retryStoresSchema, type RetryStoresForm } from "./schemas";
import { privacyRequestStatusOf } from "./status";

type Props = {
  requestId: string;
  etag: string;
  action: (input: RetryStoresActionInput, idempotencyKey: string) => Promise<RetryStoresAnswer>;
};

/**
 * AD09 retryPrivacyStores form (UC16, INV-62): re-queues FAILED store tasks with reason and
 * If-Match; never marks completion while any store still fails or access remains.
 */
export function PrivacyRetryForm({ requestId, etag, action }: Props) {
  const form = useForm<RetryStoresForm>({
    resolver: zodResolver(retryStoresSchema),
    defaultValues: { reason: "" },
  });

  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["reason"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const clearReasonOnConfirm = useCallback(() => form.reset({ reason: "" }), [form]);
  useRefreshOnConfirm(command.result, clearReasonOnConfirm);

  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã đưa các kho lỗi vào hàng chờ thử lại (trạng thái: ${privacyRequestStatusOf(command.result.data.state).label}, phiên bản ${command.result.data.revision}).`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        markSubmitted(etag);
        command.submit({ requestId, etag, reason: values.reason });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Thử lại các kho xóa đang lỗi</h2>
        <p className="text-sm text-muted-foreground">
          Đưa các kho ở trạng thái Lỗi khi xóa (FAILED) vào hàng chờ xử lý lại. Quyền truy cập dữ liệu vẫn bị chặn cho tới khi toàn bộ kho hoàn tất.
        </p>
      </div>
      <TextareaField
        id="retry-reason"
        label="Lý do thử lại kho lỗi"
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
      <Button type="submit" disabled={busy} className="self-start">
        Thử lại các kho đang lỗi
      </Button>
    </form>
  );
}
