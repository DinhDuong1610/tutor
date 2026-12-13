import type { components } from "@tutorbridge/api-client";
import type { IconName } from "@/shared/ui/Icon";
import type { StatusTone } from "@/shared/ui/StatusLabel";

export type MaterialVersion = components["schemas"]["MaterialVersion"];
export type MaterialMediaType = MaterialVersion["mediaType"];
export type SourceSegment = components["schemas"]["SourceSegment"];
export type Grant = components["schemas"]["Grant"];
export type GrantCapability = Grant["capability"];
export type GrantAudience = Grant["audience"];
export type RevocationReasonCode = components["schemas"]["ReasonInput"]["reasonCode"];

export const REVOCATION_REASON_OPTIONS: readonly { value: RevocationReasonCode; label: string }[] = [
  { value: "OTHER", label: "Lý do khác" },
  { value: "NOT_AVAILABLE", label: "Không còn phù hợp" },
  { value: "DECLINED", label: "Không đồng ý dùng tiếp" },
  { value: "PARENT_CANCELLED", label: "Phụ huynh yêu cầu ngưng" },
];

/** TX07: at most 20 versions in UPLOADING, PROCESSING, REVIEW, READY per class. */
export const MAX_ACTIVE_MATERIALS = 20;
const ACTIVE_STATES = new Set<MaterialVersion["state"]>(["UPLOADING", "PROCESSING", "REVIEW", "READY"]);

export function isActiveMaterial(version: Pick<MaterialVersion, "state">): boolean {
  return ACTIVE_STATES.has(version.state);
}

export function countActiveMaterials(items: readonly Pick<MaterialVersion, "state">[]): number {
  return items.filter(isActiveMaterial).length;
}

