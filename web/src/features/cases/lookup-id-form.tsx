"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { Button } from "@/shared/ui/button";
import { FormField } from "@/shared/ui/form-field";
import { lookupIdForm, type LookupIdForm } from "./schemas";

/**
 * Navigates to a case, grant request, or grant route by UUID. Needed while OpenAPI has no
 * per-case grant listing endpoint.
 */
export function LookupIdForm({
  id,
  label,
  hint,
  buttonLabel,
  basePath,
}: {
  id: string;
  label: string;
  hint?: string;
  buttonLabel: string;
  basePath: string;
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
        router.push(`${basePath}/${encodeURIComponent(values.id)}`);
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
