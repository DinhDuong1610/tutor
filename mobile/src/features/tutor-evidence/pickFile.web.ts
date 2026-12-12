import { getDocumentAsync } from "expo-document-picker";
import type { PickedFile } from "./upload";
import { MEDIA_TYPES } from "./upload";

/**
 * Expo web build only (PLAN-R0 W0-3): expo-file-system cannot read a browser file, so the bytes come
 * from the picked `File` itself. The same checks as Android apply afterwards (`isAcceptable`).
 */
export async function pickEvidenceFile(): Promise<PickedFile | null> {
  const result = await getDocumentAsync({ type: [...MEDIA_TYPES], multiple: false });
  const asset = result.canceled ? undefined : result.assets[0];
  const file = asset?.file;
  if (!asset || !file) return null;
  return {
    name: asset.name,
    mediaType: asset.mimeType ?? file.type,
    sizeBytes: asset.size ?? file.size,
    read: async () => new Uint8Array(await file.arrayBuffer()),
  };
}
