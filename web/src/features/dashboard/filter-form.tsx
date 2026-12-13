"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { vietnamDatetimeLocalToIso } from "@/shared/lib/admin";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { SelectField } from "@/shared/ui/select-field";
import { evaluationFilterSchema, type EvaluationFilterFormValues } from "./schemas";
import {
  EVALUATION_FUNNEL_MODES,
  EVALUATION_METRICS,
  evaluationHref,
  evaluationLocalFromInstant,
  hasActiveEvaluationFilters,
  type EvaluationFilterQuery,
} from "./status";

/** AD02 filter bar for getEvaluationMetrics (metric, funnelMode, from, to). */
export function EvaluationFilterForm({ filters }: { filters: EvaluationFilterQuery }) {
  const router = useRouter();
  const active = hasActiveEvaluationFilters(filters);

  const form = useForm<EvaluationFilterFormValues>({
    resolver: zodResolver(evaluationFilterSchema),
    defaultValues: {
      metric: filters.metric ?? "",
      funnelMode: filters.funnelMode ?? "",
      fromLocal: evaluationLocalFromInstant(filters.from),
      toLocal: evaluationLocalFromInstant(filters.to),
    },
  });

  return (
    <form
      noValidate
      aria-label="Bộ lọc chỉ số đánh giá"
      onSubmit={form.handleSubmit((values) => {
        const fromIso = values.fromLocal ? (vietnamDatetimeLocalToIso(values.fromLocal) ?? undefined) : undefined;
        const toIso = values.toLocal ? (vietnamDatetimeLocalToIso(values.toLocal) ?? undefined) : undefined;
        router.push(
          evaluationHref({
            ...(values.metric ? { metric: values.metric } : {}),
            ...(values.funnelMode ? { funnelMode: values.funnelMode } : {}),
            ...(fromIso ? { from: fromIso } : {}),
            ...(toIso ? { to: toIso } : {}),
          }),
        );
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        <SelectField
          id="eval-metric"
          label="Chỉ số (metric)"
          error={form.formState.errors.metric?.message}
          {...form.register("metric")}
        >
          <option value="">Mặc định máy chủ</option>
          {EVALUATION_METRICS.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </SelectField>

        <SelectField
          id="eval-funnelMode"
          label="Chế độ phễu (funnelMode)"
          error={form.formState.errors.funnelMode?.message}
          {...form.register("funnelMode")}
        >
          <option value="">Mặc định máy chủ</option>
          {EVALUATION_FUNNEL_MODES.map((item) => (
            <option key={item.value} value={item.value}>
              {item.label}
            </option>
          ))}
        </SelectField>

        <FormField
          id="eval-fromLocal"
          label="Từ thời điểm (giờ Việt Nam)"
          type="datetime-local"
          error={form.formState.errors.fromLocal?.message}
          {...form.register("fromLocal")}
        />

        <FormField
          id="eval-toLocal"
          label="Đến thời điểm (giờ Việt Nam)"
          type="datetime-local"
          error={form.formState.errors.toLocal?.message}
          {...form.register("toLocal")}
        />
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">Xem chỉ số</Button>
        {active ? (
          <Link href="/admin/overview" className="rounded-md border px-4 py-2 text-sm font-medium text-foreground">
            Xóa bộ lọc
          </Link>
        ) : null}
      </div>
    </form>
  );
}
