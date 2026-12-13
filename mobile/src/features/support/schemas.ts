import { z } from "zod";
import { lengthOf } from "@/shared/form/length";

export const CATEGORY_MAX = 100;
export const DESCRIPTION_MAX = 2000;
export const MESSAGE_MAX = 2000;
export const REASON_MAX = 500;

export const createSupportCaseSchema = z
  .object({
    categoryChoice: z.string().min(1, "Chọn phân loại sự cố."),
    customCategory: z.string(),
    relatedClassId: z.string().nullable(),
    description: z
      .string()
      .trim()
      .min(1, "Nhập mô tả sự cố.")
      .refine((value) => lengthOf(value) <= DESCRIPTION_MAX, "Mô tả tối đa 2.000 ký tự."),
  })
  .superRefine((value, ctx) => {
    if (value.categoryChoice === "OTHER") {
      const trimmed = value.customCategory.trim();
      if (trimmed.length === 0) {
        ctx.addIssue({
          code: "custom",
          path: ["customCategory"],
          message: "Nhập phân loại sự cố.",
        });
      } else if (lengthOf(trimmed) > CATEGORY_MAX) {
        ctx.addIssue({
          code: "custom",
          path: ["customCategory"],
          message: "Phân loại tối đa 100 ký tự.",
        });
      }
    }
  });

export type CreateSupportCaseForm = z.infer<typeof createSupportCaseSchema>;

export const supportMessageSchema = z.object({
  text: z
    .string()
    .trim()
    .min(1, "Nhập nội dung phản hồi.")
    .refine((value) => lengthOf(value) <= MESSAGE_MAX, "Phản hồi tối đa 2.000 ký tự."),
});

export type SupportMessageForm = z.infer<typeof supportMessageSchema>;

export const grantReasonSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, "Nhập lý do.")
    .refine((value) => lengthOf(value) <= REASON_MAX, "Lý do tối đa 500 ký tự."),
});

export type GrantReasonForm = z.infer<typeof grantReasonSchema>;
