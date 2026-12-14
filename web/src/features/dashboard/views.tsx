import { formatDateTime } from "@tutorbridge/shared";
import Link from "next/link";
import { load } from "@/shared/api/result";
import { adminApi } from "@/shared/api/server";
import { cn } from "@/shared/lib/utils";
import { verifyAdminSession } from "@/shared/session/verify";
import { EmptyState, StateMessage } from "@/shared/ui/admin-page";
import { Notice } from "@/shared/ui/notice";
import { StatusLabel } from "@/shared/ui/status-label";
import { EvaluationFilterForm } from "./filter-form";
import {
  completenessStatusOf,
  definitionVersionLabel,
  EVALUATION_METRICS,
  evaluationHref,
  formatRatioDisplay,
  funnelModeLabelOf,
  metricLabelOf,
  parseEvaluationSearchParams,
  stepLabelOf,
  type EvaluationFilterQuery,
  type EvaluationMetric,
  type EvaluationSearchInput,
} from "./status";

function MetricTabs({
  currentMetric,
  filters,
}: {
  currentMetric: EvaluationMetric;
  filters: EvaluationFilterQuery;
}) {
  return (
    <nav aria-label="Chọn nhanh chỉ số đánh giá" className="flex flex-wrap gap-2">
      {EVALUATION_METRICS.map((item) => {
        const active = item.value === currentMetric;
        return (
          <Link
            key={item.value}
            href={evaluationHref({ ...filters, metric: item.value })}
            aria-current={active ? "page" : undefined}
            className={cn(
              "rounded-md border px-3 py-1.5 text-sm font-medium",
              active ? "border-primary bg-accent text-primary" : "text-foreground",
            )}
          >
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}

/** AD02 server view: verifies admin session and reads getEvaluationMetrics (capability AUDIT). */
export async function EvaluationOverviewView({ searchParams }: { searchParams: EvaluationSearchInput }) {
  await verifyAdminSession();
  const parsed = parseEvaluationSearchParams(searchParams);
  const filterKey = JSON.stringify(parsed.filters);

  if (!parsed.ok) {
    return (
      <>
        <EvaluationFilterForm key={filterKey} filters={parsed.filters} />
        <Notice
          tone="warning"
          message={parsed.message}
          action={
            <Link
              href="/admin/overview"
              className="self-start rounded-md border px-3 py-1.5 text-sm font-medium text-primary"
            >
              Xóa bộ lọc
            </Link>
          }
        />
      </>
    );
  }

  const { filters } = parsed;
  const result = await load(
    (await adminApi()).GET("/admin/evaluation-metrics", {
      params: {
        query: {
          ...(filters.metric ? { metric: filters.metric } : {}),
          ...(filters.funnelMode ? { funnelMode: filters.funnelMode } : {}),
          ...(filters.from ? { from: filters.from } : {}),
          ...(filters.to ? { to: filters.to } : {}),
        },
      },
    }),
  );

  if (result.status !== "ok") {
    return (
      <>
        <EvaluationFilterForm key={filterKey} filters={filters} />
        <StateMessage result={result} />
      </>
    );
  }

  const metrics = result.data;
  const completeness = completenessStatusOf(metrics.dataCompleteness);
  const ratioDisplay = formatRatioDisplay(metrics.ratio);

  return (
    <>
      <MetricTabs currentMetric={metrics.metric} filters={filters} />
      <EvaluationFilterForm key={filterKey} filters={filters} />

      {metrics.dataCompleteness === "PARTIAL" ? (
        <Notice
          tone="warning"
          message="Dữ liệu sự kiện trong kỳ chưa đầy đủ. Hệ thống không tự bù số bị thiếu."
        />
      ) : null}

      {metrics.dataCompleteness === "NO_DATA" ? (
        <EmptyState message="Chưa có dữ liệu đánh giá trong kỳ đã chọn." />
      ) : null}

      <section className="flex flex-col gap-3 rounded-lg border bg-background p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{metricLabelOf(metrics.metric)}</h2>
          <StatusLabel label={completeness.label} tone={completeness.tone} />
        </div>
        <dl className="grid grid-cols-1 gap-x-4 gap-y-2 text-sm sm:grid-cols-[14rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">Kỳ báo cáo (giờ Việt Nam)</dt>
          <dd className="tabular-nums">{`${formatDateTime(metrics.from)} – ${formatDateTime(metrics.to)}`}</dd>
          <dt className="text-muted-foreground">Chốt số liệu lúc</dt>
          <dd className="tabular-nums">{formatDateTime(metrics.asOf)}</dd>
          <dt className="text-muted-foreground">Chế độ phễu</dt>
          <dd>{funnelModeLabelOf(metrics.funnelMode)}</dd>
          <dt className="text-muted-foreground">Phiên bản định nghĩa</dt>
          <dd>{definitionVersionLabel(metrics.definitionVersion)}</dd>
        </dl>
      </section>

      <div className="grid gap-4 md:grid-cols-3">
        <section className="flex flex-col gap-1 rounded-lg border bg-background p-4">
          <h3 className="text-sm font-semibold text-muted-foreground">Tỷ lệ chỉ số</h3>
          <p className="text-2xl font-semibold tabular-nums">{ratioDisplay.valueText}</p>
          <p className="text-sm text-muted-foreground tabular-nums">{`Tử số / mẫu số: ${ratioDisplay.fractionText}`}</p>
        </section>

        <section className="flex flex-col gap-1 rounded-lg border bg-background p-4">
          <h3 className="text-sm font-semibold text-muted-foreground">Nhóm đủ điều kiện theo dõi</h3>
          <p className="text-2xl font-semibold tabular-nums">{metrics.eligibleCohortCount.toLocaleString("vi-VN")}</p>
          <p className="text-sm text-muted-foreground">
            Tính đủ toàn bộ nhóm đến hạn, không loại bỏ ca hủy hoặc thất bại.
          </p>
        </section>

        <section className="flex flex-col gap-1 rounded-lg border bg-background p-4">
          <h3 className="text-sm font-semibold text-muted-foreground">Nhóm chưa đủ thời gian theo dõi</h3>
          <p className="text-2xl font-semibold tabular-nums">{metrics.notYetEligibleCount.toLocaleString("vi-VN")}</p>
          <p className="text-sm text-muted-foreground">
            Báo riêng để giữ trung thực số liệu, không gộp vào tỷ lệ thành công.
          </p>
        </section>
      </div>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Chi tiết từng bước</h2>
        {metrics.steps.length === 0 ? (
          <EmptyState message="Chưa có bước thống kê chi tiết cho chỉ số này." />
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted">
                <tr>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    Bước
                  </th>
                  <th scope="col" className="px-3 py-2 font-semibold">
                    Số lượng
                  </th>
                </tr>
              </thead>
              <tbody>
                {metrics.steps.map((step) => (
                  <tr key={step.name} className="border-t align-top">
                    <td className="px-3 py-2 font-medium break-words">{stepLabelOf(step.name)}</td>
                    <td className="px-3 py-2 tabular-nums">{step.count.toLocaleString("vi-VN")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section aria-labelledby="supplemental-metrics-heading" className="flex flex-col gap-3">
        <h2 id="supplemental-metrics-heading" className="text-lg font-semibold">
          Chỉ số vận hành bổ sung
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="flex flex-col gap-1 rounded-lg border bg-background p-4">
            <h3 className="text-sm font-semibold text-muted-foreground">Chi phí AI thực tế</h3>
            <p className="text-sm font-medium text-foreground">Chưa có số liệu tách riêng từ API</p>
            <p className="text-sm text-muted-foreground">
              Giao diện không tự suy diễn; kiểm tra cấu hình và dự toán theo phiên bản ở mục Chính sách AI.
            </p>
          </div>
          <div className="flex flex-col gap-1 rounded-lg border bg-background p-4">
            <h3 className="text-sm font-semibold text-muted-foreground">Tình trạng hàng chờ hỗ trợ</h3>
            <p className="text-sm font-medium text-foreground">Chưa có số liệu tách riêng từ API</p>
            <p className="text-sm text-muted-foreground">
              Theo dõi chi tiết các vụ việc đang mở tại hàng chờ hỗ trợ.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
