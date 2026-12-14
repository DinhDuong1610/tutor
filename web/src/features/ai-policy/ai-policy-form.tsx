"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useCallback, useEffect } from "react";
import { useForm, useWatch } from "react-hook-form";
import { CommandFeedback, useEtagLock, useRefreshOnConfirm } from "@/shared/form/etag-command";
import { useServerCommand } from "@/shared/form/use-server-command";
import { useServerFieldErrors } from "@/shared/form/use-server-field-errors";
import { cn } from "@/shared/lib/utils";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { TextareaField } from "@/shared/ui/textarea-field";
import type { UpdateAiPolicyAnswer, UpdateAiPolicyInput } from "./actions";
import {
  aiPolicyScreenSchema,
  emergencyDisableSchema,
  type AiPolicyScreenForm,
  type EmergencyDisableForm,
} from "./schemas";
import { formatMoneyPreview, parsePositiveIntInput, type AiPolicy } from "./status";

type Props = {
  policy: AiPolicy;
  etag: string;
  action: (input: UpdateAiPolicyInput, idempotencyKey: string) => Promise<UpdateAiPolicyAnswer>;
};

const ENABLED_OPTIONS = [
  {
    value: "false",
    label: "Tắt AI",
    hint: "Màn hình soạn bài của gia sư sẽ hiện 'AI tạm không dùng được'. Gia sư vẫn soạn thủ công bình thường.",
  },
  {
    value: "true",
    label: "Bật AI sau khi lưu cấu hình hợp lệ",
    hint: "Cần có đủ nhà cung cấp, model và trần chi phí từ 1 ₫ trở lên.",
  },
] as const;

