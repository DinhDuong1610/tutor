import { z } from "zod";
import { normalizeVerifiedKinds, validateCriminalRecordIssuedOn } from "./status";

export const verificationKindSchema = z.enum(["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"]);

const decisionFields = {
  result: z.enum(["VERIFIED", "NEEDS_INFO", "REJECTED"], { message: "Chọn một kết quả." }),
  scope: z.string().trim().min(1, "Nhập phạm vi đã kiểm (1–200 ký tự).").max(200, "Phạm vi tối đa 200 ký tự."),
  reason: z.string().trim().min(1, "Nhập lý do (1–2.000 ký tự).").max(2000, "Lý do tối đa 2.000 ký tự."),
  verifiedKinds: z.array(verificationKindSchema).max(3, "Chọn tối đa 3 loại xác minh.").optional(),
  criminalRecordIssuedOn: z.string().trim().nullish(),
};

/** VerificationDecisionInput without the ids the page supplies; limits from the contract and AD04. */
export const decisionForm = z.object(decisionFields).superRefine((values, ctx) => {
  const kinds = values.verifiedKinds ?? [];
  if (new Set(kinds).size !== kinds.length) {
    ctx.addIssue({ code: "custom", path: ["verifiedKinds"], message: "Loại xác minh không được trùng lặp." });
  }
  if (values.result !== "VERIFIED" && kinds.length > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["verifiedKinds"],
      message: "Chỉ chọn mục đã kiểm khi kết quả là Xác minh.",
    });
  }
  const hasCriminalRecord = kinds.includes("CRIMINAL_RECORD");
  const issuedOn = values.criminalRecordIssuedOn?.trim() ?? "";
  if (hasCriminalRecord) {
    const check = validateCriminalRecordIssuedOn(issuedOn);
    if (!check.valid) {
      ctx.addIssue({ code: "custom", path: ["criminalRecordIssuedOn"], message: check.message });
    }
  } else if (issuedOn.length > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["criminalRecordIssuedOn"],
      message: "Chỉ nhập ngày cấp khi đã chọn Lý lịch tư pháp.",
    });
  }
});
export type DecisionForm = z.infer<typeof decisionForm>;

/** What the verifier must not let through to a parent before a class (BR07, INV-60). */
export const CONTACT_CHECK = "Mô tả không chứa thông tin liên hệ (số điện thoại, email, mạng xã hội)";
const CONTACT_FOUND = "Chỉ xác minh khi mô tả không có thông tin liên hệ. Có liên hệ thì chọn Yêu cầu bổ sung và ghi lý do.";

/**
 * The AD04 form: the decision plus the verifier's check of the description (#210, Đính 03/12/2026). The
 * check stays on this screen: the action sends only `decisionForm`, whose contract has no such field.
 */
export const decisionScreen = z
  .object({
    result: decisionFields.result,
    scope: decisionFields.scope,
    reason: decisionFields.reason,
    descriptionChecked: z.boolean(),
    verifiedKinds: z.array(verificationKindSchema),
    criminalRecordIssuedOn: z.string().trim(),
  })
  .superRefine((values, ctx) => {
    if (values.result === "VERIFIED" && !values.descriptionChecked) {
      ctx.addIssue({ code: "custom", path: ["descriptionChecked"], message: CONTACT_FOUND });
    }
    if (values.result === "VERIFIED" && values.verifiedKinds.includes("CRIMINAL_RECORD")) {
      const check = validateCriminalRecordIssuedOn(values.criminalRecordIssuedOn);
      if (!check.valid) {
        ctx.addIssue({ code: "custom", path: ["criminalRecordIssuedOn"], message: check.message });
      }
    }
  });
export type DecisionScreen = z.infer<typeof decisionScreen>;

/** The decision as the contract takes it, without the screen-only check or hidden fields. */
export function toDecision({ result, scope, reason, verifiedKinds, criminalRecordIssuedOn }: DecisionScreen): DecisionForm {
  const decision: DecisionForm = { result, scope, reason };
  if (result !== "VERIFIED") {
    return decision;
  }
  const normalizedKinds = normalizeVerifiedKinds(verifiedKinds);
  if (normalizedKinds.length === 0) {
    return decision;
  }
  decision.verifiedKinds = normalizedKinds;
  if (normalizedKinds.includes("CRIMINAL_RECORD") && criminalRecordIssuedOn.trim().length > 0) {
    decision.criminalRecordIssuedOn = criminalRecordIssuedOn.trim();
  }
  return decision;
}
