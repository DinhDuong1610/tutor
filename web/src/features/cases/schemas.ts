import { z } from "zod";
import { UUID_RE } from "@/shared/lib/admin";
import { MAX_GRANT_HOURS_MS, vietnamDatetimeLocalToIso } from "./status";

export { UUID_RE };

export const uuidField = (message: string) => z.string().trim().regex(UUID_RE, message);

/** AD06/AD07 assignSupportCase: AssignmentInput. */
export const assignCaseForm = z.object({
  assigneeId: uuidField("Chọn người xử lý hỗ trợ."),
});
export type AssignCaseForm = z.infer<typeof assignCaseForm>;

/** AD07 transitionSupportCase server payload: CaseTransitionInput. */
export const transitionCaseInput = z
  .object({
    state: z.enum(["IN_PROGRESS", "WAITING_INFO", "RESOLVED", "CLOSED"], { message: "Chọn trạng thái cần chuyển." }),
    reason: z
      .string()
      .trim()
      .min(1, "Nhập lý do chuyển trạng thái (1–2.000 ký tự).")
      .max(2000, "Lý do tối đa 2.000 ký tự."),
    result: z.string().trim().max(2000, "Kết quả tối đa 2.000 ký tự.").optional(),
  })
  .superRefine((values, ctx) => {
    if (values.state === "RESOLVED" && (!values.result || values.result.length === 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["result"],
        message: "Nhập kết quả xử lý khi đánh dấu đã giải quyết (1–2.000 ký tự).",
      });
    }
  });
export type TransitionCaseInputForm = z.infer<typeof transitionCaseInput>;

/** Client-side schema that also ensures CLOSED has a result if no prior resolution was recorded. */
export function makeTransitionScreenSchema(hasExistingResolution: boolean) {
  return transitionCaseInput.superRefine((values, ctx) => {
    if (values.state === "CLOSED" && !hasExistingResolution && (!values.result || values.result.length === 0)) {
      ctx.addIssue({
        code: "custom",
        path: ["result"],
        message: "Nhập kết quả xử lý trước khi đóng vụ việc (1–2.000 ký tự).",
      });
    }
  });
}

const messageTextField = z
  .string()
  .trim()
  .min(1, "Nhập nội dung phản hồi (1–2.000 ký tự).")
  .max(2000, "Phản hồi tối đa 2.000 ký tự.");

const messageAudienceField = z.enum(["REPORTER_AND_SUPPORT", "INTERNAL_SUPPORT"]);

/** AD07 appendSupportMessage form schema (browser). */
export const appendMessageForm = z.object({
  text: messageTextField,
  audience: messageAudienceField,
});
export type AppendMessageForm = z.infer<typeof appendMessageForm>;

/** AD07 appendSupportMessage server payload schema (defaults audience to REPORTER_AND_SUPPORT). */
export const appendMessagePayload = z.object({
  text: messageTextField,
  audience: messageAudienceField.default("REPORTER_AND_SUPPORT"),
});
export type AppendMessagePayload = z.input<typeof appendMessagePayload>;

const isoInstant = (message: string) =>
  z.string().refine((value) => !Number.isNaN(Date.parse(value)), { message });

/** Server payload schema for requestSupportAccess (SupportGrantRequestInput without fixed capability). */
export const requestAccessPayload = z.object({
  materialVersionId: uuidField("Nhập mã phiên bản học liệu đúng định dạng UUID."),
  purpose: z
    .string()
    .trim()
    .min(1, "Nhập mục đích xin quyền (1–500 ký tự).")
    .max(500, "Mục đích tối đa 500 ký tự."),
  requestedUntil: isoInstant("Thời hạn yêu cầu chưa hợp lệ."),
});
export type RequestAccessPayload = z.infer<typeof requestAccessPayload>;

