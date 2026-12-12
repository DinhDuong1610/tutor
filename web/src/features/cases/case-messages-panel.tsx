"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { useCallback } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { LoadResult } from "@/shared/api/result";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { cn } from "@/shared/lib/utils";
import { StateMessage } from "@/shared/ui/admin-page";
import { Button } from "@/shared/ui/button";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { AppendMessageAnswer, AppendMessageInput } from "./actions";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "./command-feedback";
import { appendMessageForm, type AppendMessageForm } from "./schemas";
import { caseDetailHref, messageAudienceOf, shortCode, type MessageAudience, type SupportMessage } from "./status";

type MessagesLoad = LoadResult<{ items: SupportMessage[]; nextCursor: string | null }>;

type Props = {
  caseId: string;
  etag: string;
  reporterId: string;
  grantCursor?: string;
  messagesResult: MessagesLoad;
  action: (input: AppendMessageInput, idempotencyKey: string) => Promise<AppendMessageAnswer>;
};

const AUDIENCE_OPTIONS: readonly { value: MessageAudience; label: string; hint: string }[] = [
  {
    value: "REPORTER_AND_SUPPORT",
    label: "Phản hồi cho người báo",
    hint: "Người gửi vụ việc sẽ đọc được nội dung này.",
  },
  {
    value: "INTERNAL_SUPPORT",
    label: "Ghi chú nội bộ (chỉ hỗ trợ)",
    hint: "Chỉ nhân sự hỗ trợ xem được; người gửi vụ việc không thấy ghi chú này.",
  },
];

/**
 * AD07 case thread (listCaseMessages + appendSupportMessage). Separates reporter-visible replies
 * from INTERNAL_SUPPORT notes and appends messages against the current case ETag.
 */
export function CaseMessagesPanel({ caseId, etag, reporterId, grantCursor, messagesResult, action }: Props) {
  const form = useForm<AppendMessageForm>({
    resolver: zodResolver(appendMessageForm),
    defaultValues: { text: "", audience: "REPORTER_AND_SUPPORT" },
  });
  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["text", "audience"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const resetAfterConfirm = useCallback(
    () => form.reset({ text: "", audience: form.getValues("audience") }),
    [form],
  );
  useRefreshOnConfirm(command.result, resetAfterConfirm);

  const textValue = useWatch({ control: form.control, name: "text" }) ?? "";
  const audienceValue = useWatch({ control: form.control, name: "audience" }) ?? "REPORTER_AND_SUPPORT";

  return (
    <section className="flex flex-col gap-4">
      <h2 className="text-lg font-semibold">Trao đổi và phản hồi</h2>
      {messagesResult.status !== "ok" ? (
        <StateMessage result={messagesResult} />
      ) : messagesResult.data.items.length === 0 ? (
        <Notice tone="info" message="Chưa có phản hồi nào trong vụ việc này." />
      ) : (
        <div className="flex flex-col gap-3">
          <ul className="flex flex-col gap-3">
            {messagesResult.data.items.map((message) => {
              const isReporter = message.authorId === reporterId;
              const audience = messageAudienceOf(message.audience);
              return (
                <li key={message.id} className="flex flex-col gap-2 rounded-lg border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium text-foreground">
                        {isReporter
                          ? `Người báo (${shortCode(message.authorId)})`
                          : `Hỗ trợ (${shortCode(message.authorId)})`}
                      </span>
                      <StatusLabel label={audience.label} tone={audience.tone} />
                    </div>
                    <span className="tabular-nums">{formatDateTime(message.createdAt)}</span>
                  </div>
                  <p className="break-words whitespace-pre-line">{message.text}</p>
                </li>
              );
            })}
          </ul>
          {messagesResult.data.nextCursor ? (
            <Link
              href={caseDetailHref(caseId, { msgCursor: messagesResult.data.nextCursor, grantCursor })}
              className="self-start rounded-md border px-4 py-2 text-sm font-medium text-primary"
            >
              Xem thêm phản hồi
            </Link>
          ) : null}
        </div>
      )}

      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          markSubmitted(etag);
          command.submit({ ...values, caseId, etag });
        })}
        className="flex flex-col gap-4 rounded-lg border bg-background p-4"
      >
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Phạm vi hiển thị</legend>
          <div className="grid gap-2 sm:grid-cols-2">
            {AUDIENCE_OPTIONS.map((option) => (
              <label
                key={option.value}
                className={cn(
                  "flex cursor-pointer items-start gap-2.5 rounded-md border p-3",
                  audienceValue === option.value && "border-2 border-primary bg-accent",
                )}
              >
                <input
                  type="radio"
                  value={option.value}
                  className="mt-1 size-4 accent-primary"
                  {...form.register("audience")}
                />
                <span className="flex flex-col">
                  <span className="text-sm font-medium">{option.label}</span>
                  <span className="text-sm text-muted-foreground">{option.hint}</span>
                </span>
              </label>
            ))}
          </div>
        </fieldset>

        <TextareaField
          id="support-message-text"
          label="Thêm phản hồi mới"
          hint={
            audienceValue === "INTERNAL_SUPPORT"
              ? "1–2.000 ký tự. Ghi chú nội bộ chỉ hiển thị cho nhân sự hỗ trợ; không nhập mật khẩu hoặc học liệu ngoài quyền."
              : "1–2.000 ký tự. Người gửi vụ việc có thể đọc phản hồi này; không nhập mật khẩu hoặc học liệu ngoài quyền."
          }
          count={textValue.length}
          maxCount={2000}
          error={form.formState.errors.text?.message}
          {...form.register("text")}
        />
        <CommandFeedback
          command={command}
          otherErrors={otherErrors}
          locked={locked}
          confirmedMessage={
            command.result?.state === "confirmed" && command.result.data.audience === "INTERNAL_SUPPORT"
              ? "Đã lưu ghi chú nội bộ vào vụ việc."
              : "Đã thêm phản hồi vào vụ việc."
          }
        />
        <Button type="submit" disabled={busy} className="self-start">
          Gửi phản hồi
        </Button>
      </form>
    </section>
  );
}
