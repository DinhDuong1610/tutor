"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useMemo } from "react";
import { useForm, useWatch } from "react-hook-form";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { Notice } from "@/shared/ui/notice";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { TransitionCaseActionInput, TransitionCaseAnswer } from "./actions";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "./command-feedback";
import { makeTransitionScreenSchema, type TransitionCaseInputForm } from "./schemas";
import { allowedTransitionsOf, caseStatusOf, type CaseState } from "./status";

type Props = {
  caseId: string;
  etag: string;
  caseState: CaseState;
  currentResolution: string | null;
  action: (input: TransitionCaseActionInput, idempotencyKey: string) => Promise<TransitionCaseAnswer>;
};

/**
 * AD07 transitionSupportCase: enforces the valid state machine from V5 guard_support_transition
 * and requires an explicit result when resolving (AC-UC14-04).
 */
export function CaseTransitionForm({ caseId, etag, caseState, currentResolution, action }: Props) {
  const options = allowedTransitionsOf(caseState);
  const schema = useMemo(() => makeTransitionScreenSchema(Boolean(currentResolution?.trim())), [currentResolution]);
  const form = useForm<TransitionCaseInputForm>({
    resolver: zodResolver(schema),
    defaultValues: {
      state: options[0]?.value,
      reason: "",
      result: currentResolution ?? "",
    },
  });

  useEffect(() => {
    const valid = allowedTransitionsOf(caseState);
    form.reset({
      state: valid[0]?.value,
      reason: "",
      result: currentResolution ?? "",
    });
  }, [caseState, currentResolution, form]);

  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["state", "reason", "result"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  useRefreshOnConfirm(command.result);

  const selectedState = useWatch({ control: form.control, name: "state" });
  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const resultValue = useWatch({ control: form.control, name: "result" }) ?? "";
  const showResultField = selectedState === "RESOLVED" || selectedState === "CLOSED";

  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã chuyển vụ việc sang trạng thái: ${caseStatusOf(command.result.data.state).label}.`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        markSubmitted(etag);
        command.submit({
          caseId,
          etag,
          state: values.state,
          reason: values.reason,
          ...(values.result && values.result.trim().length > 0 ? { result: values.result.trim() } : {}),
        });
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <h2 className="text-lg font-semibold">Chuyển trạng thái</h2>
      {caseState === "NEW" ? (
        <Notice
          tone="info"
          message="Vụ việc mới cần được phân công người xử lý trước khi chuyển sang Đang xử lý."
        />
      ) : null}
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">Trạng thái tiếp theo</legend>
        {options.map((option) => (
          <label
            key={option.value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-md border p-3",
              selectedState === option.value && "border-2 border-primary bg-accent",
            )}
          >
            <input type="radio" value={option.value} className="mt-1 size-4 accent-primary" {...form.register("state")} />
            <span className="flex flex-col">
              <span className="font-medium">{option.label}</span>
              <span className="text-sm text-muted-foreground">{option.hint}</span>
            </span>
          </label>
        ))}
        {form.formState.errors.state ? (
          <p role="alert" className="text-sm text-destructive">
            Lỗi: {form.formState.errors.state.message}
          </p>
        ) : null}
      </fieldset>
      <TextareaField
        id="transition-reason"
        label="Lý do chuyển trạng thái"
        hint="1–2.000 ký tự. Được lưu trong lịch sử kiểm toán."
        count={reasonValue.length}
        maxCount={2000}
        error={form.formState.errors.reason?.message}
        {...form.register("reason")}
      />
      {showResultField ? (
        <TextareaField
          id="transition-result"
          label="Kết quả xử lý"
          hint={
            selectedState === "RESOLVED"
              ? "Bắt buộc khi đánh dấu đã giải quyết (1–2.000 ký tự)."
              : "Kết quả lưu cùng vụ việc khi đóng (1–2.000 ký tự)."
          }
          count={resultValue.length}
          maxCount={2000}
          error={form.formState.errors.result?.message}
          {...form.register("result")}
        />
      ) : null}
      <CommandFeedback command={command} otherErrors={otherErrors} locked={locked} confirmedMessage={confirmedMessage} />
      <Button type="submit" disabled={busy}>
        Cập nhật trạng thái
      </Button>
    </form>
  );
}
