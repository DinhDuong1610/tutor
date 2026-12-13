import { z } from "zod";
import { UUID_RE } from "@/shared/lib/admin";

const optionalCaseIdField = z
  .string()
  .trim()
  .refine((value) => value.length === 0 || UUID_RE.test(value), {
    message: "Mã vụ việc phải đúng định dạng UUID.",
  });

const reasonField = z
  .string()
  .trim()
  .min(1, "Nhập lý do hạn chế hoặc mở khóa (1–500 ký tự).")
  .max(500, "Lý do tối đa 500 ký tự.");

/** Server payload schema for lockAccount and unlockAccount (LockAccountInput). */
export const restrictionPayloadSchema = z.object({
  caseId: optionalCaseIdField.optional(),
  reason: reasonField,
});
export type RestrictionPayload = z.infer<typeof restrictionPayloadSchema>;

/** Client screen schema: caseId is required unless the caller holds MANAGE_SUPPORT. */
export function makeRestrictionScreenSchema(requiresCaseId: boolean) {
  return z.object({
    caseId: requiresCaseId
      ? z.string().trim().regex(UUID_RE, "Nhập mã vụ việc mở liên quan đúng định dạng UUID.")
      : optionalCaseIdField,
    reason: reasonField,
  });
}
export type RestrictionScreenForm = { caseId: string; reason: string };

/** AD05 account lookup form (DECISIONS S0/S7: server verifies class membership via getAdminAccountView). */
export const accountLookupSchema = z.object({
  accountId: z.string().trim().regex(UUID_RE, "Nhập mã tài khoản đúng định dạng UUID."),
});
export type AccountLookupFormValues = z.infer<typeof accountLookupSchema>;
