// AD03 Hàng chờ xác minh gia sư (UC03; FR-07, FR-40). Thiết kế: docs/design/ui/screens/AD03.md
import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { Suspense } from "react";
import { FILTERS, filterOf, shortCode, statusOf, type StatusFilter } from "@/features/verifications/status";
import { load } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { verifyAdminSession } from "@/shared/session/verify";
import { AdminPage, EmptyState, StateMessage } from "@/shared/ui/admin-page";
import { StatusLabel } from "@/shared/ui/status-label";
import { cn } from "@/shared/lib/utils";

export const metadata = { title: "Xác minh gia sư | TutorBridge" };

const PAGE_LIMIT = 50; // maxItems of VerificationPage

// searchParams is request data, so it is read inside Suspense (cacheComponents).
export default function VerificationsPage({ searchParams }: PageProps<"/admin/verifications">) {
  return (
    <AdminPage title="Xác minh gia sư">
      <p className="text-muted-foreground">Chỉ hiện hồ sơ được giao cho bạn. Mở một hồ sơ để thẩm định đúng phiên bản đã gửi.</p>
      <Suspense fallback={<p role="status" className="text-muted-foreground">Đang tải…</p>}>
        <Queue searchParams={searchParams} />
      </Suspense>
    </AdminPage>
  );
}

async function Queue({ searchParams }: Pick<PageProps<"/admin/verifications">, "searchParams">) {
  const params = await searchParams;
  const filter = filterOf(params.status);
  const cursor = typeof params.cursor === "string" ? params.cursor : undefined;
  await verifyAdminSession();
  const result = await load(
    (await adminApi()).GET("/admin/verifications", {
      params: { query: { limit: PAGE_LIMIT, ...(filter ? { status: filter } : {}), ...(cursor ? { cursor } : {}) } },
    }),
  );
  return (
    <>
      <Filters current={filter} />
      {result.status !== "ok" ? (
        <StateMessage result={result} />
      ) : result.data.items.length === 0 ? (
        <EmptyState
          message="Không có hồ sơ nào được giao cho bạn."
          action={
            filter !== null ? (
              <Link
                href="/admin/verifications?status=all"
                className="self-start rounded-md border px-3 py-1.5 text-sm font-medium text-primary"
              >
                Xem tất cả
              </Link>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {["Mã phiên bản hồ sơ", "Gia sư", "Ngày gửi", "Phạm vi xin xác minh", "Trạng thái", "Lần sửa", "Người xử lý", "Mở"].map(
                    (column) => (
                      <th key={column} scope="col" className="px-3 py-2 font-semibold">
                        {column}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {result.data.items.map((v) => {
                  const status = statusOf(v);
                  const code = shortCode(v.profileVersionId);
                  return (
                    <tr key={v.id} className="border-t align-top">
                      <td className="px-3 py-2 font-mono">{code}</td>
                      <td className="px-3 py-2 break-words">{v.tutorDisplayName ?? "Chưa có tên"}</td>
                      <td className="px-3 py-2 whitespace-nowrap">{formatDateTime(v.submittedAt)}</td>
                      <td className="px-3 py-2 break-words">{v.scope}</td>
                      <td className="px-3 py-2">
                        <StatusLabel label={status.label} tone={status.tone} />
                      </td>
                      <td className="px-3 py-2">{v.profileVersion}</td>
                      <td className="px-3 py-2">Bạn</td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/admin/verifications/${v.id}`}
                          aria-label={`${v.status === "PENDING" && !v.superseded ? "Mở" : "Xem"} hồ sơ ${code}`}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {v.status === "PENDING" && !v.superseded ? "Mở" : "Xem"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {result.data.nextCursor ? (
            <div className="flex flex-col items-start gap-2">
              <p className="text-sm text-muted-foreground">{`Đang hiện ${result.data.items.length} hồ sơ.`}</p>
              <Link
                href={hrefOf(filter, result.data.nextCursor)}
                className="rounded-md border px-4 py-2 font-medium text-primary"
              >
                Xem thêm
              </Link>
            </div>
          ) : null}
        </>
      )}
    </>
  );
}

function hrefOf(filter: StatusFilter, cursor?: string): string {
  const query = new URLSearchParams({ status: filter ?? "all", ...(cursor ? { cursor } : {}) });
  return `/admin/verifications?${query.toString()}`;
}

function Filters({ current }: { current: StatusFilter }) {
  return (
    <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
      {FILTERS.map((f) => (
        <Link
          key={f.label}
          href={hrefOf(f.value)}
          aria-current={f.value === current ? "page" : undefined}
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm font-medium",
            f.value === current ? "border-primary bg-accent text-primary" : "text-foreground",
          )}
        >
          {f.label}
        </Link>
      ))}
    </nav>
  );
}
