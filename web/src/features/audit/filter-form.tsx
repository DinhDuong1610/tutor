"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { vietnamDatetimeLocalToIso } from "@/shared/lib/admin";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { SelectField } from "@/shared/ui/select-field";
import { auditFilterSchema, type AuditFilterFormValues } from "./schemas";
import {
  AUDIT_EVENT_OPTIONS,
  AUDIT_OBJECT_OPTIONS,
  auditHref,
  auditLocalFromInstant,
  hasActiveAuditFilters,
  type AuditFilterQuery,
} from "./status";

/** AD10 filter bar for listAuditEvents query parameters; resets cursor on submit. */
export function AuditFilterForm({ filters }: { filters: AuditFilterQuery }) {
  const router = useRouter();
  const active = hasActiveAuditFilters(filters);

  const form = useForm<AuditFilterFormValues>({
    resolver: zodResolver(auditFilterSchema),
    defaultValues: {
      actorId: filters.actorId ?? "",
      objectId: filters.objectId ?? "",
      objectType: filters.objectType ?? "",
      eventType: filters.eventType ?? "",
      traceId: filters.traceId ?? "",
      fromLocal: auditLocalFromInstant(filters.from),
      toLocal: auditLocalFromInstant(filters.to),
    },
  });

  return (
    <form
      noValidate
      aria-label="Bộ lọc nhật ký kiểm toán"
      onSubmit={form.handleSubmit((values) => {
        const fromIso = values.fromLocal ? (vietnamDatetimeLocalToIso(values.fromLocal) ?? undefined) : undefined;
        const toIso = values.toLocal ? (vietnamDatetimeLocalToIso(values.toLocal) ?? undefined) : undefined;
        router.push(
          auditHref({
            ...(values.actorId ? { actorId: values.actorId } : {}),
            ...(values.objectId ? { objectId: values.objectId } : {}),
            ...(values.objectType ? { objectType: values.objectType } : {}),
            ...(values.eventType ? { eventType: values.eventType } : {}),
            ...(values.traceId ? { traceId: values.traceId } : {}),
            ...(fromIso ? { from: fromIso } : {}),
            ...(toIso ? { to: toIso } : {}),
          }),
        );
      })}
      className="flex flex-col gap-4 rounded-lg border bg-background p-4"
    >
      <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-4">
        <FormField
          id="audit-objectId"
          label="Mã đối tượng"
          hint="UUID vụ việc, tài khoản hoặc đối tượng cần đối chiếu."
          placeholder="00000000-0000-0000-0000-000000000000"
          error={form.formState.errors.objectId?.message}
          {...form.register("objectId")}
        />
        <FormField
          id="audit-actorId"
          label="Người thực hiện"
          hint="UUID tài khoản thao tác."
          placeholder="00000000-0000-0000-0000-000000000000"
          error={form.formState.errors.actorId?.message}
          {...form.register("actorId")}
        />
        <SelectField
          id="audit-eventType"
          label="Loại thao tác"
          error={form.formState.errors.eventType?.message}
          {...form.register("eventType")}
        >
          <option value="">Tất cả thao tác</option>
          {filters.eventType && !AUDIT_EVENT_OPTIONS.some((item) => item.value === filters.eventType) ? (
            <option value={filters.eventType}>Thao tác khác theo liên kết</option>
          ) : null}
          {AUDIT_EVENT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </SelectField>
        <SelectField
          id="audit-objectType"
          label="Loại đối tượng"
          error={form.formState.errors.objectType?.message}
          {...form.register("objectType")}
        >
          <option value="">Tất cả đối tượng</option>
          {filters.objectType && !AUDIT_OBJECT_OPTIONS.some((item) => item.value === filters.objectType) ? (
            <option value={filters.objectType}>Đối tượng khác theo liên kết</option>
          ) : null}
          {AUDIT_OBJECT_OPTIONS.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}
        </SelectField>
        <FormField
          id="audit-traceId"
          label="Mã truy vết"
          hint="Tối đa 100 ký tự."
          error={form.formState.errors.traceId?.message}
          {...form.register("traceId")}
        />
        <FormField
          id="audit-fromLocal"
          label="Từ thời điểm (giờ Việt Nam)"
          type="datetime-local"
          error={form.formState.errors.fromLocal?.message}
          {...form.register("fromLocal")}
        />
        <FormField
          id="audit-toLocal"
          label="Đến thời điểm (giờ Việt Nam)"
          type="datetime-local"
          error={form.formState.errors.toLocal?.message}
          {...form.register("toLocal")}
        />
        <div className="flex flex-wrap items-center gap-3 lg:pt-6.5">
          <Button type="submit">Lọc nhật ký</Button>
          {active ? (
            <Link href="/admin/audit" className="rounded-md border px-4 py-2 text-sm font-medium text-foreground">
              Xóa bộ lọc
            </Link>
          ) : null}
        </div>
      </div>
    </form>
  );
}
