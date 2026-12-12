"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { useCallback } from "react";
import { useForm, useWatch } from "react-hook-form";
import type { LoadResult } from "@/shared/api/result";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { StateMessage } from "@/shared/ui/admin-page";
import { Button } from "@/shared/ui/button";
import { Notice } from "@/shared/ui/notice";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { AppendMessageAnswer, AppendMessageInput } from "./actions";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "./command-feedback";
import { appendMessageForm, type AppendMessageForm } from "./schemas";
import { shortCode, type SupportMessage } from "./status";

type MessagesLoad = LoadResult<{ items: SupportMessage[]; nextCursor: string | null }>;

type Props = {
  caseId: string;
  etag: string;
  reporterId: string;
  messagesResult: MessagesLoad;
  action: (input: AppendMessageInput, idempotencyKey: string) => Promise<AppendMessageAnswer>;
};

/**
 * AD07 case thread (listCaseMessages + appendSupportMessage). Appends messages against the
 * current case ETag without changing the case state silently.
 */
export function CaseMessagesPanel({ caseId, etag, reporterId, messagesResult, action }: Props) {
  const form = useForm<AppendMessageForm>({
    resolver: zodResolver(appendMessageForm),
    defaultValues: { text: "" },
  });
  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["text"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const resetAfterConfirm = useCallback(() => form.reset({ text: "" }), [form]);
  useRefreshOnConfirm(command.result, resetAfterConfirm);

  const textValue = useWatch({ control: form.control, name: "text" }) ?? "";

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
              return (
                <li key={message.id} className="flex flex-col gap-1.5 rounded-lg border bg-background p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {isReporter ? `Người báo (${shortCode(message.authorId)})` : `Hỗ trợ (${shortCode(message.authorId)})`}
                    </span>
                    <span className="tabular-nums">{formatDateTime(message.createdAt)}</span>
                  </div>
                  <p className="break-words whitespace-pre-line">{message.text}</p>
                </li>
              );
            })}
          </ul>
          {messagesResult.data.nextCursor ? (
            <Link
              href={`/admin/cases/${caseId}?msgCursor=${encodeURIComponent(messagesResult.data.nextCursor)}`}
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
        <TextareaField
          id="support-message-text"
          label="Thêm phản hồi mới"
          hint="1–2.000 ký tự. Người gửi vụ việc có thể đọc phản hồi này; không nhập mật khẩu hoặc học liệu ngoài quyền."
          count={textValue.length}
          maxCount={2000}
          error={form.formState.errors.text?.message}
          {...form.register("text")}
        />
        <CommandFeedback
          command={command}
          otherErrors={otherErrors}
          locked={locked}
          confirmedMessage="Đã thêm phản hồi vào vụ việc."
        />
        <Button type="submit" disabled={busy} className="self-start">
          Gửi phản hồi
        </Button>
      </form>
    </section>
  );
}
