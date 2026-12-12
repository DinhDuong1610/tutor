import { File, Paths } from "expo-file-system";
import type { MaterialMediaType } from "./labels";

export type PreviewMaterialFile = (params: {
  materialVersionId: string;
  title: string;
  mediaType: MaterialMediaType;
  bytes: ArrayBuffer;
}) => Promise<void>;

/**
 * Writes authenticated original bytes into a temporary cache file and hands off to the OS viewer
 * (`ACTION_VIEW` on Android, Quick Look on iOS) without using any public URL (AC-UC10-03).
 */
export const previewOriginalFile: PreviewMaterialFile = async ({ materialVersionId, title, mediaType, bytes }) => {
  const ext = mediaType === "application/pdf" ? "pdf" : "docx";
  const file = new File(Paths.cache, `material-${materialVersionId}.${ext}`);
  file.create({ overwrite: true });
  await file.write(new Uint8Array(bytes));
  await file.preview({ mimeType: mediaType, title });
};
