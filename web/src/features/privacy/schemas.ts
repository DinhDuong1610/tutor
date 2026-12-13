import { z } from "zod";
import { MAX_HOLD_DAYS_MS, vietnamDatetimeLocalToIso } from "./status";

const minimalScopeField = z
  .string()
  .trim()
  .min(1, "Nhập phạm vi dữ liệu giữ tối thiểu (1–1.000 ký tự).")
  .max(1000, "Phạm vi dữ liệu tối đa 1.000 ký tự.");

const holdReasonField = z
  .string()
  .trim()
  .min(1, "Nhập lý do pháp lý hoặc tranh chấp (1–2.000 ký tự).")
  .max(2000, "Lý do tối đa 2.000 ký tự.");

const isoInstant = (message: string) =>
  z.string().refine((value) => !Number.isNaN(Date.parse(value)), { message });

/** Server payload schema for holdMinimalPrivacyData (PrivacyHoldInput). */
export const holdMinimalPayloadSchema = z.object({
  minimalScope: minimalScopeField,
  reason: holdReasonField,
  reviewAt: isoInstant("Ngày rà lại chưa hợp lệ."),
});
export type HoldMinimalPayload = z.infer<typeof holdMinimalPayloadSchema>;

/** Client screen schema for holdMinimalPrivacyData enforcing reviewAt <= +30 days in Vietnam time. */
export const holdMinimalScreenSchema = z
  .object({
    minimalScope: minimalScopeField,
    reason: holdReasonField,
    reviewAtLocal: z.string().trim().min(1, "Chọn ngày rà lại."),
  })
  .superRefine((values, ctx) => {
    const iso = vietnamDatetimeLocalToIso(values.reviewAtLocal);
    if (!iso) {
      ctx.addIssue({ code: "custom", path: ["reviewAtLocal"], message: "Ngày rà lại chưa đúng định dạng." });
      return;
    }
    const targetMs = Date.parse(iso);
    const nowMs = Date.now();
    if (targetMs <= nowMs) {
      ctx.addIssue({ code: "custom", path: ["reviewAtLocal"], message: "Ngày rà lại phải ở tương lai." });
    } else if (targetMs > nowMs + MAX_HOLD_DAYS_MS) {
      ctx.addIssue({
        code: "custom",
        path: ["reviewAtLocal"],
        message: "Ngày rà lại giữ tối thiểu tối đa 30 ngày kể từ hiện tại (BR08).",
      });
    }
  });
export type HoldMinimalScreenForm = z.infer<typeof holdMinimalScreenSchema>;

/** Server and client schema for retryPrivacyStores (Reason: 1..500 chars). */
export const retryStoresSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Nhập lý do thử lại các kho lỗi (1–500 ký tự).")
    .max(500, "Lý do tối đa 500 ký tự."),
});
export type RetryStoresForm = z.infer<typeof retryStoresSchema>;

/** Server and client schema for releaseMinimalPrivacyHold (reason: 1..2000 chars). */
export const releaseHoldSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Nhập lý do giải phóng giữ tối thiểu (1–2.000 ký tự).")
    .max(2000, "Lý do tối đa 2.000 ký tự."),
});
export type ReleaseHoldForm = z.infer<typeof releaseHoldSchema>;
