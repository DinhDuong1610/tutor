import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { load } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { verifyAdminSession } from "@/shared/session/verify";
import { EmptyState, StateMessage } from "@/shared/ui/admin-page";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import { AuditFilterForm } from "./filter-form";
import { CopyReference } from "./copy-reference";
import {
  auditHref,
  eventTypeLabel,
  hasActiveAuditFilters,
  objectTypeLabel,
  outcomeStatusOf,
  parseAuditSearchParams,
  type AuditSearchInput,
} from "./status";

const PAGE_LIMIT = 50; // maxItems of AuditPage

/** AD10 server view: verifies admin session and queries listAuditEvents (capability AUDIT enforced by backend). */
export async function AuditLogView({ searchParams }: { searchParams: AuditSearchInput }) {
  await verifyAdminSession();
  const parsed = parseAuditSearchParams(searchParams);
  const filterKey = JSON.stringify(parsed.filters);

  if (!parsed.ok) {
    return (
      <>
        <AuditFilterForm key={filterKey} filters={parsed.filters} />
        <Notice
          tone="warning"
          message={parsed.message}
          action={
            <Link href="/admin/audit" className="self-start rounded-md border px-3 py-1.5 text-sm font-medium text-primary">
              Xóa bộ lọc
            </Link>
          }
        />
      </>
    );
  }

  const { filters, cursor } = parsed;
  const active = hasActiveAuditFilters(filters);
  const result = await load(
    (await adminApi()).GET("/admin/audit", {
      params: {
        query: {
          limit: PAGE_LIMIT,
          ...(cursor ? { cursor } : {}),
          ...filters,
        },
      },
    }),
  );

  return (
    <>
      <AuditFilterForm key={filterKey} filters={filters} />
      {result.status !== "ok" ? (
        <StateMessage result={result} />
      ) : result.data.items.length === 0 ? (
        active ? (
          <EmptyState
            message="Không có bản ghi kiểm toán nào khớp bộ lọc."
            action={
              <Link href="/admin/audit" className="self-start rounded-md border px-3 py-1.5 text-sm font-medium text-primary">
                Xóa bộ lọc
              </Link>
            }
          />
        ) : (
          <EmptyState message="Chưa có bản ghi kiểm toán nào." />
        )
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {[
                    "Thời điểm",
                    "Người thực hiện",
                    "Thao tác",
                    "Loại đối tượng",
                    "Mã đối tượng",
                    "Phiên bản",
                    "Lý do",
                    "Kết quả",
                    "Mã truy vết",
                  ].map((column) => (
                    <th key={column} scope="col" className={`px-3 py-2 font-semibold whitespace-nowrap ${column === "Lý do" ? "min-w-64" : ""}`}>
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.data.items.map((record) => {
                  const status = outcomeStatusOf(record.outcome);
                  return (
                    <tr key={record.id} className="border-t align-top">
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDateTime(record.createdAt)}</td>
                      <td className="px-3 py-2">
                        {record.actorId ? (
                          <CopyReference value={record.actorId} label="người thực hiện" />
                        ) : (
                          <span>Hệ thống</span>
                        )}
                      </td>
                      <td className="px-3 py-2 break-words">{eventTypeLabel(record.eventType)}</td>
                      <td className="px-3 py-2 break-words">{objectTypeLabel(record.objectType)}</td>
                      <td className="px-3 py-2"><CopyReference value={record.objectId} label="mã đối tượng" /></td>
                      <td className="px-3 py-2 tabular-nums break-words">{record.objectVersion ?? "—"}</td>
                      <td className="min-w-64 max-w-sm px-3 py-2 break-words whitespace-pre-line">{record.reason ?? "—"}</td>
                      <td className="px-3 py-2">
                        <StatusLabel label={status.label} tone={status.tone} />
                      </td>
                      <td className="px-3 py-2"><CopyReference value={record.traceId} label="mã truy vết" /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground tabular-nums">{`Đang hiện ${result.data.items.length} bản ghi.`}</p>
            {result.data.nextCursor ? (
              <Link
                href={auditHref(filters, result.data.nextCursor)}
                className="rounded-md border px-4 py-2 font-medium text-primary"
              >
                Xem thêm
              </Link>
            ) : null}
          </div>
        </>
      )}
    </>
  );
}
