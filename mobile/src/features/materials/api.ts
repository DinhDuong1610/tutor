import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { components } from "@tutorbridge/api-client";
import { useEffect } from "react";
import { TooManyPagesError } from "@/features/classes/api";
import { api } from "@/shared/api/client";
import { useCommand } from "@/shared/api/command";
import { ApiError, call, callWithEtag } from "@/shared/api/errors";
import type {
  Grant,
  GrantAudience,
  GrantCapability,
  MaterialMediaType,
  MaterialVersion,
  SourceSegment,
} from "./labels";
import type { PreviewMaterialFile } from "./openOriginal";
import { isOwnMaterialContentUrl } from "./pickFile";

type UploadInput = components["schemas"]["UploadInput"];
type UploadTicket = components["schemas"]["UploadTicket"];
type RevocationResult = components["schemas"]["RevocationResult"];
type ReasonCode = components["schemas"]["ReasonInput"]["reasonCode"];

const PAGE_LIMIT = 50;
const MAX_MATERIAL_PAGES = 10;
const MAX_SEGMENT_PAGES = 20;

export const materialsKey = (classId: string) => ["materials", "list", classId] as const;
export const materialVersionKey = (materialVersionId: string) => ["materials", "version", materialVersionId] as const;
export const sourceSegmentsKey = (materialVersionId: string) => ["materials", "segments", materialVersionId] as const;
export const sourceSegmentKey = (segmentId: string) => ["materials", "segment", segmentId] as const;
export const materialGrantsKey = (materialVersionId: string) => ["materials", "grants", materialVersionId] as const;

/**
 * Reads every page of `listMaterials` for a class so GS06 can count all active versions (<n>/20)
 * accurately without ever showing a partial count as the whole (GS06.md).
 */
