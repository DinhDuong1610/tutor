"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { accountLookupSchema, type AccountLookupFormValues } from "./schemas";

type Props = {
  id?: string;
  caseId?: string;
  heading?: string;
  hint?: string;
};

/**
 * AD05 account lookup input (DECISIONS S0/S7): navigates to `/admin/accounts/[accountId]` with
 * optional `?caseId=...` so the server (`getAdminAccountView`) verifies whether the account is the
 * reporter or a parent/tutor member of the case's related class.
 */
export function AccountLookupForm({
  id = "ad05-lookup-accountId",
  caseId,
  heading = "Mở hồ sơ tài khoản theo mã (UUID)",
  hint = "Nhập UUID tài khoản cần kiểm tra hoặc hạn chế (như phụ huynh hoặc gia sư của lớp liên quan). Máy chủ tự kiểm tra quyền và quan hệ lớp.",
}: Props) {
  const router = useRouter();
  const form = useForm<AccountLookupFormValues>({
    resolver: zodResolver(accountLookupSchema),
    defaultValues: { accountId: "" },
  });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        const target = `/admin/accounts/${encodeURIComponent(values.accountId)}`;
        const query = caseId ? `?caseId=${encodeURIComponent(caseId)}` : "";
        router.push(`${target}${query}`);
      })}
      className="flex flex-col gap-3 rounded-lg border bg-background p-4"
    >
      <h2 className="text-lg font-semibold">{heading}</h2>
      <FormField
        id={id}
        label="Mã tài khoản (UUID)"
        hint={hint}
        placeholder="00000000-0000-0000-0000-000000000000"
        error={form.formState.errors.accountId?.message}
        {...form.register("accountId")}
      />
      <Button type="submit" variant="outline" className="self-start">
        Mở hồ sơ hạn chế tài khoản
      </Button>
    </form>
  );
}
