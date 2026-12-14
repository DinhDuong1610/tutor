import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { load, loadWithEtag } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { hasCapability, UUID_RE } from "@/shared/lib/admin";
import { cn } from "@/shared/lib/utils";
import { getAdminSessionView, verifyAdminSession } from "@/shared/session/verify";
import { AdminPage, EmptyState, StateMessage } from "@/shared/ui/admin-page";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import {
  holdMinimalPrivacyDataAction,
  releaseMinimalPrivacyHoldAction,
  retryPrivacyStoresAction,
} from "./actions";
import { PrivacyHoldForm } from "./privacy-hold-form";
import { PrivacyReleaseHoldForm } from "./privacy-release-hold-form";
import { PrivacyRetryForm } from "./privacy-retry-form";
import {
  defaultHoldReviewLocal,
  isPrivacyHoldReleased,
  PRIVACY_SCOPE_FILTERS,
  PRIVACY_STATE_FILTERS,
  privacyHoldStatusOf,
  privacyListHref,
  privacyRequestStatusOf,
  privacyScopeFilterOf,
  privacyScopeLabel,
  privacyStateFilterOf,
  privacyStoreLabel,
  privacyStoreStatusOf,
  shortCode,
  summarizeHolds,
  summarizeStores,
  type PrivacyScopeFilter,
  type PrivacyStateFilter,
} from "./status";

const PAGE_LIMIT = 50; // maxItems of PrivacyRequestPage

function PrivacyStateFilters({
  currentState,
  currentScope,
}: {
  currentState: PrivacyStateFilter;
  currentScope: PrivacyScopeFilter;
}) {
  return (
    <nav aria-label="Lọc theo trạng thái yêu cầu xóa" className="flex flex-wrap gap-2">
      {PRIVACY_STATE_FILTERS.map((f) => (
        <Link
          key={f.label}
          href={privacyListHref({ state: f.value, scope: currentScope })}
          aria-current={f.value === currentState ? "page" : undefined}
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm font-medium",
            f.value === currentState ? "border-primary bg-accent text-primary" : "text-foreground",
          )}
        >
          {f.label}
        </Link>
      ))}
    </nav>
  );
}

function PrivacyScopeFilters({
  currentState,
  currentScope,
}: {
  currentState: PrivacyStateFilter;
  currentScope: PrivacyScopeFilter;
}) {
  return (
    <nav aria-label="Lọc theo phạm vi dữ liệu" className="flex flex-wrap gap-2">
      {PRIVACY_SCOPE_FILTERS.map((f) => (
        <Link
          key={f.label}
          href={privacyListHref({ state: currentState, scope: f.value })}
          aria-current={f.value === currentScope ? "page" : undefined}
          className={cn(
            "rounded-md border px-3 py-1.5 text-sm font-medium",
            f.value === currentScope ? "border-primary bg-accent text-primary" : "text-foreground",
          )}
        >
          {f.label}
        </Link>
      ))}
    </nav>
  );
}