/** Client screen schema for requestSupportAccess using Asia/Ho_Chi_Minh datetime-local input. */
export const requestAccessScreen = z
  .object({
    materialVersionId: uuidField("Nhập mã phiên bản học liệu đúng định dạng UUID."),
    purpose: z
      .string()
      .trim()
      .min(1, "Nhập mục đích xin quyền (1–500 ký tự).")
      .max(500, "Mục đích tối đa 500 ký tự."),
    requestedUntilLocal: z.string().trim().min(1, "Chọn thời hạn yêu cầu."),
  })
  .superRefine((values, ctx) => {
    const iso = vietnamDatetimeLocalToIso(values.requestedUntilLocal);
    if (!iso) {
      ctx.addIssue({ code: "custom", path: ["requestedUntilLocal"], message: "Thời hạn chưa đúng định dạng." });
      return;
    }
    const targetMs = Date.parse(iso);
    const nowMs = Date.now();
    if (targetMs <= nowMs) {
      ctx.addIssue({ code: "custom", path: ["requestedUntilLocal"], message: "Thời hạn phải ở tương lai." });
    } else if (targetMs > nowMs + MAX_GRANT_HOURS_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["requestedUntilLocal"],
        message: "Quyền tạm chỉ được xin tối đa 24 giờ kể từ hiện tại.",
      });
    }
  });
export type RequestAccessScreen = z.infer<typeof requestAccessScreen>;

/** Server payload schema for approveSupportAccess (ApproveSupportGrantInput without fixed capability). */
export const approveAccessPayload = z.object({
  expiresAt: isoInstant("Thời hạn chấp thuận chưa hợp lệ."),
});
export type ApproveAccessPayload = z.infer<typeof approveAccessPayload>;

/** Client screen schema for approveSupportAccess (<= 24h and <= requestedUntil). */
export function makeApproveAccessScreenSchema(requestedUntilIso: string) {
  return z
    .object({
      expiresAtLocal: z.string().trim().min(1, "Chọn thời hạn hiệu lực."),
    })
    .superRefine((values, ctx) => {
      const iso = vietnamDatetimeLocalToIso(values.expiresAtLocal);
      if (!iso) {
        ctx.addIssue({ code: "custom", path: ["expiresAtLocal"], message: "Thời hạn chưa đúng định dạng." });
        return;
      }
      const targetMs = Date.parse(iso);
      const nowMs = Date.now();
      const requestedMs = Date.parse(requestedUntilIso);
      if (targetMs <= nowMs) {
        ctx.addIssue({ code: "custom", path: ["expiresAtLocal"], message: "Thời hạn hiệu lực phải ở tương lai." });
      } else if (targetMs > nowMs + MAX_GRANT_HOURS_MS) {
        ctx.addIssue({
          code: "custom",
          path: ["expiresAtLocal"],
          message: "Quyền tạm tối đa 24 giờ kể từ lúc chấp thuận.",
        });
      } else if (!Number.isNaN(requestedMs) && targetMs > requestedMs) {
        ctx.addIssue({
          code: "custom",
          path: ["expiresAtLocal"],
          message: "Thời hạn chấp thuận không được vượt quá thời hạn đã yêu cầu.",
        });
      }
    });
}
export type ApproveAccessScreen = { expiresAtLocal: string };

/** Server payload schema for revokeSupportAccess (RevokeSupportGrantInput). */
export const revokeAccessPayload = z.object({
  reason: z.string().trim().min(1, "Nhập lý do thu hồi (1–500 ký tự).").max(500, "Lý do tối đa 500 ký tự."),
});
export type RevokeAccessPayload = z.infer<typeof revokeAccessPayload>;

export function makeRevokeAccessScreenSchema(hasInitialEtag: boolean) {
  return revokeAccessPayload.extend({ etag: z.string().trim() }).superRefine((values, ctx) => {
    if (!hasInitialEtag && values.etag.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["etag"],
        message: "Nhập ETag của quyền tạm (If-Match).",
      });
    }
  });
}
export type RevokeAccessScreen = { reason: string; etag: string };

export const lookupIdForm = z.object({
  id: uuidField("Nhập mã đúng định dạng UUID."),
});
export type LookupIdForm = z.infer<typeof lookupIdForm>;