export function useMaterials(classId: string) {
  return useQuery({
    queryKey: materialsKey(classId),
    queryFn: async () => {
      const items: MaterialVersion[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_MATERIAL_PAGES; page += 1) {
        const result: { items: MaterialVersion[]; nextCursor: string | null } = await call(
          api.GET("/classes/{classId}/materials", {
            params: { path: { classId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listMaterials has more pages than the app reads");
    },
  });
}

/** Reads `getMaterialVersion` along with its strong `ETag` (`If-Match` for review/ready/grant/revoke). */
export function useMaterialVersion(materialVersionId: string) {
  return useQuery({
    queryKey: materialVersionKey(materialVersionId),
    queryFn: () =>
      callWithEtag(
        api.GET("/material-versions/{materialVersionId}", {
          params: { path: { materialVersionId } },
        }),
      ),
  });
}

/** Reads every extracted segment (`listSourceSegments`) for GS07 review. */
export function useSourceSegments(materialVersionId: string, enabled = true) {
  return useQuery({
    queryKey: sourceSegmentsKey(materialVersionId),
    enabled,
    queryFn: async () => {
      const items: SourceSegment[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_SEGMENT_PAGES; page += 1) {
        const result: { items: SourceSegment[]; nextCursor: string | null } = await call(
          api.GET("/material-versions/{materialVersionId}/segments", {
            params: { path: { materialVersionId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listSourceSegments has more pages than the app reads");
    },
  });
}

/** Reads one source segment (`getSourceSegment`) on demand when opening segment detail. */
export function useSourceSegment(segmentId: string | null) {
  return useQuery({
    queryKey: sourceSegmentKey(segmentId ?? ""),
    enabled: segmentId !== null,
    queryFn: () =>
      call(
        api.GET("/source-segments/{segmentId}", {
          params: { path: { segmentId: segmentId! } },
        }),
      ),
  });
}

/** Reads active grants (`listMaterialGrants`) for a READY material version (owning tutor only). */
export function useMaterialGrants(materialVersionId: string, enabled = true) {
  return useQuery({
    queryKey: materialGrantsKey(materialVersionId),
    enabled,
    queryFn: async () => {
      const items: Grant[] = [];
      let cursor: string | null = null;
      for (let page = 0; page < MAX_MATERIAL_PAGES; page += 1) {
        const result: { items: Grant[]; nextCursor: string | null } = await call(
          api.GET("/material-versions/{materialVersionId}/grants", {
            params: { path: { materialVersionId }, query: { limit: PAGE_LIMIT, ...(cursor ? { cursor } : {}) } },
          }),
        );
        items.push(...result.items);
        cursor = result.nextCursor;
        if (!cursor) return items;
      }
      throw new TooManyPagesError("listMaterialGrants has more pages than the app reads");
    },
  });
}

/** Step 1 of TX07 upload: `createMaterialUpload` returning ticket + initial ETag. */
export function useCreateMaterialUpload(classId: string) {
  return useCommand(
    (body: UploadInput, key: string): Promise<{ data: UploadTicket; etag: string }> =>
      callWithEtag(
        api.POST("/classes/{classId}/material-uploads", {
          params: { path: { classId }, header: { "Idempotency-Key": key } },
          body,
        }),
      ),
    { commandType: "CREATE_MATERIAL_UPLOAD" },
  );
}

export type UploadContentInput = {
  materialVersionId: string;
  uploadUrl: string;
  mediaType: MaterialMediaType;
  sha256: string;
  bytes: Uint8Array<ArrayBuffer>;
};

/** Step 2 of TX07 upload: `uploadMaterialContent` (only sends session credentials to our own API origin). */
export function useUploadMaterialContent() {
  return useCommand(
    (input: UploadContentInput, key: string): Promise<{ data: MaterialVersion; etag: string }> => {
      if (!isOwnMaterialContentUrl(input.uploadUrl, input.materialVersionId)) {
        return Promise.reject(
          new ApiError({
            type: "about:blank",
            title: "Liên kết tải tệp không hợp lệ.",
            status: 422,
            code: "UNTRUSTED_UPLOAD_URL",
            detail: "Liên kết tải tệp không thuộc hệ thống.",
            traceId: "",
          }),
        );
      }
      return callWithEtag(
        api.PUT("/material-versions/{materialVersionId}/content", {
          params: {
            path: { materialVersionId: input.materialVersionId },
            header: { "Idempotency-Key": key, "x-content-sha256": input.sha256 },
          },
          body: input.bytes as unknown as string,
          bodySerializer: (body: unknown) => body as BodyInit,
          headers: { "Content-Type": input.mediaType },
        }),
      );
    },
    { commandType: "UPLOAD_MATERIAL_CONTENT" },
  );
}

/** Step 3 of TX07 upload: `completeMaterialUpload`, enqueuing extraction. */
export function useCompleteMaterialUpload(classId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ materialVersionId, etag, sha256 }: { materialVersionId: string; etag: string; sha256: string }, key: string) =>
      call(
        api.POST("/material-versions/{materialVersionId}/complete-upload", {
          params: {
            path: { materialVersionId },
            header: { "Idempotency-Key": key, "If-Match": etag },
          },
          body: { sha256 },
        }),
      ),
    { commandType: "COMPLETE_MATERIAL_UPLOAD" },
  );
  const completed = command.state === "confirmed";
  useEffect(() => {
    if (completed) {
      void queryClient.invalidateQueries({ queryKey: materialsKey(classId) });
    }
  }, [completed, classId, queryClient]);
  return command;
}

/** AC-UC10-02: `setSourceSegmentUsability` while REVIEW (`If-Match` against material version ETag). */
export function useSetSourceSegmentUsability(materialVersionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ segmentId, usable, etag }: { segmentId: string; usable: boolean; etag: string }, key: string) =>
      callWithEtag(
        api.PUT("/source-segments/{segmentId}/usability", {
          params: {
            path: { segmentId },
            header: { "Idempotency-Key": key, "If-Match": etag },
          },
          body: { usable },
        }),
      ),
    { commandType: "SET_SOURCE_SEGMENT_USABILITY" },
  );
  const updated = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!updated) return;
    // Update the cached version ETag synchronously so consecutive segment toggles or markReady use the new revision.
    queryClient.setQueryData<{ data: MaterialVersion; etag: string }>(
      materialVersionKey(materialVersionId),
      (prev) => (prev ? { ...prev, etag: updated.etag } : prev),
    );
    queryClient.setQueryData<SourceSegment[]>(
      sourceSegmentsKey(materialVersionId),
      (prev) => prev?.map((segment) => (segment.id === updated.data.id ? updated.data : segment)),
    );
    void queryClient.invalidateQueries({ queryKey: materialVersionKey(materialVersionId) });
    void queryClient.invalidateQueries({ queryKey: sourceSegmentsKey(materialVersionId) });
    void queryClient.invalidateQueries({ queryKey: sourceSegmentKey(updated.data.id) });
  }, [updated, materialVersionId, queryClient]);
  return command;
}

/** TX08: `markMaterialReady`, confirming reviewed text/math and rights (`If-Match`). */
export function useMarkMaterialReady(classId: string, materialVersionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag }: { etag: string }, key: string) =>
      callWithEtag(
        api.POST("/material-versions/{materialVersionId}/ready", {
          params: {
            path: { materialVersionId },
            header: { "Idempotency-Key": key, "If-Match": etag },
          },
          body: { reviewedTextAndMath: true, rightsConfirmed: true },
        }),
      ),
    { commandType: "MARK_MATERIAL_READY" },
  );
  const confirmed = command.state === "confirmed";
  useEffect(() => {
    if (!confirmed) return;
    void queryClient.invalidateQueries({ queryKey: materialVersionKey(materialVersionId) });
    void queryClient.invalidateQueries({ queryKey: materialsKey(classId) });
    void queryClient.invalidateQueries({ queryKey: materialGrantsKey(materialVersionId) });
  }, [confirmed, classId, materialVersionId, queryClient]);
  return command;
}

