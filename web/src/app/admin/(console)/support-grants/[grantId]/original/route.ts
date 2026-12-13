import { NextResponse, type NextRequest } from "next/server";
import { UUID_RE } from "@/features/cases/schemas";
import { adminApi } from "@/shared/api/server";
import { SESSION_EXPIRED_PATH, verifyAdminSession } from "@/shared/session/verify";

function safeContentType(raw: string | null): "application/pdf" | "text/plain; charset=utf-8" | null {
  if (!raw) return null;
  const base = raw.trim().toLowerCase().split(";")[0]?.trim() ?? "";
  if (base === "application/pdf") return "application/pdf";
  if (base === "text/plain") return "text/plain; charset=utf-8";
  return null;
}

async function cancelStream(body: unknown): Promise<void> {
  if (body && typeof (body as { cancel?: () => Promise<void> }).cancel === "function") {
    await (body as { cancel: () => Promise<void> }).cancel().catch(() => undefined);
  }
}

const SECURE_TEXT_HEADERS = {
  "Content-Type": "text/plain; charset=utf-8",
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
} as const;

/**
 * readSupportOriginal proxy for AD07 (UC14, INV-04): verifies admin session first, then lets the
 * backend enforce active grant, 24h expiry, revocation, source ACL and audit logging. Only allows
 * inline viewing of application/pdf and text/plain per DECISIONS (S0 / S7); never caches.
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
      headers: SECURE_TEXT_HEADERS,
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
      headers: SECURE_TEXT_HEADERS,
    });
  }

  if (response.status === 401) {
    await cancelStream(data);
    return NextResponse.redirect(new URL(SESSION_EXPIRED_PATH, request.url));
  }
  if (response.status === 429) {
    await cancelStream(data);
    return new NextResponse("Bạn thao tác quá nhanh. Vui lòng đợi một lúc rồi thử lại.", {
      status: 429,
      headers: SECURE_TEXT_HEADERS,
    });
  }
  if (response.status === 415) {
    await cancelStream(data);
    return new NextResponse("Chỉ hỗ trợ xem trực tiếp tài liệu PDF hoặc văn bản thuần (text/plain).", {
      status: 415,
      headers: SECURE_TEXT_HEADERS,
    });
  }
  if (!response.ok || !data) {
    await cancelStream(data);
    const status = response.status === 403 || response.status === 404 ? 404 : 502;
    return new NextResponse(
      status === 404
        ? "Không tìm thấy tài liệu hoặc quyền tạm đã hết hạn, bị thu hồi."
        : "Không đọc được tài liệu gốc.",
      {
        status,
        headers: SECURE_TEXT_HEADERS,
      },
    );
  }

  const contentType = safeContentType(response.headers.get("Content-Type"));
  if (!contentType) {
    await cancelStream(data);
    return new NextResponse("Chỉ hỗ trợ xem trực tiếp tài liệu PDF hoặc văn bản thuần (text/plain).", {
      status: 415,
      headers: SECURE_TEXT_HEADERS,
    });
  }

  return new NextResponse(data as BodyInit, {
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": "inline",
      "Cache-Control": "private, no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
