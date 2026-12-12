"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { lookupIdForm, type LookupIdForm } from "./schemas";

/**
 * Navigates to an account or related resource route by UUID, preserving optional query parameters
 * such as `?caseId=...` when opening AD05 from AD07.
 */
export function LookupIdForm({
  id,
  label,
  hint,
  buttonLabel,
  basePath,
  queryParams,
}: {
  id: string;
  label: string;
  hint?: string;
  buttonLabel: string;
  basePath: string;
  queryParams?: Record<string, string>;
}) {
  const router = useRouter();
  const form = useForm<LookupIdForm>({
    resolver: zodResolver(lookupIdForm),
    defaultValues: { id: "" },
  });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => {
        const query = queryParams ? new URLSearchParams(queryParams).toString() : "";
        const target = `${basePath}/${encodeURIComponent(values.id)}`;
        router.push(query ? `${target}?${query}` : target);
      })}
      className="flex flex-col gap-3 rounded-lg border bg-background p-4"
    >
      <FormField
        id={id}
        label={label}
        hint={hint}
        placeholder="00000000-0000-0000-0000-000000000000"
        error={form.formState.errors.id?.message}
        {...form.register("id")}
      />
      <Button type="submit" variant="outline" className="self-start">
        {buttonLabel}
      </Button>
    </form>
  );
}
