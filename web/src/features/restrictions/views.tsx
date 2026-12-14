import Link from "next/link";
import { loadWithEtag } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { hasCapability, UUID_RE } from "@/shared/lib/admin";
import { getAdminSessionView, verifyAdminSession } from "@/shared/session/verify";
import { AdminPage, StateMessage } from "@/shared/ui/admin-page";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import { AccountLookupForm } from "./account-lookup-form";
import { AccountRestrictionForm } from "./account-restriction-form";
import { lockAccountAction, unlockAccountAction } from "./actions";
import { accountRoleLabel, accountStatusOf, shortCode } from "./status";

function AccountBackLinks({ validCaseId }: { validCaseId?: string }) {
  return (
    <div className="flex flex-wrap gap-4">
      {validCaseId ? (
        <Link href={`/admin/cases/${validCaseId}`} className="text-primary underline-offset-4 hover:underline">
          {`← Về vụ việc ${shortCode(validCaseId)}`}
        </Link>
      ) : null}
      <Link href="/admin/cases" className="text-primary underline-offset-4 hover:underline">
        ← Danh sách vụ việc
      </Link>
    </div>
  );
}

/** AD05 lookup server view: verifies admin session and exposes account UUID lookup for class members. */
export async function AccountLookupView({ caseIdParam }: { caseIdParam?: string }) {
  await verifyAdminSession();
  const validCaseId = caseIdParam && UUID_RE.test(caseIdParam.trim()) ? caseIdParam.trim() : undefined;
  const invalidCaseParam = Boolean(caseIdParam && caseIdParam.trim().length > 0 && !validCaseId);

  return (
    <AdminPage title="Hạn chế tài khoản">
      <AccountBackLinks validCaseId={validCaseId} />
      {invalidCaseParam ? (
        <Notice
          tone="warning"
          message="Mã vụ việc trên đường dẫn không đúng định dạng UUID nên chưa được điền sẵn."
        />
      ) : null}
      <Notice
        tone="info"
        message="Không có danh sách thành viên lớp toàn cục. Với thành viên lớp liên quan trong vụ việc, nhập mã tài khoản (UUID) bên dưới để máy chủ tự kiểm tra quyền và quan hệ lớp."
      />
      <AccountLookupForm caseId={validCaseId} />
    </AdminPage>
  );
}

/** AD05 server view: verifies admin session and loads AdminAccountView with ETag for If-Match. */
export async function AccountRestrictionView({
  accountId,
  caseIdParam,
}: {
  accountId: string;
  caseIdParam?: string;
}) {
  const session = await getAdminSessionView();
  const validCaseId = caseIdParam && UUID_RE.test(caseIdParam.trim()) ? caseIdParam.trim() : undefined;
  const invalidCaseParam = Boolean(caseIdParam && caseIdParam.trim().length > 0 && !validCaseId);

  const navLinks = <AccountBackLinks validCaseId={validCaseId} />;
  const switchLookup = (
    <AccountLookupForm
      key={accountId}
      caseId={validCaseId}
      heading="Kiểm tra hoặc mở tài khoản khác trong lớp liên quan"
      hint="Nhập UUID thành viên lớp liên quan (phụ huynh hoặc gia sư). Máy chủ tự kiểm tra tài khoản đó có thuộc lớp của vụ việc không."
    />
  );

  if (!UUID_RE.test(accountId)) {
    return (
      <AdminPage title="Hạn chế tài khoản">
        {navLinks}
        <StateMessage result={{ status: "not-found" }} />
        {switchLookup}
      </AdminPage>
    );
  }

  const result = await loadWithEtag(
    (await adminApi()).GET("/admin/accounts/{accountId}", {
      params: { path: { accountId } },
    }),
  );

  if (result.status !== "ok") {
    return (
      <AdminPage title="Hạn chế tài khoản">
        {navLinks}
        <StateMessage result={result} />
        {switchLookup}
      </AdminPage>
    );
  }

  const { data: account, etag } = result.data;
  const status = accountStatusOf(account.status);
  const requiresCaseId = !hasCapability(session, "MANAGE_SUPPORT");

  return (
    <AdminPage title={`Hạn chế tài khoản ${shortCode(account.accountId)}`}>
      {navLinks}

      <div className="flex flex-wrap items-center gap-3">
        <StatusLabel label={status.label} tone={status.tone} />
        <p className="tabular-nums text-muted-foreground">{`Phiên bản ${account.revision}.`}</p>
      </div>

      {invalidCaseParam ? (
        <Notice
          tone="warning"
          message="Mã vụ việc trên đường dẫn không đúng định dạng UUID nên chưa được điền sẵn."
        />
      ) : null}

      <Notice
        tone="warning"
        message="Khóa tài khoản sẽ thu hồi ngay mọi phiên đăng nhập hiện tại và loại hồ sơ khỏi gợi ý mới. Lớp học hiện hữu, lịch buổi và lịch sử giao dịch vẫn được giữ nguyên; các lớp liên quan sẽ nhận cảnh báo và đầu mối hỗ trợ."
      />

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-semibold">Thông tin tài khoản và tác động lớp học</h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[12rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Mã tài khoản</dt>
          <dd className="font-mono break-all">{account.accountId}</dd>
          <dt className="text-muted-foreground">Vai trò</dt>
          <dd>{accountRoleLabel(account.role)}</dd>
          <dt className="text-muted-foreground">Trạng thái</dt>
          <dd>
            <StatusLabel label={status.label} tone={status.tone} />
          </dd>
          <dt className="text-muted-foreground">Lớp đang hoạt động</dt>
          <dd className="tabular-nums">
            {account.activeClassCount > 0
              ? `${account.activeClassCount} lớp (giữ nguyên lớp, lịch và lịch sử giao dịch; sẽ nhận cảnh báo và đầu mối hỗ trợ nếu khóa)`
              : "0 lớp đang hoạt động"}
          </dd>
          {account.role === "TUTOR" ? (
            <>
              <dt className="text-muted-foreground">Hồ sơ gia sư</dt>
              <dd>
                {account.status === "LOCKED"
                  ? "Đang ẩn khỏi gợi ý ghép lớp mới trong lúc tài khoản bị khóa"
                  : "Chưa bị ẩn vì khóa tài khoản; nếu khóa sẽ tự động loại khỏi gợi ý mới"}
              </dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">Phiên bản</dt>
          <dd className="tabular-nums">{account.revision}</dd>
          {validCaseId ? (
            <>
              <dt className="text-muted-foreground">Vụ việc căn cứ</dt>
              <dd className="font-mono break-all">
                <Link href={`/admin/cases/${validCaseId}`} className="text-primary underline-offset-4 hover:underline">
                  {validCaseId}
                </Link>
              </dd>
            </>
          ) : null}
        </dl>
      </section>

      <AccountRestrictionForm
        accountId={account.accountId}
        accountRole={account.role}
        accountStatus={account.status}
        etag={etag}
        initialCaseId={validCaseId}
        requiresCaseId={requiresCaseId}
        lockAction={lockAccountAction}
        unlockAction={unlockAccountAction}
      />

      {switchLookup}
    </AdminPage>
  );
}
