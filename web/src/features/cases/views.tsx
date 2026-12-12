import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { load, loadWithEtag } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { cn } from "@/shared/lib/utils";
import { verifyAdminSession } from "@/shared/session/verify";
import { AdminPage, EmptyState, StateMessage } from "@/shared/ui/admin-page";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import {
  appendSupportMessageAction,
  approveSupportAccessAction,
  assignSupportCaseAction,
  requestSupportAccessAction,
  revokeSupportAccessAction,
  transitionSupportCaseAction,
} from "./actions";
import { CaseAssignmentForm } from "./case-assignment-form";
import { CaseMessagesPanel } from "./case-messages-panel";
import { CaseTransitionForm } from "./case-transition-form";
import { GrantApproveForm } from "./grant-approve-form";
import { GrantRequestForm } from "./grant-request-form";
import { GrantRevokeForm } from "./grant-revoke-form";
import { LookupIdForm } from "./lookup-id-form";
import { UUID_RE } from "./schemas";
import {
  CASE_FILTERS,
  caseFilterOf,
  caseStatusOf,
  defaultGrantUntilLocal,
  grantRequestStatusOf,
  shortCode,
  summaryOf,
  type CaseStateFilter,
} from "./status";

const PAGE_LIMIT = 50; // maxItems of SupportCasePage and SupportMessagePage

function caseListHref(filter: CaseStateFilter, cursor?: string): string {
  const query = new URLSearchParams({
    ...(filter ? { state: filter } : {}),
    ...(cursor ? { cursor } : {}),
  });
  const qs = query.toString();
  return qs ? `/admin/cases?${qs}` : "/admin/cases";
}