/** AD09 server view: verifies admin session and queries listPrivacyRequests with state & scope filters. */
export async function PrivacyQueueView({
  stateParam,
  scopeParam,
  cursor,
}: {
  stateParam?: string | string[];
  scopeParam?: string | string[];
  cursor?: string;
}) {
  await verifyAdminSession();
  const state = privacyStateFilterOf(stateParam);
  const scope = privacyScopeFilterOf(scopeParam);
  const hasFilters = Boolean(state || scope);

  const result = await load(
    (await adminApi()).GET("/privacy/requests", {
      params: {
        query: {
          limit: PAGE_LIMIT,
          ...(state ? { state } : {}),
          ...(scope ? { scope } : {}),
          ...(cursor ? { cursor } : {}),
        },
      },
    }),
  );

  return (
    <>
      <div className="flex flex-col gap-2">
        <PrivacyStateFilters currentState={state} currentScope={scope} />
        <PrivacyScopeFilters currentState={state} currentScope={scope} />
      </div>

      {result.status !== "ok" ? (
        <StateMessage result={result} />
      ) : result.data.items.length === 0 ? (
        hasFilters ? (
          <EmptyState
            message="Không có yêu cầu thu hồi hoặc xóa dữ liệu nào khớp bộ lọc hiện tại."
            action={
              <Link href="/admin/privacy" className="self-start rounded-md border px-3 py-1.5 text-sm font-medium text-primary">
                Xóa bộ lọc
              </Link>
            }
          />
        ) : (
          <EmptyState message="Chưa có yêu cầu thu hồi hoặc xóa dữ liệu nào." />
        )
      ) : (
        <>
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {[
                    "Mã yêu cầu",
                    "Phạm vi & đối tượng",
                    "Trạng thái",
                    "Ngày gửi",
                    "Đã chặn quyền lúc",
                    "Hạn xóa kho (7 ngày)",
                    "Hạn sao lưu",
                    "Tiến độ kho",
                    "Thao tác",
                  ].map((column) => (
                    <th key={column} scope="col" className="px-3 py-2 font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {result.data.items.map((req) => {
                  const status = privacyRequestStatusOf(req.state);
                  const summary = summarizeStores(req.stores);
                  const holdSummary = summarizeHolds(req.holds);
                  const code = shortCode(req.id);
                  return (
                    <tr key={req.id} className="border-t align-top">
                      <td className="px-3 py-2 font-mono">{code}</td>
                      <td className="px-3 py-2">
                        <div className="flex flex-col">
                          <span className="font-medium">{privacyScopeLabel(req.scope)}</span>
                          <span className="font-mono text-xs text-muted-foreground">{shortCode(req.subjectId)}</span>
                        </div>
                      </td>
                      <td className="px-3 py-2">
                        <StatusLabel label={status.label} tone={status.tone} />
                      </td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDateTime(req.requestedAt)}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDateTime(req.blockedAt)}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">{formatDateTime(req.activeDueAt)}</td>
                      <td className="px-3 py-2 whitespace-nowrap tabular-nums">
                        {req.backupExpiryAt ? formatDateTime(req.backupExpiryAt) : "Chưa ấn định"}
                      </td>
                      <td className="px-3 py-2 tabular-nums">
                        <span>{`${summary.succeeded}/${summary.total} kho đã xóa`}</span>
                        {summary.failed > 0 ? (
                          <span className="block text-destructive">{`${summary.failed} kho lỗi`}</span>
                        ) : null}
                        {summary.held > 0 ? (
                          <span className="block text-warning">{`${summary.held} giữ tối thiểu`}</span>
                        ) : null}
                        {holdSummary.overdue > 0 ? (
                          <span className="block font-medium text-warning">
                            {holdSummary.overdue > 1 ? `Quá hạn rà lại (${holdSummary.overdue})` : "Quá hạn rà lại"}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-3 py-2">
                        <Link
                          href={`/admin/privacy/${req.id}`}
                          aria-label={`Mở yêu cầu xóa ${code}`}
                          className="font-medium text-primary underline-offset-4 hover:underline"
                        >
                          Mở
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="flex flex-col items-start gap-2">
            <p className="text-sm text-muted-foreground tabular-nums">{`Đang hiện ${result.data.items.length} yêu cầu.`}</p>
            {result.data.nextCursor ? (
              <Link
                href={privacyListHref({ state, scope, cursor: result.data.nextCursor })}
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

/** AD09 detail server view: verifies admin session and loads PrivacyRequest with ETag for hold/retry. */
export async function PrivacyRequestDetailView({ requestId }: { requestId: string }) {
  const session = await getAdminSessionView();
  const canPrivacy = hasCapability(session, "PRIVACY");
  const canAudit = hasCapability(session, "AUDIT");

  const back = (
    <Link href="/admin/privacy" className="self-start text-primary underline-offset-4 hover:underline">
      ← Danh sách yêu cầu xóa
    </Link>
  );

  if (!UUID_RE.test(requestId)) {
    return (
      <AdminPage title="Xử lý yêu cầu xóa dữ liệu">
        {back}
        <StateMessage result={{ status: "not-found" }} />
      </AdminPage>
    );
  }

  const result = await loadWithEtag(
    (await adminApi()).GET("/privacy/requests/{requestId}", {
      params: { path: { requestId } },
    }),
  );

  if (result.status !== "ok") {
    return (
      <AdminPage title="Xử lý yêu cầu xóa dữ liệu">
        {back}
        <StateMessage result={result} />
      </AdminPage>
    );
  }

  const { data: req, etag } = result.data;
  const code = shortCode(req.id);
  const status = privacyRequestStatusOf(req.state);
  const summary = summarizeStores(req.stores);
  const holdSummary = summarizeHolds(req.holds);
  const hasFailedStore = summary.failed > 0 || req.state === "PARTIAL_FAILURE";
  const hasMinimalHold = holdSummary.active > 0 || summary.held > 0;
  const hasOverdueHold = holdSummary.overdue > 0;
  const defaultReviewLocal = defaultHoldReviewLocal(14);

  return (
    <AdminPage title={`Xử lý yêu cầu xóa ${code}`}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        {back}
        {canAudit ? (
          <Link
            href={`/admin/audit?objectId=${encodeURIComponent(req.id)}`}
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Xem nhật ký kiểm toán yêu cầu
          </Link>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <StatusLabel label={status.label} tone={status.tone} />
        <p className="tabular-nums text-muted-foreground">{`Phiên bản ${req.revision} · Tiến độ ${summary.succeeded}/${summary.total} kho đã xóa.`}</p>
      </div>

      <Notice
        tone="info"
        message="Quyền truy cập đã bị chặn ngay tại thời điểm tiếp nhận. Yêu cầu chỉ tự chuyển Đã đóng khi mọi kho đều Đã xóa hoặc Giữ tối thiểu và đã qua hạn sao lưu; bản sao lưu khôi phục phải áp lại nhật ký xóa trước khi mở dịch vụ."
      />

      {hasFailedStore ? (
        <Notice
          tone="warning"
          message="Có kho xóa chưa thành công. Quyền truy cập dữ liệu vẫn bị chặn; kiểm tra mã lỗi bên dưới và thử lại các kho lỗi."
        />
      ) : null}

      {hasMinimalHold ? (
        <Notice
          tone="warning"
          message="Đang giữ tối thiểu phần dữ liệu có căn cứ. Quyền truy cập của người dùng không được khôi phục."
        />
      ) : null}

      {hasOverdueHold ? (
        <Notice
          tone="warning"
          message="Có quyết định giữ tối thiểu đã quá hạn rà lại. Dữ liệu vẫn được giữ nguyên cho tới khi nhân sự phụ trách quyền riêng tư giải phóng hoặc đặt quyết định giữ tối thiểu mới."
        />
      ) : null}

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Thông tin và mốc thời gian</h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Mã yêu cầu</dt>
          <dd className="font-mono break-all">{req.id}</dd>
          <dt className="text-muted-foreground">Phạm vi xóa</dt>
          <dd>{privacyScopeLabel(req.scope)}</dd>
          <dt className="text-muted-foreground">Mã đối tượng</dt>
          <dd className="font-mono break-all">{req.subjectId}</dd>
          <dt className="text-muted-foreground">Mã người yêu cầu</dt>
          <dd className="font-mono break-all">{req.requesterId}</dd>
          <dt className="text-muted-foreground">Ngày gửi</dt>
          <dd className="tabular-nums">{formatDateTime(req.requestedAt)}</dd>
          <dt className="text-muted-foreground">Đã chặn quyền lúc</dt>
          <dd className="tabular-nums">{formatDateTime(req.blockedAt)}</dd>
          <dt className="text-muted-foreground">Hạn xóa kho hoạt động (7 ngày)</dt>
          <dd className="tabular-nums">{formatDateTime(req.activeDueAt)}</dd>
          <dt className="text-muted-foreground">Hạn sao lưu</dt>
          <dd className="tabular-nums">{req.backupExpiryAt ? formatDateTime(req.backupExpiryAt) : "Chưa ấn định"}</dd>
        </dl>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Theo dõi 6 kho lưu trữ</h2>
        {req.stores.length === 0 ? (
          <EmptyState message="Chưa có thông tin tiến độ kho lưu trữ." />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  {["Kho lưu trữ", "Trạng thái", "Mã lỗi gần nhất"].map((column) => (
                    <th key={column} scope="col" className="px-3 py-2 font-semibold">
                      {column}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {req.stores.map((store) => {
                  const storeStatus = privacyStoreStatusOf(store.state);
                  return (
                    <tr key={store.store} className="border-t align-top">
                      <td className="px-3 py-2 font-medium break-words">{privacyStoreLabel(store.store)}</td>
                      <td className="px-3 py-2">
                        <StatusLabel label={storeStatus.label} tone={storeStatus.tone} />
                      </td>
                      <td className="px-3 py-2 font-mono break-all">{store.lastErrorCode ?? "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {canPrivacy && hasFailedStore && req.state !== "CLOSED" ? (
        <PrivacyRetryForm requestId={req.id} etag={etag} action={retryPrivacyStoresAction} />
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Quyết định giữ tối thiểu hiện có</h2>
        {req.holds.length === 0 ? (
          <EmptyState message="Chưa có quyết định giữ tối thiểu nào cho yêu cầu này." />
        ) : (
          <ul className="flex flex-col gap-3">
            {req.holds.map((hold) => {
              const holdCode = shortCode(hold.id);
              const holdStatus = privacyHoldStatusOf(hold);
              const released = isPrivacyHoldReleased(hold);
              return (
                <li key={hold.id} className="flex flex-col gap-3 rounded-lg border bg-background p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span id={`hold-id-${hold.id}`} className="font-mono text-sm font-medium">
                        {`Giữ tối thiểu ${holdCode}`}
                      </span>
                      <StatusLabel label={holdStatus.label} tone={holdStatus.tone} />
                    </div>
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {`Thông báo lúc ${formatDateTime(hold.notifiedAt)}`}
                    </span>
                  </div>
                  <dl className="grid grid-cols-1 gap-x-4 gap-y-1 text-sm sm:grid-cols-[12rem_minmax(0,1fr)]">
                    <dt className="text-muted-foreground">Ngày rà lại</dt>
                    <dd className="tabular-nums">{formatDateTime(hold.reviewAt)}</dd>
                    {released && hold.releasedAt ? (
                      <>
                        <dt className="text-muted-foreground">Thời điểm giải phóng</dt>
                        <dd className="tabular-nums">{formatDateTime(hold.releasedAt)}</dd>
                      </>
                    ) : null}
                    <dt className="text-muted-foreground">Phạm vi giữ tối thiểu</dt>
                    <dd className="break-words whitespace-pre-line">{hold.minimalScope}</dd>
                    <dt className="text-muted-foreground">Lý do</dt>
                    <dd className="break-words whitespace-pre-line">{hold.reason}</dd>
                  </dl>
                  {!released && canPrivacy ? (
                    <PrivacyReleaseHoldForm
                      requestId={req.id}
                      holdId={hold.id}
                      etag={etag}
                      action={releaseMinimalPrivacyHoldAction}
                    />
                  ) : null}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {canPrivacy ? (
        <PrivacyHoldForm
          requestId={req.id}
          etag={etag}
          requestState={req.state}
          defaultReviewAtLocal={defaultReviewLocal}
          action={holdMinimalPrivacyDataAction}
        />
      ) : (
        <Notice
          tone="info"
          message="Chỉ nhân sự phụ trách quyền riêng tư mới có quyền thử lại kho lỗi, đặt hoặc giải phóng quyết định giữ tối thiểu."
        />
      )}
    </AdminPage>
  );
}
