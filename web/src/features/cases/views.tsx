import type { ApiClient } from "@tutorbridge/api-client";
import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { load, loadWithEtag, type LoadResult } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { hasCapability, UUID_RE } from "@/shared/lib/admin";
import { cn } from "@/shared/lib/utils";
import { getAdminSessionView, verifyAdminSession } from "@/shared/session/verify";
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
import { CaseAssigneeFilter } from "./case-filters";
import { CaseMessagesPanel } from "./case-messages-panel";
import { CaseTransitionForm } from "./case-transition-form";
import { GrantApproveForm } from "./grant-approve-form";
import { GrantRequestForm } from "./grant-request-form";
import { GrantRevokeForm } from "./grant-revoke-form";
import { LookupIdForm } from "./lookup-id-form";
import {
  CASE_FILTERS,
  CASE_QUEUES,
  caseCategoryLabel,
  caseDetailHref,
  caseFilterOf,
  caseListHref,
  caseQueueOf,
  caseStatusOf,
  defaultCaseQueue,
  defaultGrantUntilLocal,
  grantCapabilityLabel,
  grantRequestStatusOf,
  grantStatusOf,
  isGrantActive,
  shortCode,
  summaryOf,
  type CaseQueue,
  type CaseStateFilter,
  type SupportGrantRequestView,
  type SupportStaff,
} from "./status";

const PAGE_LIMIT = 50; // maxItems of SupportCasePage, SupportMessagePage, SupportGrantRequestPage, SupportStaffPage
const MAX_STAFF_PAGES = 5;

async function loadSupportStaff(api: ApiClient): Promise<LoadResult<SupportStaff[]>> {
  const staff: SupportStaff[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_STAFF_PAGES; page += 1) {
    const result = await load(
      api.GET("/admin/support-staff", {
        params: { query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
      }),
    );
    if (result.status !== "ok") {
      return result;
    }
    staff.push(...result.data.items);
    if (!result.data.nextCursor) {
      break;
    }
    cursor = result.data.nextCursor;
  }
  return { status: "ok", data: staff };
}

function buildStaffMap(staffResult: LoadResult<SupportStaff[]> | null): Map<string, string> {
  const map = new Map<string, string>();
  if (staffResult?.status === "ok") {
    for (const member of staffResult.data) {
      map.set(member.accountId, member.displayName);
    }
  }
  return map;
}

function formatAssignee(
  assigneeId: string | null,
  currentAccountId: string,
  staffMap: ReadonlyMap<string, string>,
): string {
  if (!assigneeId) return "Chưa phân công";
  const name = staffMap.get(assigneeId);
  if (assigneeId === currentAccountId) {
    return name ? `${name} (Bạn)` : "Bạn";
  }
  return name ? `${name} (${shortCode(assigneeId)})` : shortCode(assigneeId);
}

function CaseQueueTabs({
  current,
  state,
  canManageSupport,
}: {
  current: CaseQueue;
  state: CaseStateFilter;
  canManageSupport: boolean;
}) {
  const queues = CASE_QUEUES.filter((q) => !q.managerOnly || canManageSupport);
  return (
    <nav aria-label="Hàng chờ vụ việc" className="flex flex-wrap gap-2">
      {queues.map((q) => (
        <Link
          key={q.value}
          href={caseListHref({ queue: q.value, state })}
          aria-current={q.value === current ? "page" : undefined}
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm font-medium",
            q.value === current ? "border-primary bg-accent text-primary" : "text-foreground",
          )}
        >
          {q.label}
        </Link>
      ))}
    </nav>
  );
}

