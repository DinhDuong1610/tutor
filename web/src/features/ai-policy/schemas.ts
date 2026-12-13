import { z } from "zod";
import { parsePositiveIntInput } from "./status";

const optionalText100 = (label: string) =>
  z.string().trim().max(100, `${label} tối đa 100 ký tự.`).nullable();

const reasonField = z
  .string()
  .trim()
  .min(1, "Nhập lý do thay đổi cấu hình (1–500 ký tự).")
  .max(500, "Lý do tối đa 500 ký tự.");

/** Server payload schema for updateAiPolicy (AiPolicyInput: never carries a secret key). */
export const aiPolicyPayloadSchema = z
  .object({
    enabled: z.boolean(),
    provider: optionalText100("Tên nhà cung cấp"),
    model: optionalText100("Tên model"),
    moneyCapVnd: z
      .number()
      .int("Trần chi phí phải là số nguyên VND.")
      .min(1, "Trần chi phí phải từ 1 ₫ trở lên.")
      .nullable(),
    reason: reasonField,
  })
  .superRefine((values, ctx) => {
    if (!values.enabled) return;
    if (!values.provider || values.provider.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["provider"],
        message: "Nhập nhà cung cấp AI trước khi bật AI.",
      });
    }
    if (!values.model || values.model.length === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["model"],
        message: "Nhập tên model AI trước khi bật AI.",
      });
    }
    if (values.moneyCapVnd === null || values.moneyCapVnd < 1) {
      ctx.addIssue({
        code: "custom",
        path: ["moneyCapVnd"],
        message: "Nhập trần chi phí từ 1 ₫ trở lên trước khi bật AI.",
      });
    }
  });
export type AiPolicyPayload = z.infer<typeof aiPolicyPayloadSchema>;

/** Client form schema for AD08 AI policy configuration (without any API key field). */
export const aiPolicyScreenSchema = z
  .object({
    enabled: z.enum(["false", "true"]),
    provider: z.string().trim().max(100, "Tên nhà cung cấp tối đa 100 ký tự."),
    model: z.string().trim().max(100, "Tên model tối đa 100 ký tự."),
    moneyCapVnd: z.string().trim(),
    reason: reasonField,
  })
  .superRefine((values, ctx) => {
    const parsedCap = parsePositiveIntInput(values.moneyCapVnd);
    if (parsedCap === "invalid") {
      ctx.addIssue({
        code: "custom",
        path: ["moneyCapVnd"],
        message: "Trần chi phí phải là số nguyên dương từ 1 ₫ trở lên.",
      });
    }
    if (values.enabled === "true") {
      if (values.provider.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["provider"],
          message: "Nhập nhà cung cấp AI trước khi bật AI.",
        });
      }
      if (values.model.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["model"],
          message: "Nhập tên model AI trước khi bật AI.",
        });
      }
      if (parsedCap === null) {
        ctx.addIssue({
          code: "custom",
          path: ["moneyCapVnd"],
          message: "Nhập trần chi phí từ 1 ₫ trở lên trước khi bật AI.",
        });
      }
    }
  });
export type AiPolicyScreenForm = z.infer<typeof aiPolicyScreenSchema>;

/** Client schema for emergency disable button when AI is currently enabled. */
export const emergencyDisableSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Nhập lý do tắt AI khẩn cấp (1–500 ký tự).")
    .max(500, "Lý do tối đa 500 ký tự."),
});
export type EmergencyDisableForm = z.infer<typeof emergencyDisableSchema>;
