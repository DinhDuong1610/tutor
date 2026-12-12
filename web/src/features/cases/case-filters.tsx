"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/shared/ui/button";
import { SelectField } from "@/shared/ui/select-field";
import {
  caseListHref,
  shortCode,
  type CaseQueue,
  type CaseStateFilter,
  type SupportStaff,
} from "./status";

/** AD06 assignee filter backed by listSupportStaff (MANAGE_SUPPORT only). */
export function CaseAssigneeFilter({
  queue,
  state,
  currentAssigneeId,
  currentAccountId,
  staff,
}: {
  queue: CaseQueue;
  state: CaseStateFilter;
  currentAssigneeId?: string;
  currentAccountId: string;
  staff: readonly SupportStaff[];
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(currentAssigneeId ?? "");

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        router.push(
          caseListHref({
            queue,
            state,
            assigneeId: selected || undefined,
          }),
        );
      }}
      className="flex flex-wrap items-end gap-3"
    >
      <div className="min-w-64">
        <SelectField
          id="filter-assigneeId"
          label="Lọc theo người xử lý"
          value={selected}
          onChange={(event) => setSelected(event.target.value)}
        >
          <option value="">Tất cả người xử lý</option>
          {staff.map((member) => (
            <option key={member.accountId} value={member.accountId}>
              {member.accountId === currentAccountId
                ? `${member.displayName} (Bạn)`
                : `${member.displayName} (${shortCode(member.accountId)})`}
            </option>
          ))}
        </SelectField>
      </div>
      <Button type="submit" variant="outline">
        Lọc theo người xử lý
      </Button>
      {currentAssigneeId ? (
        <Link
          href={caseListHref({ queue, state })}
          className="rounded-md border px-3 py-2 text-sm font-medium text-foreground"
        >
          Bỏ lọc người xử lý
        </Link>
      ) : null}
    </form>
  );
}
