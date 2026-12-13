"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import { useCallback } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "@/shared/form/etag-command";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { Notice } from "@/shared/ui/notice";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { HoldMinimalActionInput, HoldMinimalAnswer } from "./actions";
import { holdMinimalScreenSchema, type HoldMinimalScreenForm } from "./schemas";
import { defaultHoldReviewLocal, shortCode, vietnamDatetimeLocalToIso, type PrivacyRequestState } from "./status";

type Props = {
  requestId: string;
  etag: string;
  requestState: PrivacyRequestState;
  defaultReviewAtLocal: string;
  action: (input: HoldMinimalActionInput, idempotencyKey: string) => Promise<HoldMinimalAnswer>;
};

const QUICK_DAYS = [7, 14, 30] as const;

/**
 * AD09 holdMinimalPrivacyData form (UC16, BR08): places a minimal-scope hold with review date
 * <= 30 days and notifies the requester without restoring user access.
 */
export function PrivacyHoldForm({ requestId, etag, requestState, defaultReviewAtLocal, action }: Props) {
  const form = useForm<HoldMinimalScreenForm>({
    resolver: zodResolver(holdMinimalScreenSchema),
    defaultValues: {
      minimalScope: "",
      reason: "",
      reviewAtLocal: defaultReviewAtLocal,
    },
  });

  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["minimalScope", "reason"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const clearFieldsOnConfirm = useCallback(
    () =>
      form.reset({
        minimalScope: "",
        reason: "",
        reviewAtLocal: form.getValues("reviewAtLocal"),
      }),
    [form],
  );
  useRefreshOnConfirm(command.result, clearFieldsOnConfirm);

  const scopeValue = useWatch({ control: form.control, name: "minimalScope" }) ?? "";
  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const reviewLocalValue = useWatch({ control: form.control, name: "reviewAtLocal" }) ?? "";
  const reviewIsoPreview = vietnamDatetimeLocalToIso(reviewLocalValue);

  if (requestState === "CLOSED") {
    return (
      <Notice
        tone="info"
        message="Yêu cầu xóa dữ liệu đã đóng; không thể đặt thêm giữ tối thiểu mới."
      />
    );
  }

  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã ghi nhận giữ tối thiểu ${shortCode(command.result.data.id)}, thông báo lúc ${formatDateTime(command.result.data.notifiedAt)}, hạn rà lại ${formatDateTime(command.result.data.reviewAt)}. Quyền truy cập của người dùng vẫn bị chặn.`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        const reviewAt = vietnamDatetimeLocalToIso(values.reviewAtLocal);
        if (!reviewAt) return;
        markSubmitted(etag);
        command.submit({
          requestId,
          etag,
          minimalScope: values.minimalScope,
          reason: values.reason,
          reviewAt,
        });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Đặt giữ tối thiểu vì tranh chấp</h2>
        <p className="text-sm text-muted-foreground">
          Chỉ giữ phần dữ liệu tối thiểu có căn cứ (hạn rà lại tối đa 30 ngày) và thông báo cho người yêu cầu. Không khôi phục quyền truy cập của người dùng.
        </p>
      </div>

      <TextareaField
        id="hold-minimalScope"
        label="Phạm vi dữ liệu giữ tối thiểu"
        hint="1–1.000 ký tự. Nêu rõ phần bản ghi cần giữ lại để giải quyết tranh chấp."
        rows={3}
        count={scopeValue.length}
        maxCount={1000}
        error={form.formState.errors.minimalScope?.message}
        {...form.register("minimalScope")}
      />

      <TextareaField
        id="hold-reason"
        label="Lý do pháp lý / tranh chấp"
        hint="1–2.000 ký tự. Lưu vào nhật ký kiểm toán và thông báo cho người yêu cầu."
        rows={4}
        count={reasonValue.length}
        maxCount={2000}
        error={form.formState.errors.reason?.message}
        {...form.register("reason")}
      />

      <div className="flex flex-col gap-2">
        <FormField
          id="hold-reviewAtLocal"
          label="Ngày rà lại (giờ Việt Nam, tối đa 30 ngày)"
          type="datetime-local"
          hint={
            reviewIsoPreview
              ? `Hạn rà lại: ${formatDateTime(reviewIsoPreview)}.`
              : "Chọn thời điểm rà lại trong vòng 30 ngày tới."
          }
          error={form.formState.errors.reviewAtLocal?.message}
          {...form.register("reviewAtLocal")}
        />
        <div className="flex flex-wrap gap-2">
          {QUICK_DAYS.map((days) => (
            <Button
              key={days}
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                form.setValue("reviewAtLocal", defaultHoldReviewLocal(days), {
                  shouldValidate: true,
                  shouldDirty: true,
                })
              }
            >
              {`+${days} ngày`}
            </Button>
          ))}
        </div>
      </div>

      <CommandFeedback
        command={command}
        otherErrors={otherErrors}
        locked={locked}
        confirmedMessage={confirmedMessage}
      />

      <Button type="submit" disabled={busy} className="self-start">
        Đặt giữ tối thiểu và thông báo
      </Button>
    </form>
  );
}
