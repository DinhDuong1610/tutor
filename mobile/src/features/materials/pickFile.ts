import { CryptoDigestAlgorithm, digest } from "expo-crypto";
import { getDocumentAsync } from "expo-document-picker";
import { File } from "expo-file-system";
import { API_BASE_URL } from "@/shared/api/client";
import type { MaterialMediaType } from "./labels";

/** UC10 / TX07: PDF or DOCX only, at most 10 MiB. */
export const MATERIAL_MEDIA_TYPES: readonly MaterialMediaType[] = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
export const MATERIAL_MAX_BYTES = 10 * 1024 * 1024;

export type PickedMaterialFile = {
  name: string;
  mediaType: string;
  sizeBytes: number;
  read: () => Promise<Uint8Array<ArrayBuffer>>;
};

export function isAcceptableMaterial(file: PickedMaterialFile): file is PickedMaterialFile & { mediaType: MaterialMediaType } {
  return (MATERIAL_MEDIA_TYPES as readonly string[]).includes(file.mediaType) && file.sizeBytes >= 1 && file.sizeBytes <= MATERIAL_MAX_BYTES;
}

export type MaterialSha256 = (bytes: Uint8Array<ArrayBuffer>) => Promise<string>;

/** Lowercase hex SHA-256, as `UploadInput.sha256` and `x-content-sha256` require. */
export const materialSha256: MaterialSha256 = async (bytes) => {
  const hash = new Uint8Array(await digest(CryptoDigestAlgorithm.SHA256, bytes));
  return Array.from(hash, (byte) => byte.toString(16).padStart(2, "0")).join("");
};

/**
 * R0 points `uploadUrl` at `uploadMaterialContent` on this API. Never send session credentials or
 * Idempotency-Key to any other origin (`contracts/openapi.yaml` UploadTicket).
 */
export function isOwnMaterialContentUrl(uploadUrl: string, materialVersionId: string): boolean {
  const expected = `${API_BASE_URL.replace(/\/$/, "")}/material-versions/${encodeURIComponent(materialVersionId)}/content`;
  try {
    return new URL(uploadUrl).href === new URL(expected).href;
  } catch {
    return false;
  }
}

/**
 * Opens the system document picker for one PDF or DOCX copied to app cache so retries keep reading
 * the exact same bytes without re-prompting.
 */
export async function pickMaterialFile(): Promise<PickedMaterialFile | null> {
  const result = await getDocumentAsync({ type: [...MATERIAL_MEDIA_TYPES], copyToCacheDirectory: true, multiple: false });
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return null;
  const file = new File(asset.uri);
  return {
    name: asset.name,
    mediaType: asset.mimeType ?? "",
    sizeBytes: asset.size ?? file.size,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  };
}
