"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useMemo, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "@/shared/form/etag-command";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { Notice } from "@/shared/ui/notice";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { RestrictionActionInput, RestrictionAnswer } from "./actions";
import { makeRestrictionScreenSchema, type RestrictionScreenForm } from "./schemas";
import { shortCode, type AccountRole, type AccountStatus } from "./status";

type Props = {
  accountId: string;
  accountRole: AccountRole;
  accountStatus: AccountStatus;
  etag: string;
  initialCaseId?: string;
  requiresCaseId: boolean;
  lockAction: (input: RestrictionActionInput, idempotencyKey: string) => Promise<RestrictionAnswer>;
  unlockAction: (input: RestrictionActionInput, idempotencyKey: string) => Promise<RestrictionAnswer>;
};

/**
 * AD05 account restriction form (lockAccount / unlockAccount). Keeps input intact on 412 stale
 * revision until reloaded, and sends caseId per S0 vòng 4 authorization rules.
 */
export function AccountRestrictionForm({
  accountId,
  accountRole,
  accountStatus,
  etag,
  initialCaseId = "",
  requiresCaseId,
  lockAction,
  unlockAction,
}: Props) {
  const isLocked = accountStatus === "LOCKED";
  const schema = useMemo(() => makeRestrictionScreenSchema(requiresCaseId), [requiresCaseId]);
  const form = useForm<RestrictionScreenForm>({
    resolver: zodResolver(schema),
    defaultValues: { caseId: initialCaseId, reason: "" },
  });

  const action = isLocked ? unlockAction : lockAction;
  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["caseId", "reason"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const clearReasonOnConfirm = useCallback(
    () => form.reset({ caseId: form.getValues("caseId"), reason: "" }),
    [form],
  );
  useRefreshOnConfirm(command.result, clearReasonOnConfirm);

  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const [submittedMode, setSubmittedMode] = useState<"lock" | "unlock" | null>(null);

  if (accountStatus === "DELETED") {
    return (
      <Notice
        tone="info"
        message="Tài khoản đã ở trạng thái đã xóa, không thể thực hiện khóa hoặc mở khóa."
      />
    );
  }

  if (accountStatus === "UNVERIFIED") {
    return (
      <Notice
        tone="info"
        message="Tài khoản chưa xác minh email nên chưa thể thực hiện khóa hoặc mở khóa."
      />
    );
  }

  const code = shortCode(accountId);
  const confirmedUnlock = submittedMode ? submittedMode === "unlock" : isLocked;
  const confirmedMessage =
    command.result?.state === "confirmed"
      ? confirmedUnlock
        ? `Đã mở khóa tài khoản ${code} (mã lệnh ${shortCode(command.result.data.operationId)}). Người dùng có thể đăng nhập bằng phiên mới; mọi phiên cũ trước khi khóa vẫn vô hiệu.`
        : `Đã khóa tài khoản ${code} (mã lệnh ${shortCode(command.result.data.operationId)}). Mọi phiên cũ đã bị thu hồi${accountRole === "TUTOR" ? " và hồ sơ gia sư đã loại khỏi gợi ý mới" : ""}.`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        markSubmitted(etag);
        setSubmittedMode(isLocked ? "unlock" : "lock");
        command.submit({
          accountId,
          etag,
          caseId: values.caseId.trim() || undefined,
          reason: values.reason,
        });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{isLocked ? "Mở khóa tài khoản" : "Khóa tài khoản"}</h2>
        {isLocked ? (
          <Notice
            tone="info"
            message="Mở khóa cho phép người dùng đăng nhập lại bằng phiên mới. Mọi phiên cũ đã phát hành trước khi khóa vẫn vô hiệu."
          />
        ) : accountRole === "TUTOR" ? (
          <p className="text-sm text-muted-foreground">
            Khóa tài khoản gia sư sẽ thu hồi toàn bộ phiên và ẩn hồ sơ khỏi gợi ý mới, nhưng vẫn giữ nguyên lớp đang học và lịch sử giao dịch.
          </p>
        ) : null}
      </div>

      <FormField
        id="restriction-caseId"
        label="Mã vụ việc liên quan"
        hint={
          requiresCaseId
            ? "Bắt buộc với nhân sự hỗ trợ: nhập UUID vụ việc mở liên quan tới tài khoản này."
            : "Tùy chọn với nhân sự điều phối hỗ trợ (giữ trống nếu xử lý trực tiếp hoặc nhập UUID vụ việc)."
        }
        placeholder="00000000-0000-0000-0000-000000000000"
        error={form.formState.errors.caseId?.message}
        {...form.register("caseId")}
      />

      <TextareaField
        id="restriction-reason"
        label={isLocked ? "Lý do mở khóa tài khoản" : "Lý do khóa tài khoản"}
        hint="1–500 ký tự. Được ghi vào nhật ký kiểm toán cùng người thực hiện và thời điểm."
        rows={4}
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

      <Button
        type="submit"
        variant={isLocked ? "default" : "destructive"}
        disabled={busy}
        className="self-start"
      >
        {isLocked ? "Mở khóa tài khoản" : "Khóa tài khoản và thu hồi phiên"}
      </Button>
    </form>
  );
}
