import { getDocumentAsync } from "expo-document-picker";
import { API_BASE_URL } from "@/shared/api/client";
import {
  isAcceptableMaterial,
  isOwnMaterialContentUrl,
  MATERIAL_MAX_BYTES,
  MATERIAL_MEDIA_TYPES,
  pickMaterialFile,
  type PickedMaterialFile,
} from "./pickFile";

jest.mock("expo-document-picker", () => ({ getDocumentAsync: jest.fn() }));

const mockBytes = new TextEncoder().encode("%PDF-1.7");
jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation((uri: string) => ({
    uri,
    size: 8,
    arrayBuffer: () => Promise.resolve(mockBytes.buffer.slice(0)),
  })),
}));

const picker = jest.mocked(getDocumentAsync);

const makeFile = (overrides: Partial<PickedMaterialFile> = {}): PickedMaterialFile => ({
  name: "de-cuong.pdf",
  mediaType: "application/pdf",
  sizeBytes: 1024,
  read: async () => mockBytes,
  ...overrides,
});

describe("pickMaterialFile and validation (GS06)", () => {
  it("asks the picker for one PDF or DOCX copied to cache", async () => {
    picker.mockResolvedValueOnce({ canceled: true, assets: null });
    expect(await pickMaterialFile()).toBeNull();
    expect(picker).toHaveBeenCalledWith({
      type: [...MATERIAL_MEDIA_TYPES],
      copyToCacheDirectory: true,
      multiple: false,
    });
  });

  it("reads asset metadata and bytes from the cached copy", async () => {
    picker.mockResolvedValueOnce({
      canceled: false,
      assets: [
        {
          uri: "file:///cache/de-cuong.docx",
          name: "de-cuong.docx",
          mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          size: 8,
          lastModified: 0,
        },
      ],
    });
    const picked = await pickMaterialFile();
    expect(picked).toMatchObject({
      name: "de-cuong.docx",
      mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      sizeBytes: 8,
    });
    expect(Array.from(await picked!.read())).toEqual(Array.from(mockBytes));
  });

  it("accepts PDF/DOCX up to 10 MiB and rejects images, empty files, or oversized files", () => {
    expect(isAcceptableMaterial(makeFile())).toBe(true);
    expect(
      isAcceptableMaterial(
        makeFile({
          mediaType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
          sizeBytes: MATERIAL_MAX_BYTES,
        }),
      ),
    ).toBe(true);
    expect(isAcceptableMaterial(makeFile({ mediaType: "image/jpeg" }))).toBe(false);
    expect(isAcceptableMaterial(makeFile({ sizeBytes: 0 }))).toBe(false);
    expect(isAcceptableMaterial(makeFile({ sizeBytes: MATERIAL_MAX_BYTES + 1 }))).toBe(false);
  });

  it("verifies uploadUrl matches the API content endpoint on the same origin", () => {
    const id = "3e0f7c61-5d84-4dba-8d76-903c3f5e2143";
    expect(isOwnMaterialContentUrl(`${API_BASE_URL}/material-versions/${id}/content`, id)).toBe(true);
    expect(isOwnMaterialContentUrl(`https://evil.example/material-versions/${id}/content`, id)).toBe(false);
    expect(isOwnMaterialContentUrl("not-a-url", id)).toBe(false);
  });
});
