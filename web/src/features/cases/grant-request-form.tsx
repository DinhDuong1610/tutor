"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { RequestAccessAnswer, RequestAccessInput } from "./actions";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "./command-feedback";
import { requestAccessScreen, type RequestAccessScreen } from "./schemas";
import {
  defaultGrantUntilLocal,
  grantRequestStatusOf,
  shortCode,
  vietnamDatetimeLocalToIso,
  type CaseState,
  type SupportGrantRequest,
} from "./status";

type Props = {
  caseId: string;
  etag: string;
  caseState: CaseState;
  defaultRequestedUntilLocal?: string;
  action: (input: RequestAccessInput, idempotencyKey: string) => Promise<RequestAccessAnswer>;
};

const QUICK_HOURS = [1, 4, 12, 24] as const;

/**
 * AD07 requestSupportAccess: requests temporary VIEW_ORIGINAL access (<= 24h) for a specific
 * material version within this support case (INV-04, CR-006).
 */
export function GrantRequestForm({ caseId, etag, caseState, defaultRequestedUntilLocal = "", action }: Props) {
  const form = useForm<RequestAccessScreen>({
    resolver: zodResolver(requestAccessScreen),
    defaultValues: {
      materialVersionId: "",
      purpose: "",
      requestedUntilLocal: defaultRequestedUntilLocal,
    },
  });
  const [createdRequests, setCreatedRequests] = useState<SupportGrantRequest[]>([]);

  const trackedAction = useCallback(
    async (input: RequestAccessInput, idempotencyKey: string) => {
      const answer = await action(input, idempotencyKey);
      if (answer.state === "confirmed") {
        const created = answer.data;
        setCreatedRequests((prev) => (prev.some((item) => item.id === created.id) ? prev : [created, ...prev]));
      }
      return answer;
    },
    [action],
  );

  const command = useServerCommand(trackedAction);
  const mappedResult = useMemo(() => {
    if (command.result?.state !== "failed" || !command.result.fields.requestedUntil) {
      return command.result;
    }
    const { requestedUntil, ...rest } = command.result.fields;
    return { ...command.result, fields: { requestedUntilLocal: requestedUntil, ...rest } };
  }, [command.result]);
  const otherErrors = useServerFieldErrors(mappedResult, form.setError, [
    "materialVersionId",
    "purpose",
    "requestedUntilLocal",
  ]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  useRefreshOnConfirm(command.result);

  const purposeValue = useWatch({ control: form.control, name: "purpose" }) ?? "";
  const untilValue = useWatch({ control: form.control, name: "requestedUntilLocal" }) ?? "";
  const untilIsoPreview = vietnamDatetimeLocalToIso(untilValue);
  const activeCase = caseState === "IN_PROGRESS" || caseState === "WAITING_INFO";

  return (
    <div className="flex flex-col gap-4">
      <Notice
        tone="info"
        message="Quản trị không mặc định đọc học liệu riêng. Chỉ xin quyền xem tài liệu gốc tối đa 24 giờ khi cần thiết cho vụ việc; chủ sở hữu nguồn phải chấp thuận trước khi xem được tài liệu."
      />
      {!activeCase ? (
        <Notice
          tone="warning"
          message="Vụ việc chỉ dùng quyền tạm đọc học liệu khi đang ở trạng thái Đang xử lý hoặc Chờ bổ sung."
        />
      ) : null}
      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          const requestedUntil = vietnamDatetimeLocalToIso(values.requestedUntilLocal);
          if (!requestedUntil) return;
          markSubmitted(etag);
          command.submit({
            caseId,
            etag,
            materialVersionId: values.materialVersionId,
            purpose: values.purpose,
            requestedUntil,
          });
        })}
        className="flex flex-col gap-4 rounded-lg border bg-background p-4"
      >
        <div className="flex flex-col gap-1">
          <h3 className="font-semibold">Xin cấp quyền tạm đọc học liệu</h3>
          <p className="text-sm text-muted-foreground">
            Phạm vi yêu cầu cố định:{" "}
            <span className="font-medium text-foreground">
              Xem tài liệu gốc (tối đa 24 giờ, chỉ xem bản gốc, không tải hàng loạt, không AI, không đáp án)
            </span>
            .
          </p>
        </div>
        <FormField
          id="materialVersionId"
          label="Mã phiên bản học liệu (UUID)"
          hint="Nhập đúng UUID phiên bản học liệu liên quan tới vụ việc."
          placeholder="00000000-0000-0000-0000-000000000000"
          error={form.formState.errors.materialVersionId?.message}
          {...form.register("materialVersionId")}
        />
        <TextareaField
          id="grant-purpose"
          label="Mục đích xin quyền"
          hint="1–500 ký tự. Chủ sở hữu nguồn sẽ đọc mục đích này trước khi quyết định."
          rows={3}
          count={purposeValue.length}
          maxCount={500}
          error={form.formState.errors.purpose?.message}
          {...form.register("purpose")}
        />
        <div className="flex flex-col gap-2">
          <FormField
            id="requestedUntilLocal"
            label="Thời hạn yêu cầu (giờ Việt Nam, tối đa 24 giờ)"
            type="datetime-local"
            hint={
              untilIsoPreview
                ? `Hết hạn lúc ${formatDateTime(untilIsoPreview)}.`
                : "Chọn thời điểm trong vòng 24 giờ tới."
            }
            error={form.formState.errors.requestedUntilLocal?.message}
            {...form.register("requestedUntilLocal")}
          />
          <div className="flex flex-wrap gap-2">
            {QUICK_HOURS.map((hours) => (
              <Button
                key={hours}
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  form.setValue("requestedUntilLocal", defaultGrantUntilLocal(hours), {
                    shouldValidate: true,
                    shouldDirty: true,
                  })
                }
              >
                {`+${hours} giờ`}
              </Button>
            ))}
          </div>
        </div>
        <CommandFeedback
          command={command}
          otherErrors={otherErrors}
          locked={locked}
          confirmedMessage={
            command.result?.state === "confirmed"
              ? `Đã gửi yêu cầu quyền tạm ${shortCode(command.result.data.id)}. Chưa đọc được nội dung cho tới khi chủ sở hữu nguồn chấp thuận.`
              : ""
          }
        />
        <Button type="submit" disabled={busy} className="self-start">
          Gửi yêu cầu quyền tạm
        </Button>
      </form>

      {createdRequests.length > 0 ? (
        <section className="flex flex-col gap-2 rounded-lg border bg-background p-4">
          <h3 className="font-semibold">Yêu cầu vừa tạo trong phiên làm việc</h3>
          <ul className="flex flex-col gap-2">
            {createdRequests.map((req) => {
              const status = grantRequestStatusOf(req.state);
              return (
                <li key={req.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-sm">{shortCode(req.id)}</span>
                    <StatusLabel label={status.label} tone={status.tone} />
                    <span className="text-sm text-muted-foreground">{`Hạn xin: ${formatDateTime(req.requestedUntil)}`}</span>
                  </div>
                  <Link
                    href={`/admin/support-grants/requests/${req.id}`}
                    className="font-medium text-primary underline-offset-4 hover:underline"
                  >
                    Mở yêu cầu quyền tạm
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
