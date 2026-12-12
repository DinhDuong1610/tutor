import { z } from "zod";

export const TITLE_MAX = 200;
export const BASIS_MAX = 500;

/** GS06 upload form (UploadInput limits: title 1..200, permissionBasis 1..500, rights confirmation). */
export const materialUploadSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Nhập tên hiển thị cho học liệu.")
    .max(TITLE_MAX, `Tên hiển thị tối đa ${TITLE_MAX} ký tự.`),
  permissionBasis: z
    .string()
    .trim()
    .min(1, "Nhập căn cứ được dùng tệp.")
    .max(BASIS_MAX, `Căn cứ tối đa ${BASIS_MAX} ký tự.`),
  confirmed: z.boolean().refine((value) => value, {
    message: "Cần xác nhận được phép dùng tệp cho lớp và không đưa thông tin liên hệ cá nhân.",
  }),
});

export type MaterialUploadFormInput = z.input<typeof materialUploadSchema>;
export type MaterialUploadForm = z.infer<typeof materialUploadSchema>;

/** GS07 grant form (GrantInput limits: basis 1..500, at least one capability selected). */
export const materialGrantSchema = z.object({
  basis: z
    .string()
    .trim()
    .min(1, "Nhập căn cứ cấp quyền.")
    .max(BASIS_MAX, `Căn cứ tối đa ${BASIS_MAX} ký tự.`),
});

export type MaterialGrantForm = z.infer<typeof materialGrantSchema>;