export function mediaLabel(mediaType: string): string {
  if (mediaType === "application/pdf") return "PDF";
  if (mediaType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") return "DOCX";
  return "";
}

export function formatBytes(sizeBytes: number): string {
  return sizeBytes >= 1024 * 1024
    ? `${(sizeBytes / (1024 * 1024)).toFixed(1).replace(".", ",")} MB`
    : `${Math.max(1, Math.round(sizeBytes / 1024))} KB`;
}

export function describeMaterialFile(name: string, mediaType: string, sizeBytes: number): string {
  const kind = mediaLabel(mediaType) || extension(name);
  const size = formatBytes(sizeBytes);
  return kind ? `${kind} · ${size}` : size;
}

function extension(name: string): string {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? name.slice(dot + 1).toUpperCase() : "";
}

/** GS07: "PDF · Bản 1 · 9 đoạn" or "DOCX · Bản 1 · 3 đoạn". */
export function materialSubtitle(version: Pick<MaterialVersion, "mediaType" | "version" | "segmentCount">): string {
  const parts = [mediaLabel(version.mediaType) || "Tệp", `Bản ${version.version}`];
  if (version.segmentCount !== null) parts.push(`${version.segmentCount} đoạn`);
  return parts.join(" · ");
}

/** GS06 READY row subtitle: "PDF · 12 trang · Bản 1 · Đã xác nhận" (DOCX omits pages). */
export function readyRowSubtitle(version: Pick<MaterialVersion, "mediaType" | "pageCount" | "version">): string {
  const parts = [mediaLabel(version.mediaType) || "Tệp"];
  if (version.mediaType === "application/pdf" && version.pageCount !== null) {
    parts.push(`${version.pageCount} trang`);
  }
  parts.push(`Bản ${version.version}`, "Đã xác nhận");
  return parts.join(" · ");
}

export const MATERIAL_STATE_LABELS: Record<
  MaterialVersion["state"],
  { label: string; tone: StatusTone; icon: IconName }
> = {
  UPLOADING: { label: "Đang xử lý", tone: "info", icon: "progress_activity" },
  PROCESSING: { label: "Đang xử lý", tone: "info", icon: "progress_activity" },
  REVIEW: { label: "Cần xem lại", tone: "warning", icon: "error" },
  READY: { label: "Sẵn sàng", tone: "success", icon: "check_circle" },
  FAILED: { label: "Lỗi", tone: "danger", icon: "error" },
  REVOKED: { label: "Đã thu hồi", tone: "danger", icon: "error" },
  DELETED: { label: "Đã xóa", tone: "neutral", icon: "error" },
};

/**
 * GS06 FAILED copy by `failureCode` (`GS06.md`, `contracts/internal-openapi.yaml` TaskFailureCode).
 * Unknown or missing codes fall back to the approved default message.
 */
const FAILURE_MESSAGES: Record<string, string> = {
  NO_TEXT: "Tệp không có văn bản (ảnh hoặc bản quét)",
  ENCRYPTED: "Tệp có mật khẩu, không mở được",
  MEDIA_MISMATCH: "Định dạng tệp không khớp PDF có văn bản hoặc DOCX.",
  CORRUPT: "Tệp bị hỏng, không mở được.",
  ACTIVE_CONTENT: "Tệp chứa macro hoặc nội dung kích hoạt không được phép.",
  TOO_MANY_PAGES: "Tệp PDF vượt quá 100 trang.",
  TOO_MANY_CHARACTERS: "Tệp vượt quá 200.000 ký tự trích xuất.",
  ARCHIVE_LIMIT: "Tệp DOCX vượt giới hạn giải nén an toàn.",
  CHECKSUM_MISMATCH: "Dữ liệu tệp không khớp khi kiểm tra toàn vẹn.",
  EXTRACTOR_TIMEOUT: "Hệ thống xử lý tệp quá thời gian. Thử tải bản khác.",
  EXTRACTOR_ERROR: "Không đọc được tệp này. Thử tải bản khác.",
};

export const UNKNOWN_FAILURE_MESSAGE = "Không đọc được tệp này. Thử tải bản khác.";

export function failureReason(code: string | null): string {
  if (!code) return UNKNOWN_FAILURE_MESSAGE;
  return FAILURE_MESSAGES[code] ?? UNKNOWN_FAILURE_MESSAGE;
}

/**
 * Error code returned when the class already has 20 active material versions (`MaterialUploads.java`).
 */
export const MATERIAL_LIMIT_CODES = new Set(["MATERIAL_LIMIT_REACHED"]);

/** GS07: joins low-text PDF page numbers with commas and "và"; past 10 pages truncates cleanly. */
export function formatPageList(pages: readonly number[]): string {
  if (pages.length === 0) return "";
  if (pages.length === 1) return String(pages[0]);
  if (pages.length === 2) return `${pages[0]} và ${pages[1]}`;
  if (pages.length <= 10) return `${pages.slice(0, -1).join(", ")} và ${pages[pages.length - 1]}`;
  return `${pages.slice(0, 10).join(", ")} và ${pages.length - 10} trang khác`;
}

export type AudienceGrantSummary = {
  key: string;
  audience: GrantAudience;
  title: string;
  detail: string;
  capabilities: Set<GrantCapability>;
};

export function summarizeCapabilities(audience: GrantAudience, capabilities: ReadonlySet<GrantCapability>): string {
  if (audience === "OWNER") {
    return capabilities.has("USE_AI")
      ? "Người tải · xem, tải về, dùng để soạn bài · Dùng cho AI"
      : "Người tải · xem, tải về, dùng để soạn bài";
  }
  const parts: string[] = [];
  if (capabilities.has("READ_DERIVATIVE")) parts.push("Đọc bài soạn công bố");
  if (capabilities.has("VIEW_ORIGINAL")) parts.push("Xem tệp gốc");
  if (capabilities.has("DOWNLOAD_ORIGINAL")) {
    parts.push("Tải tệp gốc");
  } else if (audience === "CLASS_MEMBERS" || capabilities.has("VIEW_ORIGINAL")) {
    parts.push("Không tải về");
  }
  if (capabilities.has("USE_AI")) parts.push("Dùng cho AI");
  return parts.join(" · ");
}

function audienceTitle(audience: GrantAudience, accountId: string | null): string {
  switch (audience) {
    case "OWNER":
      return "Bạn (gia sư)";
    case "CLASS_TUTOR":
      return "Gia sư của lớp";
    case "CLASS_MEMBERS":
      return "Phụ huynh của lớp";
    case "ACCOUNT":
      return accountId ? `Tài khoản hỗ trợ (${accountId.slice(0, 8)})` : "Tài khoản hỗ trợ";
  }
}

/**
 * Groups per-capability grants from `listMaterialGrants` into one row per audience (GS07.md).
 * Always places `Bạn (gia sư)` first for READY versions, even if the server omits an explicit OWNER grant.
 */
export function groupMaterialGrants(
  grants: readonly Grant[],
  options: { includeOwnerFallback?: boolean } = {},
): AudienceGrantSummary[] {
  const byKey = new Map<string, { audience: GrantAudience; accountId: string | null; capabilities: Set<GrantCapability> }>();
  for (const grant of grants) {
    const key = grant.audience === "ACCOUNT" ? `ACCOUNT:${grant.accountId ?? ""}` : grant.audience;
    const existing = byKey.get(key);
    if (existing) {
      existing.capabilities.add(grant.capability);
    } else {
      byKey.set(key, { audience: grant.audience, accountId: grant.accountId, capabilities: new Set([grant.capability]) });
    }
  }

  const rows: AudienceGrantSummary[] = [];
  const owner = byKey.get("OWNER");
  if (owner) {
    rows.push({
      key: "OWNER",
      audience: "OWNER",
      title: audienceTitle("OWNER", null),
      detail: summarizeCapabilities("OWNER", owner.capabilities),
      capabilities: owner.capabilities,
    });
    byKey.delete("OWNER");
  } else if (options.includeOwnerFallback) {
    // USE_AI is never auto-granted, even to the owner (DECISIONS.md S0/S6).
    const fallback = new Set<GrantCapability>(["VIEW_ORIGINAL", "DOWNLOAD_ORIGINAL", "READ_DERIVATIVE"]);
    rows.push({
      key: "OWNER",
      audience: "OWNER",
      title: audienceTitle("OWNER", null),
      detail: summarizeCapabilities("OWNER", fallback),
      capabilities: fallback,
    });
  }

  for (const [key, entry] of byKey.entries()) {
    rows.push({
      key,
      audience: entry.audience,
      title: audienceTitle(entry.audience, entry.accountId),
      detail: summarizeCapabilities(entry.audience, entry.capabilities),
      capabilities: entry.capabilities,
    });
  }
  return rows;
}