function EmergencyDisableFormCard({
  policy,
  etag,
  action,
}: {
  policy: AiPolicy;
  etag: string;
  action: Props["action"];
}) {
  const form = useForm<EmergencyDisableForm>({
    resolver: zodResolver(emergencyDisableSchema),
    defaultValues: { reason: "" },
  });
  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, ["reason"]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const clearReason = useCallback(() => form.reset({ reason: "" }), [form]);
  useRefreshOnConfirm(command.result, clearReason);

  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã tắt AI ngay ở phiên bản chính sách ${command.result.data.version}.`
      : "";

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        markSubmitted(etag);
        command.submit({
          etag,
          enabled: false,
          provider: policy.provider,
          model: policy.model,
          moneyCapVnd: policy.moneyCapVnd,
          reason: values.reason,
        });
      })}
      className="flex flex-col gap-4 rounded-lg border border-destructive bg-background p-4"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">Tắt AI khẩn cấp</h2>
        <p className="text-sm text-muted-foreground">
          Dừng tiếp nhận tác vụ AI mới ngay lập tức mà vẫn giữ thông tin nhà cung cấp, model và trần chi hiện hành.
        </p>
      </div>
      <TextareaField
        id="ai-emergency-reason"
        label="Lý do tắt AI khẩn cấp"
        hint="1–500 ký tự. Được ghi vào nhật ký kiểm toán."
        rows={2}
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
      <Button type="submit" variant="destructive" disabled={busy} className="self-start">
        Tắt AI ngay
      </Button>
    </form>
  );
}

/**
 * AD08 AI policy configuration form (updateAiPolicy): manages enabled flag, provider, model, and
 * VND cap per policy version. Never accepts or renders any secret API key (INV-48, NFR08).
 */
export function AiPolicyForm({ policy, etag, action }: Props) {
  const form = useForm<AiPolicyScreenForm>({
    resolver: zodResolver(aiPolicyScreenSchema),
    defaultValues: {
      enabled: policy.enabled ? "true" : "false",
      provider: policy.provider ?? "",
      model: policy.model ?? "",
      moneyCapVnd: policy.moneyCapVnd !== null ? String(policy.moneyCapVnd) : "",
      reason: "",
    },
  });

  const command = useServerCommand(action);
  const otherErrors = useServerFieldErrors(command.result, form.setError, [
    "provider",
    "model",
    "moneyCapVnd",
    "reason",
  ]);
  const { locked, busy, markSubmitted } = useEtagLock(etag, command);
  const resetReasonOnConfirm = useCallback(
    (updated: AiPolicy) =>
      form.reset({
        enabled: updated.enabled ? "true" : "false",
        provider: updated.provider ?? "",
        model: updated.model ?? "",
        moneyCapVnd: updated.moneyCapVnd !== null ? String(updated.moneyCapVnd) : "",
        reason: "",
      }),
    [form],
  );
  useRefreshOnConfirm(command.result, resetReasonOnConfirm);

  useEffect(() => {
    if (!form.formState.isDirty) {
      form.reset({
        enabled: policy.enabled ? "true" : "false",
        provider: policy.provider ?? "",
        model: policy.model ?? "",
        moneyCapVnd: policy.moneyCapVnd !== null ? String(policy.moneyCapVnd) : "",
        reason: "",
      });
    }
  }, [policy.version, policy.enabled, policy.provider, policy.model, policy.moneyCapVnd, form]);

  const selectedEnabled = useWatch({ control: form.control, name: "enabled" });
  const moneyCapRaw = useWatch({ control: form.control, name: "moneyCapVnd" }) ?? "";
  const reasonValue = useWatch({ control: form.control, name: "reason" }) ?? "";
  const moneyPreview = formatMoneyPreview(moneyCapRaw);

  const confirmedMessage =
    command.result?.state === "confirmed"
      ? `Đã lưu cấu hình AI phiên bản ${command.result.data.version} (${command.result.data.enabled ? "đang bật" : "đang tắt"}).`
      : "";

  return (
    <div className="flex flex-col gap-6">
      {policy.enabled ? <EmergencyDisableFormCard policy={policy} etag={etag} action={action} /> : null}

      <form
        noValidate
        onSubmit={form.handleSubmit((values) => {
          const parsedCap = parsePositiveIntInput(values.moneyCapVnd);
          if (parsedCap === "invalid") return;
          markSubmitted(etag);
          command.submit({
            etag,
            enabled: values.enabled === "true",
            provider: values.provider.trim() || null,
            model: values.model.trim() || null,
            moneyCapVnd: parsedCap,
            reason: values.reason,
          });
        })}
        className="flex flex-col gap-4 rounded-lg border bg-background p-4"
      >
        <div className="flex flex-col gap-1">
          <h2 className="text-lg font-semibold">Cập nhật cấu hình AI</h2>
          <p className="text-sm text-muted-foreground">
            Mỗi lần lưu tạo một phiên bản chính sách mới. Tiền đã chi và dự toán được tính theo từng phiên bản chính sách.
          </p>
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Trạng thái AI</legend>
          {ENABLED_OPTIONS.map((option) => (
            <label
              key={option.value}
              className={cn(
                "flex cursor-pointer items-start gap-3 rounded-md border p-3",
                selectedEnabled === option.value && "border-2 border-primary bg-accent",
              )}
            >
              <input
                type="radio"
                value={option.value}
                className="mt-1 size-4 accent-primary"
                {...form.register("enabled")}
              />
              <span className="flex flex-col">
                <span className="font-medium">{option.label}</span>
                <span className="text-sm text-muted-foreground">{option.hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <FormField
          id="ai-provider"
          label="Nhà cung cấp AI"
          hint="Ví dụ: openai, anthropic, google (tối đa 100 ký tự). Khóa bí mật chỉ đặt ở biến môi trường worker."
          maxLength={100}
          error={form.formState.errors.provider?.message}
          {...form.register("provider")}
        />

        <FormField
          id="ai-model"
          label="Model AI"
          hint="Tên model theo nhà cung cấp (tối đa 100 ký tự)."
          maxLength={100}
          error={form.formState.errors.model?.message}
          {...form.register("model")}
        />

        <FormField
          id="ai-moneyCapVnd"
          label="Trần chi phí theo phiên bản chính sách (VND)"
          inputMode="numeric"
          hint={
            moneyPreview
              ? `Giá trị trần: ${moneyPreview} (tối thiểu 1 ₫).`
              : "Số nguyên dương từ 1 ₫ trở lên; bắt buộc khi bật AI."
          }
          error={form.formState.errors.moneyCapVnd?.message}
          {...form.register("moneyCapVnd")}
        />

        <TextareaField
          id="ai-reason"
          label="Lý do thay đổi cấu hình"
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
          Lưu cấu hình AI
        </Button>
      </form>
    </div>
  );
}
