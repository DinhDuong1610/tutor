"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import type { AssignCaseAnswer, AssignCaseInput } from "./actions";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "./command-feedback";
import { assignCaseForm, type AssignCaseForm } from "./schemas";
import { shortCode } from "./status";

type Props = {
  caseId: string;
  etag: string;
  action: (input: AssignCaseInput, idempotencyKey: string) => Promise<AssignCaseAnswer>;
};

/**
 * AD06/AD07 assignSupportCase: assigns or reassigns the case using an operator UUID.
 * OpenAPI does not yet expose an admin assignee directory, so the UUID is entered directly.
 */
export function CaseAssignmentForm({ caseId, etag, action }: Props) {
  const form = useForm<AssignCaseForm>({
    resolver: zodResolver(assignCaseForm),
    defaultValues: { assigneeId: "" },
  });
  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["assigneeId"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  useRefreshOnConfirm(command.result);

  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã phân công vụ việc ${shortCode(command.result.data.id)} (phiên bản ${command.result.data.revision}).`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        markSubmitted(etag);
        command.submit({ ...values, caseId, etag });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Phân công xử lý</h2>
        <p className="text-sm text-muted-foreground">
          Chỉ quản trị có quyền điều phối hỗ trợ (MANAGE_SUPPORT) mới được phân công vụ việc.
        </p>
      </div>
      <FormField
        id="assigneeId"
        label="Mã người xử lý (UUID)"
        hint="Nhập UUID tài khoản quản trị có quyền SUPPORT."
        placeholder="00000000-0000-0000-0000-000000000000"
        error={form.formState.errors.assigneeId?.message}
        {...form.register("assigneeId")}
      />
      <CommandFeedback command={command} otherErrors={otherErrors} locked={locked} confirmedMessage={confirmedMessage} />
      <Button type="submit" disabled={busy}>
        Phân công vụ việc
      </Button>
    </form>
  );
}
