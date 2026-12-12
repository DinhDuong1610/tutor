import { z } from "zod";
import { UUID_RE, vietnamDatetimeLocalToIso } from "@/shared/lib/admin";

const optionalUuid = (message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value.length === 0 || UUID_RE.test(value), { message });

const optionalLocalDatetime = (message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value.length === 0 || vietnamDatetimeLocalToIso(value) !== null, { message });

/** AD10 filter form schema matching listAuditEvents query parameters. */
export const auditFilterSchema = z
  .object({
    actorId: optionalUuid("Nhập mã người thực hiện đúng định dạng UUID."),
    objectId: optionalUuid("Nhập mã đối tượng đúng định dạng UUID."),
    objectType: z.string().trim().max(100, "Loại đối tượng tối đa 100 ký tự."),
    eventType: z.string().trim().max(100, "Loại thao tác tối đa 100 ký tự."),
    traceId: z.string().trim().max(100, "Mã truy vết tối đa 100 ký tự."),
    fromLocal: optionalLocalDatetime("Thời điểm bắt đầu chưa đúng định dạng."),
    toLocal: optionalLocalDatetime("Thời điểm kết thúc chưa đúng định dạng."),
  })
  .superRefine((values, ctx) => {
    if (!values.fromLocal || !values.toLocal) return;
    const fromIso = vietnamDatetimeLocalToIso(values.fromLocal);
    const toIso = vietnamDatetimeLocalToIso(values.toLocal);
    if (fromIso && toIso && Date.parse(fromIso) > Date.parse(toIso)) {
      ctx.addIssue({
        code: "custom",
        path: ["toLocal"],
        message: "Thời điểm kết thúc không được trước thời điểm bắt đầu.",
      });
    }
  });

export type AuditFilterFormValues = z.infer<typeof auditFilterSchema>;
