import { z } from "zod";
import { vietnamDatetimeLocalToIso } from "@/shared/lib/admin";

const optionalDatetimeLocal = z
  .string()
  .trim()
  .refine((value) => value.length === 0 || vietnamDatetimeLocalToIso(value) !== null, {
    message: "Thời điểm chưa đúng định dạng.",
  });

export const evaluationFilterSchema = z
  .object({
    metric: z.enum(["", "MATCH_FUNNEL", "SESSION_CONFIRMATION", "PLAN_APPROVAL"]),
    funnelMode: z.enum(["", "ALL", "S", "B"]),
    fromLocal: optionalDatetimeLocal,
    toLocal: optionalDatetimeLocal,
  })
  .superRefine((values, ctx) => {
    if (values.fromLocal && values.toLocal) {
      const fromIso = vietnamDatetimeLocalToIso(values.fromLocal);
      const toIso = vietnamDatetimeLocalToIso(values.toLocal);
      if (fromIso && toIso && Date.parse(fromIso) > Date.parse(toIso)) {
        ctx.addIssue({
          code: "custom",
          path: ["toLocal"],
          message: "Thời điểm kết thúc phải từ thời điểm bắt đầu trở đi.",
        });
      }
    }
  });
export type EvaluationFilterFormValues = z.infer<typeof evaluationFilterSchema>;