function CaseFilters({ current }: { current: CaseStateFilter }) {
  return (
    <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
      {CASE_FILTERS.map((f) => (
        <Link
          key={f.label}
          href={caseListHref(f.value)}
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

function CasesPagination({
  count,
  total,
  filter,
  nextCursor,
}: {
  count: number;
  total: number;
  filter: CaseStateFilter;
  nextCursor: string;
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-muted-foreground">
        {filter ? `Đang hiện ${count} trên ${total} vụ việc ở trang này.` : `Đang hiện ${total} vụ việc.`}
      </p>
      <Link href={caseListHref(filter, nextCursor)} className="rounded-md border px-4 py-2 font-medium text-primary">
        Xem thêm
      </Link>
    </div>
  );
}

/** AD06 server view: verifies admin session and loads support cases via listOwnOrAssignedCases. */
export async function CasesQueueView({
  stateParam,
  cursor,
}: {
  stateParam?: string | string[];
  cursor?: string;
}) {
  const filter = caseFilterOf(stateParam);
  await verifyAdminSession();
  const result = await load(
    (await adminApi()).GET("/support/cases", {
      params: { query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
    }),
  );

  const visibleItems =
    result.status === "ok"
      ? filter
        ? result.data.items.filter((item) => item.state === filter)
        : result.data.items
      : [];

  return (
    <>
      <CaseFilters current={filter} />
      {result.status !== "ok" ? (
        <StateMessage result={result} />
      ) : result.data.items.length === 0 ? (
        <EmptyState message="Chưa có vụ việc hỗ trợ nào được giao cho bạn." />
      ) : visibleItems.length === 0 ? (
        <>
          <EmptyState message="Không có vụ việc nào ở trạng thái này trong trang hiện tại." />
          {result.data.nextCursor ? (
            <CasesPagination
              count={0}
              total={result.data.items.length}
              filter={filter}
              nextCursor={result.data.nextCursor}
            />
          ) : null}
        </>
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {["Mã vụ việc", "Phân loại", "Trạng thái", "Ngày tạo", "Tóm tắt", "Phiên bản", "Thao tác"].map(
                    (column) => (
                      <th key={column} scope="col" className="px-3 py-2 font-semibold">
                        {column}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {visibleItems.map((c) => {
                  const status = caseStatusOf(c.state);
                  const code = shortCode(c.id);
                  const open = c.state !== "RESOLVED" && c.state !== "CLOSED";
                  return (
                    <tr key={c.id} className="border-t align-top">
                      <td className="px-3 py-2 font-mono">{code}</td>
                      <td className="px-3 py-2 break-words">{c.category}</td>
                      <td className="px-3 py-2">
                        <StatusLabel label={status.label} tone={status.tone} />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDateTime(c.createdAt)}</td>
                      <td className="max-w-md px-3 py-2 break-words">{summaryOf(c.description)}</td>
                      <td className="px-3 py-2 tabular-nums">{c.revision}</td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/admin/cases/${c.id}`}
                          aria-label={`Mở vụ việc ${code}`}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          {open ? "Mở" : "Xem"}
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {result.data.nextCursor ? (
            <CasesPagination
              count={visibleItems.length}
              total={result.data.items.length}
              filter={filter}
              nextCursor={result.data.nextCursor}
            />
          ) : null}
        </>
      )}
      <section className="mt-4 flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Tra cứu nhanh theo mã</h2>
        <div className="grid gap-4 md:grid-cols-2">
          <LookupIdForm
            id="lookup-grant-request"
            label="Mã yêu cầu quyền tạm (grantRequestId)"
            hint="Mở chi tiết yêu cầu quyền tạm để xem trạng thái hoặc chấp thuận."
            buttonLabel="Mở yêu cầu quyền tạm"
            basePath="/admin/support-grants/requests"
          />
          <LookupIdForm
            id="lookup-grant"
            label="Mã quyền tạm (grantId)"
            hint="Mở trang xem tài liệu gốc (VIEW_ORIGINAL) hoặc thu hồi quyền tạm."
            buttonLabel="Mở quyền tạm"
            basePath="/admin/support-grants"
          />
        </div>
      </section>
    </>
  );
}

/** AD07 server view: verifies admin session and loads case detail with ETag + case messages. */
export async function CaseDetailView({ caseId, msgCursor }: { caseId: string; msgCursor?: string }) {
  await verifyAdminSession();
  const api = await adminApi();
  const caseResult = await loadWithEtag(api.GET("/support/cases/{caseId}", { params: { path: { caseId } } }));

  const back = (
    <Link href="/admin/cases" className="self-start text-primary underline-offset-4 hover:underline">
      ← Danh sách vụ việc
    </Link>
  );

  if (caseResult.status !== "ok") {
    return (
      <AdminPage title="Xử lý vụ việc">
        {back}
        <StateMessage result={caseResult} />
      </AdminPage>
    );
  }

  const messagesResult = await load(
    api.GET("/support/cases/{caseId}/messages", {
      params: { path: { caseId }, query: { limit: PAGE_LIMIT, ...(msgCursor ? { cursor: msgCursor } : {}) } },
    }),
  );

  const { data: supportCase, etag } = caseResult.data;
  const code = shortCode(supportCase.id);
  const status = caseStatusOf(supportCase.state);
  const defaultUntilLocal = defaultGrantUntilLocal(4);

  return (
    <AdminPage title={`Xử lý vụ việc ${code}`}>
      {back}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <StatusLabel label={status.label} tone={status.tone} />
            <p className="tabular-nums text-muted-foreground">
              {`Phiên bản ${supportCase.revision}, tạo lúc ${formatDateTime(supportCase.createdAt)}.`}
            </p>
          </div>

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Thông tin vụ việc</h2>
            <dl className="grid grid-cols-[11rem_minmax(0,1fr)] gap-x-4 gap-y-2">
              <dt className="text-muted-foreground">Mã vụ việc</dt>
              <dd className="font-mono break-all">{supportCase.id}</dd>
              <dt className="text-muted-foreground">Phân loại</dt>
              <dd className="break-words">{supportCase.category}</dd>
              <dt className="text-muted-foreground">Mã người báo cáo</dt>
              <dd className="font-mono break-all">{supportCase.reporterId}</dd>
              <dt className="text-muted-foreground">Ngày tạo</dt>
              <dd className="tabular-nums">{formatDateTime(supportCase.createdAt)}</dd>
              <dt className="text-muted-foreground">Mô tả</dt>
              <dd className="break-words whitespace-pre-line">{supportCase.description}</dd>
              {supportCase.resolution ? (
                <>
                  <dt className="text-muted-foreground">Kết quả đã ghi</dt>
                  <dd className="break-words whitespace-pre-line">{supportCase.resolution}</dd>
                </>
              ) : null}
            </dl>
          </section>

          <CaseMessagesPanel
            caseId={supportCase.id}
            etag={etag}
            reporterId={supportCase.reporterId}
            messagesResult={messagesResult}
            action={appendSupportMessageAction}
          />

          <section className="flex flex-col gap-4">
            <h2 className="text-lg font-semibold">Quyền tạm đọc học liệu (tối đa 24 giờ)</h2>
            <GrantRequestForm
              caseId={supportCase.id}
              etag={etag}
              caseState={supportCase.state}
              defaultRequestedUntilLocal={defaultUntilLocal}
              action={requestSupportAccessAction}
            />
            <div className="grid gap-4 md:grid-cols-2">
              <LookupIdForm
                id="case-lookup-grant-request"
                label="Mở yêu cầu quyền tạm theo mã"
                hint="Dán grantRequestId để xem trạng thái hoặc chấp thuận."
                buttonLabel="Mở yêu cầu"
                basePath="/admin/support-grants/requests"
              />
              <LookupIdForm
                id="case-lookup-grant"
                label="Mở quyền tạm theo mã"
                hint="Dán grantId để xem tài liệu gốc hoặc thu hồi quyền."
                buttonLabel="Mở quyền tạm"
                basePath="/admin/support-grants"
              />
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          <CaseAssignmentForm caseId={supportCase.id} etag={etag} action={assignSupportCaseAction} />
          <CaseTransitionForm
            caseId={supportCase.id}
            etag={etag}
            caseState={supportCase.state}
            currentResolution={supportCase.resolution}
            action={transitionSupportCaseAction}
          />
        </aside>
      </div>
    </AdminPage>
  );
}

/** AD07 grant request server view: verifies admin session and calls getSupportGrantRequest. */
export async function GrantRequestDetailView({ grantRequestId }: { grantRequestId: string }) {
  await verifyAdminSession();

  const result = await loadWithEtag(
    (await adminApi()).GET("/support/grant-requests/{grantRequestId}", {
      params: { path: { grantRequestId } },
    }),
  );

  const backToCases = (
    <Link href="/admin/cases" className="self-start text-primary underline-offset-4 hover:underline">
      ← Danh sách vụ việc
    </Link>
  );

  if (result.status !== "ok") {
    return (
      <AdminPage title="Yêu cầu quyền tạm">
        {backToCases}
        <StateMessage result={result} />
      </AdminPage>
    );
  }

  const { data: grantRequest, etag } = result.data;
  const code = shortCode(grantRequest.id);
  const status = grantRequestStatusOf(grantRequest.state);

  return (
    <AdminPage title={`Yêu cầu quyền tạm ${code}`}>
      <Link href={`/admin/cases/${grantRequest.caseId}`} className="self-start text-primary underline-offset-4 hover:underline">
        {`← Về vụ việc ${shortCode(grantRequest.caseId)}`}
      </Link>

      <div className="flex flex-wrap items-center gap-3">
        <StatusLabel label={status.label} tone={status.tone} />
        <p className="tabular-nums text-muted-foreground">{`Phiên bản ${grantRequest.revision}.`}</p>
      </div>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Thông tin yêu cầu</h2>
        <dl className="grid grid-cols-[12rem_minmax(0,1fr)] gap-x-4 gap-y-2">
          <dt className="text-muted-foreground">Mã yêu cầu</dt>
          <dd className="font-mono break-all">{grantRequest.id}</dd>
          <dt className="text-muted-foreground">Vụ việc liên quan</dt>
          <dd className="font-mono break-all">
            <Link href={`/admin/cases/${grantRequest.caseId}`} className="text-primary underline-offset-4 hover:underline">
              {grantRequest.caseId}
            </Link>
          </dd>
          <dt className="text-muted-foreground">Mã phiên bản học liệu</dt>
          <dd className="font-mono break-all">{grantRequest.materialVersionId}</dd>
          <dt className="text-muted-foreground">Mã người yêu cầu</dt>
          <dd className="font-mono break-all">{grantRequest.requesterId}</dd>
          <dt className="text-muted-foreground">Thời hạn đề nghị</dt>
          <dd className="tabular-nums">{formatDateTime(grantRequest.requestedUntil)}</dd>
          <dt className="text-muted-foreground">Mục đích</dt>
          <dd className="break-words whitespace-pre-line">{grantRequest.purpose}</dd>
        </dl>
      </section>

      {grantRequest.state === "PENDING" ? (
        <GrantApproveForm
          grantRequestId={grantRequest.id}
          caseId={grantRequest.caseId}
          etag={etag}
          requestedUntil={grantRequest.requestedUntil}
          approveAction={approveSupportAccessAction}
          revokeAction={revokeSupportAccessAction}
        />
      ) : (
        <Notice tone="info" message={`Yêu cầu quyền tạm đang ở trạng thái ${status.label}.`} />
      )}
    </AdminPage>
  );
}

/** AD07 active grant workspace view: verifies admin session and exposes VIEW_ORIGINAL + revoke. */
export async function SupportGrantView({ grantId }: { grantId: string }) {
  await verifyAdminSession();

  const back = (
    <Link href="/admin/cases" className="self-start text-primary underline-offset-4 hover:underline">
      ← Danh sách vụ việc
    </Link>
  );

  if (!UUID_RE.test(grantId)) {
    return (
      <AdminPage title="Quyền tạm đọc học liệu">
        {back}
        <StateMessage result={{ status: "not-found" }} />
      </AdminPage>
    );
  }

  return (
    <AdminPage title={`Quyền tạm ${shortCode(grantId)}`}>
      {back}
      <Notice
        tone="info"
        message="Chỉ xem được tài liệu gốc khi quyền tạm còn hiệu lực (tối đa 24 giờ), chưa bị thu hồi và học liệu chưa bị thu hồi/xóa. Mọi lần mở tài liệu đều được kiểm quyền và ghi nhật ký."
      />
      <section className="flex flex-col gap-3 rounded-lg border bg-background p-4">
        <h2 className="text-lg font-semibold">Xem tài liệu gốc (VIEW_ORIGINAL)</h2>
        <dl className="grid grid-cols-[10rem_minmax(0,1fr)] gap-x-4 gap-y-2 text-sm">
          <dt className="text-muted-foreground">Mã quyền tạm</dt>
          <dd className="font-mono break-all">{grantId}</dd>
        </dl>
        <div>
          <a
            href={`/admin/support-grants/${grantId}/original`}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
          >
            Xem tài liệu gốc (VIEW_ORIGINAL)
          </a>
        </div>
      </section>
      <GrantRevokeForm grantId={grantId} action={revokeSupportAccessAction} />
    </AdminPage>
  );
}
