"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import type { LoadResult } from "@/shared/api/result";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { EmptyState, StateMessage } from "@/shared/ui/admin-page";
import { Button } from "@/shared/ui/button";
import { SelectField } from "@/shared/ui/select-field";
import type { AssignCaseAnswer, AssignCaseInput } from "./actions";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "./command-feedback";
import { assignCaseForm, type AssignCaseForm } from "./schemas";
import { shortCode, type SupportStaff } from "./status";

type Props = {
  caseId: string;
  etag: string;
  currentAssigneeId: string | null;
  currentAccountId: string;
  staffResult: LoadResult<SupportStaff[]>;
  action: (input: AssignCaseInput, idempotencyKey: string) => Promise<AssignCaseAnswer>;
};

/**
 * AD06/AD07 assignSupportCase: assigns or reassigns the case from listSupportStaff (MANAGE_SUPPORT).
 * Supports one-click self-assignment when the manager also holds SUPPORT in the directory.
 */
export function CaseAssignmentForm({
  caseId,
  etag,
  currentAssigneeId,
  currentAccountId,
  staffResult,
  action,
}: Props) {
  const staff = staffResult.status === "ok" ? staffResult.data : [];
  const defaultAssignee =
    currentAssigneeId && staff.some((member) => member.accountId === currentAssigneeId) ? currentAssigneeId : "";

  const form = useForm<AssignCaseForm>({
    resolver: zodResolver(assignCaseForm),
    defaultValues: { assigneeId: defaultAssignee },
  });

  useEffect(() => {
    form.reset({ assigneeId: defaultAssignee });
  }, [defaultAssignee, form]);

  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["assigneeId"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  useRefreshOnConfirm(command.result);

  const canSelfAssign =
    staff.some((member) => member.accountId === currentAccountId) && currentAssigneeId !== currentAccountId;

  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã phân công vụ việc ${shortCode(command.result.data.id)} (phiên bản ${command.result.data.revision}).`
      : "";

  return (
    <section className="flex flex-col gap-4 rounded-lg border bg-background p-4">
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Phân công xử lý</h2>
        <p className="text-sm text-muted-foreground">
          Chỉ quản trị có quyền điều phối hỗ trợ (MANAGE_SUPPORT) mới được phân công vụ việc.
        </p>
      </div>
      {staffResult.status !== "ok" ? (
        <StateMessage result={staffResult} />
      ) : staff.length === 0 ? (
        <EmptyState message="Chưa có nhân sự hỗ trợ nào để phân công." />
      ) : (
        <form
          noValidate
          onSubmit={form.handleSubmit((values) => {
            markSubmitted(etag);
            command.submit({ ...values, caseId, etag });
          })}
          className="flex flex-col gap-4"
        >
          <SelectField
            id="assigneeId"
            label="Người xử lý hỗ trợ"
            hint="Chọn nhân sự hỗ trợ đang hoạt động từ danh sách."
            error={form.formState.errors.assigneeId?.message}
            {...form.register("assigneeId")}
          >
            <option value="">-- Chọn nhân sự hỗ trợ --</option>
            {staff.map((member) => (
              <option key={member.accountId} value={member.accountId}>
                {member.accountId === currentAccountId
                  ? `${member.displayName} (Bạn)`
                  : `${member.displayName} (${shortCode(member.accountId)})`}
              </option>
            ))}
          </SelectField>
          <CommandFeedback
            command={command}
            otherErrors={otherErrors}
            locked={locked}
            confirmedMessage={confirmedMessage}
          />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={busy}>
              Phân công vụ việc
            </Button>
            {canSelfAssign ? (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={() => {
                  form.setValue("assigneeId", currentAccountId, { shouldValidate: true, shouldDirty: true });
                  markSubmitted(etag);
                  command.submit({ caseId, assigneeId: currentAccountId, etag });
                }}
              >
                Tự nhận việc
              </Button>
            ) : null}
          </div>
        </form>
      )}
    </section>
  );
}
