import { NextResponse, type NextRequest } from "next/server";
import { UUID_RE } from "@/features/cases/schemas";
import { adminApi } from "@/shared/api/server";
import { SESSION_EXPIRED_PATH, verifyAdminSession } from "@/shared/session/verify";

const SAFE_VIEW_TYPES = new Set([
  "application/pdf",
  "text/plain",
  "text/plain; charset=utf-8",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/octet-stream",
]);

function safeContentType(raw: string | null): string {
  if (!raw) return "application/octet-stream";
  const normalized = raw.trim().toLowerCase();
  if (SAFE_VIEW_TYPES.has(normalized)) return raw.trim();
  const base = normalized.split(";")[0]?.trim() ?? "";
  if (base === "text/plain") return "text/plain; charset=utf-8";
  if (SAFE_VIEW_TYPES.has(base)) return base;
  return "application/octet-stream";
}

/**
 * readSupportOriginal proxy for AD07 (UC14, INV-04): verifies admin session first, then lets the
 * backend enforce active grant, 24h expiry, revocation, source ACL and audit logging. Never caches.
 */
export async function GET(
  request: NextRequest,
  { params }: RouteContext<"/admin/support-grants/[grantId]/original">,
) {
  const { grantId } = await params;
  await verifyAdminSession();

  if (!UUID_RE.test(grantId)) {
    return new NextResponse("Không tìm thấy tài liệu hoặc quyền tạm đã hết hạn, bị thu hồi.", {
      status: 404,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }

  let data: unknown;
  let response: Response;
  try {
    const answer = await (await adminApi()).GET("/support/grants/{grantId}/original", {
      params: { path: { grantId } },
      parseAs: "stream",
    });
    data = answer.data;
    response = answer.response;
  } catch {
    return new NextResponse("Không đọc được tài liệu gốc.", {
      status: 502,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }

  if (response.status === 401) {
    return NextResponse.redirect(new URL(SESSION_EXPIRED_PATH, request.url));
  }
  if (response.status === 429) {
    return new NextResponse("Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại.", {
      status: 429,
      headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
    });
  }
  if (!response.ok || !data) {
    const status = response.status === 403 || response.status === 404 ? 404 : 502;
    return new NextResponse(
      status === 404
        ? "Không tìm thấy tài liệu hoặc quyền tạm đã hết hạn, bị thu hồi."
        : "Không đọc được tài liệu gốc.",
      {
        status,
        headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store" },
      },
    );
  }

  return new NextResponse(data as BodyInit, {
    headers: {
      "Content-Type": safeContentType(response.headers.get("Content-Type")),
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
