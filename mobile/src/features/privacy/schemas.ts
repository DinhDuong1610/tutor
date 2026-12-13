import { z } from "zod";

export const PASSWORD_MAX = 128;

export const privacyReauthSchema = z.object({
  password: z
    .string()
    .min(1, "Nhập mật khẩu hiện tại để xác thực lại.")
    .max(PASSWORD_MAX, "Mật khẩu tối đa 128 ký tự."),
});

export type PrivacyReauthForm = z.infer<typeof privacyReauthSchema>;
