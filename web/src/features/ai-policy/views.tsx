import { formatVnd } from "@tutorbridge/shared";
import Link from "next/link";
import { loadWithEtag } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { hasCapability } from "@/shared/lib/admin";
import { getAdminSessionView } from "@/shared/session/verify";
import { AdminPage, StateMessage } from "@/shared/ui/admin-page";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import { updateAiPolicyAction } from "./actions";
import { AiPolicyForm } from "./ai-policy-form";
import { aiEnabledStatusOf, budgetRemainingVnd } from "./status";

/** AD08 server view: verifies admin session and loads getAiPolicy with ETag for If-Match. */
export async function AiPolicyView() {
  const session = await getAdminSessionView();
  const result = await loadWithEtag((await adminApi()).GET("/admin/ai-policy"));

  if (result.status !== "ok") {
    return (
      <AdminPage title="Cấu hình AI và hạn mức">
        <StateMessage result={result} />
      </AdminPage>
    );
  }

  const { data: policy, etag } = result.data;
  const status = aiEnabledStatusOf(policy.enabled);
  const remaining = budgetRemainingVnd(policy);
  const budgetReached = policy.moneyCapVnd !== null && policy.spentVnd >= policy.moneyCapVnd;
  const canAudit = hasCapability(session, "AUDIT");
  const isUnconfigured = policy.version === "UNCONFIGURED";
  const versionDisplay = isUnconfigured ? "Chưa có phiên bản cấu hình" : policy.version;

  return (
    <AdminPage title="Cấu hình AI và hạn mức">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <StatusLabel label={status.label} tone={status.tone} />
          <p className={isUnconfigured ? "text-sm text-muted-foreground" : "font-mono text-sm text-muted-foreground break-all"}>
            {isUnconfigured ? versionDisplay : `Phiên bản: ${versionDisplay}`}
          </p>
        </div>
        {canAudit ? (
          <Link
            href="/admin/audit?objectType=AI_POLICY"
            className="font-medium text-primary underline-offset-4 hover:underline"
          >
            Xem nhật ký thay đổi cấu hình AI
          </Link>
        ) : null}
      </div>

      <Notice
        tone="info"
        message="Khóa API nhà cung cấp được quản lý ngoài giao diện trong cấu hình máy chủ/worker. Không nhập hoặc lưu khóa bí mật vào biểu mẫu này."
      />

      {isUnconfigured ? (
        <Notice
          tone="warning"
          message="Hệ thống chưa có cấu hình AI ban đầu. Hãy khai báo nhà cung cấp, model và trần chi phí hợp lệ trước khi bật AI."
        />
      ) : null}

      {!policy.enabled ? (
        <Notice
          tone="warning"
          message="AI đang tắt (giao diện soạn bài của gia sư hiển thị 'AI tạm không dùng được'). Gia sư vẫn soạn bài thủ công bình thường."
        />
      ) : null}

      {budgetReached ? (
        <Notice
          tone="warning"
          message="Chi phí đã ghi nhận theo phiên bản chính sách này đã chạm hoặc vượt trần chi phí."
        />
      ) : null}

      <section className="flex flex-col gap-3 rounded-lg border bg-background p-4">
        <h2 className="text-lg font-semibold">Tình trạng vận hành và ngân sách theo phiên bản chính sách</h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Phiên bản chính sách</dt>
          <dd className={isUnconfigured ? "break-words" : "font-mono break-all"}>{versionDisplay}</dd>
          <dt className="text-muted-foreground">Nhà cung cấp</dt>
          <dd className="break-words">{policy.provider ?? "Chưa cấu hình"}</dd>
          <dt className="text-muted-foreground">Model</dt>
          <dd className="break-words">{policy.model ?? "Chưa cấu hình"}</dd>
          <dt className="text-muted-foreground">Trần chi phí phiên bản</dt>
          <dd className="tabular-nums">{policy.moneyCapVnd !== null ? formatVnd(policy.moneyCapVnd) : "Chưa đặt"}</dd>
          <dt className="text-muted-foreground">Đã chi & dự toán</dt>
          <dd className="tabular-nums">{`${formatVnd(policy.spentVnd)} (tính theo phiên bản chính sách hiện hành)`}</dd>
          <dt className="text-muted-foreground">Ngân sách còn lại</dt>
          <dd className="tabular-nums">{remaining !== null ? formatVnd(remaining) : "Chưa đặt trần"}</dd>
          <dt className="text-muted-foreground">Hàng chờ tác vụ AI</dt>
          <dd className="tabular-nums">
            {`Đang chạy: ${policy.runningJobs.toLocaleString("vi-VN")} · Đang chờ: ${policy.queuedJobs.toLocaleString("vi-VN")}`}
          </dd>
        </dl>
      </section>

      <section className="flex flex-col gap-3 rounded-lg border bg-background p-4">
        <h2 className="text-lg font-semibold">Hạn mức cấu hình máy chủ (tối thiểu 1)</h2>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Giới hạn lớp / ngày</dt>
          <dd className="tabular-nums">{`${policy.classDayLimit.toLocaleString("vi-VN")} lượt`}</dd>
          <dt className="text-muted-foreground">Giới hạn gia sư / ngày</dt>
          <dd className="tabular-nums">{`${policy.tutorDayLimit.toLocaleString("vi-VN")} lượt`}</dd>
          <dt className="text-muted-foreground">Giới hạn hàng chờ</dt>
          <dd className="tabular-nums">{`${policy.queueLimit.toLocaleString("vi-VN")} tác vụ`}</dd>
          <dt className="text-muted-foreground">Hạn xử lý tác vụ</dt>
          <dd className="tabular-nums">{`${policy.timeoutSeconds.toLocaleString("vi-VN")} giây`}</dd>
        </dl>
      </section>

      <AiPolicyForm policy={policy} etag={etag} action={updateAiPolicyAction} />
    </AdminPage>
  );
}
