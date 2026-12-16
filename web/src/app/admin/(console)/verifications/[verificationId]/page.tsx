// AD04 Thẩm định hồ sơ gia sư (UC03; FR-07, FR-40; AC-UC03-02). Thiết kế: docs/design/ui/screens/AD04.md
import { formatDateTime, formatVnd } from "@tutorbridge/shared";
import Link from "next/link";
import { Suspense } from "react";
import { decideVerification } from "@/features/verifications/actions";
import { DecisionForm } from "@/features/verifications/decision-form";
import { mediaOf, sizeText, statusOf, subjectName } from "@/features/verifications/status";
import { loadWithEtag } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { verifyAdminSession } from "@/shared/session/verify";
import { AdminPage, StateMessage } from "@/shared/ui/admin-page";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";

export const metadata = { title: "Thẩm định hồ sơ | TutorBridge" };

export default function VerificationPage({ params }: PageProps<"/admin/verifications/[verificationId]">) {
  return (
    <Suspense
      fallback={
        <AdminPage title="Thẩm định hồ sơ">
          <p role="status" className="text-muted-foreground">
            Đang tải…
          </p>
        </AdminPage>
      }
    >
      <Detail params={params} />
    </Suspense>
  );
}

async function Detail({ params }: Pick<PageProps<"/admin/verifications/[verificationId]">, "params">) {
  const { verificationId } = await params;
  await verifyAdminSession();
  const result = await loadWithEtag(
    (await adminApi()).GET("/admin/verifications/{verificationId}", { params: { path: { verificationId } } }),
  );
  const back = (
    <Link href="/admin/verifications" className="self-start text-primary underline-offset-4 hover:underline">
      ← Hàng chờ xác minh
    </Link>
  );
  if (result.status !== "ok") {
    return (
      <AdminPage title="Thẩm định hồ sơ">
        {back}
        <StateMessage result={result} />
      </AdminPage>
    );
  }
  const { verification: v, profile, evidence } = result.data.data;
  const tutorName = v.tutorDisplayName?.trim();
  const status = statusOf(v);
  const open = v.status === "PENDING" && !v.superseded;
  return (
    <AdminPage title={tutorName ? `Thẩm định hồ sơ ${tutorName}` : "Thẩm định hồ sơ"}>
      {back}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="flex flex-col gap-6">
          <div className="flex flex-wrap items-center gap-3">
            <StatusLabel label={status.label} tone={status.tone} />
            <p className="text-muted-foreground">{`Phiên bản đã gửi, lần sửa ${v.profileVersion}. Bạn được giao hồ sơ này.`}</p>
          </div>
          {v.superseded ? (
            <Notice
              tone="warning"
              message="Hồ sơ đã có phiên bản mới trong lúc bạn xem. Kết quả chưa được ghi. Tải lại để thẩm định đúng phiên bản."
            />
          ) : null}
          {v.status === "PENDING" && v.reason && !v.superseded ? (
            <Notice tone="info" message={`Đã yêu cầu bổ sung${v.decidedAt ? ` lúc ${formatDateTime(v.decidedAt)}` : ""}: ${v.reason}`} />
          ) : null}
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Hồ sơ đã gửi</h2>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-2 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <dt className="text-muted-foreground">Gia sư</dt>
              <dd className="break-words">{v.tutorDisplayName ?? "Chưa có tên"}</dd>
              <dt className="text-muted-foreground">Ngày gửi</dt>
              <dd>{formatDateTime(v.submittedAt)}</dd>
              <dt className="text-muted-foreground">Môn</dt>
              <dd>{subjectName(profile.subject)}</dd>
              <dt className="text-muted-foreground">Kinh nghiệm</dt>
              <dd>{`${profile.experienceMonths} tháng (gia sư tự khai)`}</dd>
              <dt className="text-muted-foreground">Học phí</dt>
              <dd>{`${formatVnd(profile.rateVnd60)} / 60 phút`}</dd>
              <dt className="text-muted-foreground">Mô tả</dt>
              <dd className="break-words whitespace-pre-line">{profile.description}</dd>
            </dl>
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-lg font-semibold">Minh chứng</h2>
            {evidence.length === 0 ? (
              <p className="text-muted-foreground">Hồ sơ này không có minh chứng.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {evidence.map((file, index) => {
                  const media = mediaOf(file.mediaType);
                  return (
                    <li key={file.id} className="flex flex-wrap items-center gap-3 rounded-md border px-3 py-2">
                      <span className="font-medium">{`Minh chứng ${index + 1}`}</span>
                      <span className="text-muted-foreground">{`${media.name}, ${sizeText(file.sizeBytes)}`}</span>
                      <a
                        href={`/admin/verifications/${v.id}/evidence/${file.id}?n=${index + 1}&type=${media.extension}`}
                        aria-label={`Tải về minh chứng ${index + 1} (${media.name})`}
                        className="ml-auto font-medium text-primary underline-offset-4 hover:underline"
                      >
                        Tải về
                      </a>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
        <aside>
          {open ? (
            // No key: after a reload the form keeps what was typed and takes the new ETag (INV-23).
            <DecisionForm
              verificationId={v.id}
              profileVersionId={v.profileVersionId}
              etag={result.data.etag}
              scope={subjectName(v.scope)}
              action={decideVerification}
            />
          ) : v.status !== "PENDING" ? (
            <div className="flex flex-col gap-2 rounded-lg border p-4">
              <h2 className="font-semibold">Kết quả đã ghi</h2>
              <p>{`${status.label}, phạm vi ${subjectName(v.scope)}.`}</p>
              {v.reason ? <p className="break-words whitespace-pre-line text-muted-foreground">{`Lý do: ${v.reason}`}</p> : null}
              {v.decidedAt ? <p className="text-sm text-muted-foreground">{`Ghi lúc ${formatDateTime(v.decidedAt)}`}</p> : null}
            </div>
          ) : null}
        </aside>
      </div>
    </AdminPage>
  );
}