export type GrantMaterialInput = {
  etag: string;
  audience: GrantAudience;
  capability: GrantCapability;
  basis: string;
  accountId?: string;
  expiresAt?: string;
};

/** TX09: `grantMaterial` (`If-Match` against material version ETag). */
export function useGrantMaterial(classId: string, materialVersionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, audience, capability, basis, accountId, expiresAt }: GrantMaterialInput, key: string): Promise<{ data: Grant; etag: string }> =>
      callWithEtag(
        api.POST("/material-versions/{materialVersionId}/grants", {
          params: {
            path: { materialVersionId },
            header: { "Idempotency-Key": key, "If-Match": etag },
          },
          body: {
            audience,
            capability,
            basis,
            ...(accountId ? { accountId } : {}),
            ...(expiresAt ? { expiresAt } : {}),
          },
        }),
      ),
    { commandType: "GRANT_MATERIAL" },
  );
  const granted = command.state === "confirmed" ? command.result : undefined;
  useEffect(() => {
    if (!granted) return;
    queryClient.setQueryData<{ data: MaterialVersion; etag: string }>(
      materialVersionKey(materialVersionId),
      (prev) => (prev ? { ...prev, etag: granted.etag } : prev),
    );
    void queryClient.invalidateQueries({ queryKey: materialVersionKey(materialVersionId) });
    void queryClient.invalidateQueries({ queryKey: materialGrantsKey(materialVersionId) });
    void queryClient.invalidateQueries({ queryKey: materialsKey(classId) });
  }, [granted, classId, materialVersionId, queryClient]);
  return command;
}

/** TX09: `revokeMaterial` for the entire material version (`If-Match`). */
export function useRevokeMaterial(classId: string, materialVersionId: string) {
  const queryClient = useQueryClient();
  const command = useCommand(
    ({ etag, reasonCode = "OTHER" }: { etag: string; reasonCode?: ReasonCode }, key: string): Promise<{ data: RevocationResult; etag: string }> =>
      callWithEtag(
        api.POST("/material-versions/{materialVersionId}/revoke", {
          params: {
            path: { materialVersionId },
            header: { "Idempotency-Key": key, "If-Match": etag },
          },
          body: { reasonCode },
        }),
      ),
    { commandType: "REVOKE_MATERIAL" },
  );
  const revoked = command.state === "confirmed";
  useEffect(() => {
    if (!revoked) return;
    void queryClient.invalidateQueries({ queryKey: materialVersionKey(materialVersionId) });
    void queryClient.invalidateQueries({ queryKey: materialGrantsKey(materialVersionId) });
    void queryClient.invalidateQueries({ queryKey: materialsKey(classId) });
    void queryClient.invalidateQueries({ queryKey: sourceSegmentsKey(materialVersionId) });
  }, [revoked, classId, materialVersionId, queryClient]);
  return command;
}

/** Opens the original file via authenticated proxy `getMaterialOriginal` (AC-UC10-03). */
export function useOpenOriginal(preview: PreviewMaterialFile) {
  return useMutation({
    mutationFn: async (version: MaterialVersion) => {
      const bytes = await call(
        api.GET("/material-versions/{materialVersionId}/original", {
          params: { path: { materialVersionId: version.id }, query: { disposition: "inline" } },
          parseAs: "arrayBuffer",
        }),
      );
      await preview({
        materialVersionId: version.id,
        title: version.title,
        mediaType: version.mediaType,
        bytes,
      });
    },
    retry: false,
  });
}