function CaseStateFilters({
  current,
  queue,
  assigneeId,
}: {
  current: CaseStateFilter;
  queue: CaseQueue;
  assigneeId?: string;
}) {
  return (
    <nav aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-2">
      {CASE_FILTERS.map((f) => (
        <Link
          key={f.label}
          href={caseListHref({ queue, state: f.value, assigneeId })}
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
  total,
  queue,
  filter,
  assigneeId,
  nextCursor,
}: {
  total: number;
  queue: CaseQueue;
  filter: CaseStateFilter;
  assigneeId?: string;
  nextCursor: string;
}) {
  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-muted-foreground tabular-nums">{`Đang hiện ${total} vụ việc.`}</p>
      <Link
        href={caseListHref({ queue, state: filter, assigneeId, cursor: nextCursor })}
        className="rounded-md border px-4 py-2 font-medium text-primary"
      >
        Xem thêm
      </Link>
    </div>
  );
}

/** AD06 server view: verifies admin session and loads support cases using queue, state, assigneeId and listSupportStaff. */
export async function CasesQueueView({
  queueParam,
  stateParam,
  assigneeIdParam,
  cursor,
}: {
  queueParam?: string | string[];
  stateParam?: string | string[];
  assigneeIdParam?: string | string[];
  cursor?: string;
}) {
  const session = await getAdminSessionView();
  const canManageSupport = hasCapability(session, "MANAGE_SUPPORT");
  const queue = caseQueueOf(queueParam) ?? defaultCaseQueue(canManageSupport);
  const filter = caseFilterOf(stateParam);
  const rawAssignee = typeof assigneeIdParam === "string" ? assigneeIdParam.trim() : "";
  const assigneeId = UUID_RE.test(rawAssignee) ? rawAssignee : undefined;
  const invalidAssigneeParam = Boolean(rawAssignee && !assigneeId);

  const api = await adminApi();
  const [result, staffResult] = await Promise.all([
    load(
      api.GET("/support/cases", {
        params: {
          query: {
            queue,
            ...(filter ? { state: filter } : {}),
            ...(assigneeId ? { assigneeId } : {}),
            limit: PAGE_LIMIT,
            ...(cursor ? { cursor } : {}),
          },
        },
      }),
    ),
    canManageSupport ? loadSupportStaff(api) : Promise.resolve(null),
  ]);

  const staffMap = buildStaffMap(staffResult);
  const hasFilters = Boolean(filter || assigneeId);

  return (
    <>
      <CaseQueueTabs current={queue} state={filter} canManageSupport={canManageSupport} />
      <CaseStateFilters current={filter} queue={queue} assigneeId={assigneeId} />
      {canManageSupport && staffResult?.status === "ok" ? (
        <CaseAssigneeFilter
          key={assigneeId ?? ""}
          queue={queue}
          state={filter}
          currentAssigneeId={assigneeId}
          currentAccountId={session.accountId}
          staff={staffResult.data}
        />
      ) : null}
      {canManageSupport && staffResult && staffResult.status !== "ok" ? (
        <Notice tone="warning" message="Không tải được danh sách nhân sự hỗ trợ để lọc theo người xử lý." />
      ) : null}
      {invalidAssigneeParam ? (
        <Notice
          tone="warning"
          message="Mã người xử lý trên đường dẫn chưa đúng định dạng UUID."
          action={
            <Link
              href={caseListHref({ queue, state: filter })}
              className="self-start rounded-md border px-3 py-1.5 text-sm font-medium text-primary"
            >
              Bỏ lọc người xử lý
            </Link>
          }
        />
      ) : null}
      {result.status !== "ok" ? (
        <StateMessage result={result} />
      ) : result.data.items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            message="Không có vụ việc nào khớp bộ lọc hiện tại."
            action={
              <Link
                href={caseListHref({ queue })}
                className="self-start rounded-md border px-3 py-1.5 text-sm font-medium text-primary"
              >
                Xóa bộ lọc
              </Link>
            }
          />
        ) : queue === "ASSIGNED_TO_ME" ? (
          <EmptyState message="Chưa có vụ việc hỗ trợ nào được giao cho bạn." />
        ) : (
          <EmptyState message="Chưa có vụ việc hỗ trợ nào trong hàng chờ này." />
        )
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {["Mã vụ việc", "Phân loại", "Trạng thái", "Người xử lý", "Ngày tạo", "Tóm tắt", "Phiên bản", "Thao tác"].map(
                    (column) => (
                      <th key={column} scope="col" className="px-3 py-2 font-semibold">
                        {column}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody>
                {result.data.items.map((c) => {
                  const status = caseStatusOf(c.state);
                  const code = shortCode(c.id);
                  const open = c.state !== "RESOLVED" && c.state !== "CLOSED";
                  return (
                    <tr key={c.id} className="border-t align-top">
                      <td className="px-3 py-2 font-mono">{code}</td>
                      <td className="px-3 py-2 break-words">{caseCategoryLabel(c.category)}</td>
                      <td className="px-3 py-2">
                        <StatusLabel label={status.label} tone={status.tone} />
                      </td>
                      <td className="px-3 py-2 break-words">
                        {formatAssignee(c.assigneeId, session.accountId, staffMap)}
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDateTime(c.createdAt)}</td>
                      <td className="max-w-md px-3 py-2 break-words">{summaryOf(c.description)}</td>
                      <td className="px-3 py-2 tabular-nums">{c.revision}</td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/admin/cases/${c.id}`}
                          aria-label={`${open ? "Mở" : "Xem"} vụ việc ${code}`}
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
              total={result.data.items.length}
              queue={queue}
              filter={filter}
              assigneeId={assigneeId}
              nextCursor={result.data.nextCursor}
            />
          ) : null}
        </>
      )}
    </>
  );
}

function CaseGrantRequestsList({
  caseId,
  msgCursor,
  grantRequestsResult,
}: {
  caseId: string;
  msgCursor?: string;
  grantRequestsResult: LoadResult<{ items: SupportGrantRequestView[]; nextCursor: string | null }>;
}) {
  if (grantRequestsResult.status !== "ok") {
    return <StateMessage result={grantRequestsResult} />;
  }
  if (grantRequestsResult.data.items.length === 0) {
    return <EmptyState message="Chưa có yêu cầu quyền tạm đọc học liệu nào cho vụ việc này." />;
  }
  return (
    <div className="flex flex-col gap-3">
      <ul className="flex flex-col gap-3">
        {grantRequestsResult.data.items.map(({ request: req, grant }) => {
          const reqStatus = grantRequestStatusOf(req.state);
          const grantStatus = grant ? grantStatusOf(grant) : null;
          const grantActive = grant ? isGrantActive(grant) : false;
          return (
            <li key={req.id} className="flex flex-col gap-3 rounded-lg border bg-background p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span id={`grant-req-${req.id}`} className="font-mono text-sm font-medium">
                    {`Yêu cầu ${shortCode(req.id)}`}
                  </span>
                  <StatusLabel label={reqStatus.label} tone={reqStatus.tone} />
                </div>
                <Link
                  href={`/admin/support-grants/requests/${req.id}`}
                  aria-describedby={`grant-req-${req.id}`}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  Mở yêu cầu quyền tạm
                </Link>
              </div>
              <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="text-muted-foreground">Học liệu</dt>
                <dd className="font-mono break-all">{req.materialVersionId}</dd>
                <dt className="text-muted-foreground">Thời hạn đề nghị</dt>
                <dd className="tabular-nums">{formatDateTime(req.requestedUntil)}</dd>
                <dt className="text-muted-foreground">Mục đích</dt>
                <dd className="break-words">{req.purpose}</dd>
              </dl>
              {grant && grantStatus ? (
                <div className="flex flex-col gap-2 rounded-md border bg-muted p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span id={`grant-code-${grant.id}`} className="font-mono text-sm font-medium">
                        {`Quyền tạm ${shortCode(grant.id)}`}
                      </span>
                      <StatusLabel label={grantStatus.label} tone={grantStatus.tone} />
                    </div>
                    <div className="flex flex-wrap gap-3">
                      {grantActive ? (
                        <a
                          href={`/admin/support-grants/${grant.id}/original`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-describedby={`grant-code-${grant.id}`}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Xem tài liệu gốc
                        </a>
                      ) : null}
                      <Link
                        href={`/admin/support-grants/${grant.id}`}
                        aria-describedby={`grant-code-${grant.id}`}
                        className="font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Quản lý / thu hồi quyền tạm
                      </Link>
                    </div>
                  </div>
                  <p className="text-sm text-muted-foreground tabular-nums">
                    {`Hiệu lực đến ${formatDateTime(grant.expiresAt)}${grant.revokedAt ? `, đã thu hồi lúc ${formatDateTime(grant.revokedAt)}` : ""}.`}
                  </p>
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
      {grantRequestsResult.data.nextCursor ? (
        <Link
          href={caseDetailHref(caseId, { msgCursor, grantCursor: grantRequestsResult.data.nextCursor })}
          className="self-start rounded-md border px-4 py-2 text-sm font-medium text-primary"
        >
          Xem thêm yêu cầu quyền tạm
        </Link>
      ) : null}
    </div>
  );
}

/** AD07 server view: verifies admin session and loads case detail, messages, grant requests, and support staff. */
export async function CaseDetailView({
  caseId,
  msgCursor,
  grantCursor,
}: {
  caseId: string;
  msgCursor?: string;
  grantCursor?: string;
}) {
  const session = await getAdminSessionView();
  const canManageSupport = hasCapability(session, "MANAGE_SUPPORT");
  const canAudit = hasCapability(session, "AUDIT");

  const back = (
    <Link href="/admin/cases" className="self-start text-primary underline-offset-4 hover:underline">
      ← Danh sách vụ việc
    </Link>
  );

  if (!UUID_RE.test(caseId)) {
    return (
      <AdminPage title="Xử lý vụ việc">
        {back}
        <StateMessage result={{ status: "not-found" }} />
      </AdminPage>
    );
  }

  const api = await adminApi();
  const caseResult = await loadWithEtag(api.GET("/support/cases/{caseId}", { params: { path: { caseId } } }));

  if (caseResult.status !== "ok") {
    return (
      <AdminPage title="Xử lý vụ việc">
        {back}
        <StateMessage result={caseResult} />
      </AdminPage>
    );
  }

  const [messagesResult, grantRequestsResult, staffResult] = await Promise.all([
    load(
      api.GET("/support/cases/{caseId}/messages", {
        params: { path: { caseId }, query: { limit: PAGE_LIMIT, ...(msgCursor ? { cursor: msgCursor } : {}) } },
      }),
    ),
    load(
      api.GET("/support/cases/{caseId}/grant-requests", {
        params: { path: { caseId }, query: { limit: PAGE_LIMIT, ...(grantCursor ? { cursor: grantCursor } : {}) } },
      }),
    ),
    canManageSupport ? loadSupportStaff(api) : Promise.resolve(null),
  ]);

  const { data: supportCase, etag } = caseResult.data;
  const staffMap = buildStaffMap(staffResult);
  const code = shortCode(supportCase.id);
  const status = caseStatusOf(supportCase.state);
  const defaultUntilLocal = defaultGrantUntilLocal(4);

  const distinctGrantOwners =
    grantRequestsResult.status === "ok"
      ? Array.from(
          new Set(
            grantRequestsResult.data.items
              .map((item) => item.grant?.approvedBy)
              .filter((id): id is string => Boolean(id && id !== supportCase.reporterId)),
          ),
        )
      : [];

  return (
    <AdminPage title={`Xử lý vụ việc ${code}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        {back}
        {canAudit ? (
          <Link
            href={`/admin/audit?objectId=${encodeURIComponent(supportCase.id)}`}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Xem nhật ký kiểm toán vụ việc
          </Link>
        ) : null}
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <StatusLabel label={status.label} tone={status.tone} />
            <p className="tabular-nums text-muted-foreground">
              {`Phiên bản ${supportCase.revision}, tạo lúc ${formatDateTime(supportCase.createdAt)}, cập nhật lúc ${formatDateTime(supportCase.updatedAt)}.`}
            </p>
          </div>

          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Thông tin vụ việc</h2>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[11rem_minmax(0,1fr)]">
              <dt className="text-muted-foreground">Mã vụ việc</dt>
              <dd className="font-mono break-all">{supportCase.id}</dd>
              <dt className="text-muted-foreground">Phân loại</dt>
              <dd className="break-words">{caseCategoryLabel(supportCase.category)}</dd>
              <dt className="text-muted-foreground">Người xử lý</dt>
              <dd className="break-words">{formatAssignee(supportCase.assigneeId, session.accountId, staffMap)}</dd>
              <dt className="text-muted-foreground">Mã người báo cáo</dt>
              <dd className="font-mono break-all">{supportCase.reporterId}</dd>
              <dt className="text-muted-foreground">Lớp liên quan</dt>
              <dd className="font-mono break-all">{supportCase.relatedClassId ?? "Không gắn lớp"}</dd>
              <dt className="text-muted-foreground">Ngày tạo</dt>
              <dd className="tabular-nums">{formatDateTime(supportCase.createdAt)}</dd>
              <dt className="text-muted-foreground">Cập nhật gần nhất</dt>
              <dd className="tabular-nums">{formatDateTime(supportCase.updatedAt)}</dd>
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

          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Tài khoản liên quan và hạn chế</h2>
            <p className="text-sm text-muted-foreground">
              Mở hồ sơ hạn chế tài khoản từ vụ việc này để xem lớp bị ảnh hưởng, khóa hoặc mở khóa theo đúng quyền vụ việc.
            </p>
            <div className="flex flex-wrap gap-3">
              <Link
                href={`/admin/accounts/${supportCase.reporterId}?caseId=${encodeURIComponent(supportCase.id)}`}
                className="rounded-md border px-3 py-2 text-sm font-medium text-primary"
              >
                {`Xem / hạn chế tài khoản người báo (${shortCode(supportCase.reporterId)})`}
              </Link>
              {distinctGrantOwners.map((ownerId) => (
                <Link
                  key={ownerId}
                  href={`/admin/accounts/${ownerId}?caseId=${encodeURIComponent(supportCase.id)}`}
                  className="rounded-md border px-3 py-2 text-sm font-medium text-primary"
                >
                  {`Xem / hạn chế chủ nguồn (${shortCode(ownerId)})`}
                </Link>
              ))}
              {supportCase.relatedClassId ? (
                <Link
                  href={`/admin/accounts?caseId=${encodeURIComponent(supportCase.id)}`}
                  className="rounded-md border px-3 py-2 text-sm font-medium text-primary"
                >
                  Tra cứu thành viên lớp để xem hạn chế
                </Link>
              ) : null}
            </div>
            <LookupIdForm
              id="case-lookup-account"
              label="Mở tài khoản khác trong vụ việc (UUID)"
              hint="Nhập UUID tài khoản liên quan (như gia sư hoặc phụ huynh của lớp liên quan) để mở hồ sơ hạn chế gắn với vụ việc này."
              buttonLabel="Mở hồ sơ hạn chế tài khoản"
              basePath="/admin/accounts"
              queryParams={{ caseId: supportCase.id }}
            />
          </section>

          <CaseMessagesPanel
            caseId={supportCase.id}
            etag={etag}
            reporterId={supportCase.reporterId}
            grantCursor={grantCursor}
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
            <div className="flex flex-col gap-3">
              <h3 className="font-semibold">Danh sách yêu cầu và quyền tạm trong vụ việc</h3>
              <CaseGrantRequestsList
                caseId={supportCase.id}
                msgCursor={msgCursor}
                grantRequestsResult={grantRequestsResult}
              />
            </div>
          </section>
        </div>

        <aside className="flex flex-col gap-6">
          {canManageSupport && staffResult ? (
            <CaseAssignmentForm
              caseId={supportCase.id}
              etag={etag}
              currentAssigneeId={supportCase.assigneeId}
              currentAccountId={session.accountId}
              staffResult={staffResult}
              action={assignSupportCaseAction}
            />
          ) : (
            <Notice
              tone="info"
              message="Chỉ nhân sự điều phối hỗ trợ mới được phân công hoặc đổi người xử lý."
            />
          )}
          {supportCase.assigneeId === null ? (
            <Notice
              tone="info"
              message="Vụ việc chưa có người xử lý; cần phân công người phụ trách trước khi xử lý tiếp."
            />
          ) : supportCase.assigneeId !== session.accountId ? (
            <Notice
              tone="info"
              message="Vụ việc này hiện được giao cho người xử lý khác; chỉ người được giao mới chuyển trạng thái, phản hồi hoặc xin quyền đọc học liệu trừ khi được phân công lại."
            />
          ) : null}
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

  const backToCases = (
    <Link href="/admin/cases" className="self-start text-primary underline-offset-4 hover:underline">
      ← Danh sách vụ việc
    </Link>
  );

  if (!UUID_RE.test(grantRequestId)) {
    return (
      <AdminPage title="Yêu cầu quyền tạm">
        {backToCases}
        <StateMessage result={{ status: "not-found" }} />
      </AdminPage>
    );
  }

  const result = await loadWithEtag(
    (await adminApi()).GET("/support/grant-requests/{grantRequestId}", {
      params: { path: { grantRequestId } },
    }),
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
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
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

/** AD07 active grant workspace view: verifies admin session, loads getSupportGrant with ETag, exposes VIEW_ORIGINAL and revoke. */
export async function SupportGrantView({ grantId }: { grantId: string }) {
  const session = await getAdminSessionView();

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

  const result = await loadWithEtag(
    (await adminApi()).GET("/support/grants/{grantId}", {
      params: { path: { grantId } },
    }),
  );

  if (result.status !== "ok") {
    return (
      <AdminPage title="Quyền tạm đọc học liệu">
        {back}
        <StateMessage result={result} />
      </AdminPage>
    );
  }

  const { data: grant, etag } = result.data;
  const status = grantStatusOf(grant);
  const isActive = isGrantActive(grant);

  return (
    <AdminPage title={`Quyền tạm ${shortCode(grant.id)}`}>
      {back}
      <div className="flex flex-wrap items-center gap-3">
        <StatusLabel label={status.label} tone={status.tone} />
        <p className="tabular-nums text-muted-foreground">{`Phiên bản ${grant.revision}.`}</p>
      </div>

      <Notice
        tone="info"
        message="Chỉ xem được tài liệu gốc khi quyền tạm còn hiệu lực (tối đa 24 giờ), chưa bị thu hồi và học liệu chưa bị thu hồi/xóa. Mọi lần mở tài liệu đều được kiểm quyền và ghi nhật ký."
      />
      {grant.revokedAt === null && isActive && grant.granteeId !== session.accountId ? (
        <Notice
          tone="info"
          message="Chỉ người được cấp quyền tạm mới mở xem trực tiếp tài liệu gốc khi quyền còn hiệu lực."
        />
      ) : null}

      <section className="flex flex-col gap-3 rounded-lg border bg-background p-4">
        <h2 className="text-lg font-semibold">Thông tin quyền tạm</h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Mã quyền tạm</dt>
          <dd className="font-mono break-all">{grant.id}</dd>
          <dt className="text-muted-foreground">Yêu cầu nguồn</dt>
          <dd className="font-mono break-all">
            <Link
              href={`/admin/support-grants/requests/${grant.requestId}`}
              className="text-primary underline-offset-4 hover:underline"
            >
              {grant.requestId}
            </Link>
          </dd>
          <dt className="text-muted-foreground">Người được cấp</dt>
          <dd className="font-mono break-all">{grant.granteeId}</dd>
          <dt className="text-muted-foreground">Chủ nguồn chấp thuận</dt>
          <dd className="font-mono break-all">{grant.approvedBy}</dd>
          <dt className="text-muted-foreground">Phạm vi</dt>
          <dd>{grantCapabilityLabel(grant.capability)}</dd>
          <dt className="text-muted-foreground">Hiệu lực đến</dt>
          <dd className="tabular-nums">{formatDateTime(grant.expiresAt)}</dd>
          {grant.revokedAt ? (
            <>
              <dt className="text-muted-foreground">Đã thu hồi lúc</dt>
              <dd className="tabular-nums">{formatDateTime(grant.revokedAt)}</dd>
            </>
          ) : null}
        </dl>
        {isActive ? (
          <div>
            <a
              href={`/admin/support-grants/${grant.id}/original`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground"
            >
              Xem tài liệu gốc
            </a>
          </div>
        ) : (
          <Notice
            tone="warning"
            message={
              grant.revokedAt !== null
                ? "Quyền tạm này đã bị thu hồi; mọi lần đọc bản gốc đều bị chặn."
                : "Quyền tạm này đã hết hạn 24 giờ; mọi lần đọc bản gốc đều bị chặn."
            }
          />
        )}
      </section>

      {grant.revokedAt === null ? (
        <GrantRevokeForm
          grantId={grant.id}
          initialEtag={etag}
          refreshOnConfirm={true}
          action={revokeSupportAccessAction}
        />
      ) : null}
    </AdminPage>
  );
}
