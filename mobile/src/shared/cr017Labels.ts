import type { components } from "@tutorbridge/api-client";

export type TeachingMode = components["schemas"]["TeachingMode"];
export type LearningGoal = components["schemas"]["LearningGoal"];
export type Curriculum = components["schemas"]["Curriculum"];
export type TeachingStyle = components["schemas"]["TeachingStyle"];
export type OnlineTool = components["schemas"]["OnlineTool"];
export type TutorOccupation = components["schemas"]["TutorOccupation"];
export type TutorGender = components["schemas"]["TutorGender"];
export type VerificationKind = components["schemas"]["VerificationKind"];
export type TeachingArea = components["schemas"]["TeachingArea"];
export type TeachingAreaKind = TeachingArea["kind"];
export type DivisionCode = components["schemas"]["DivisionCode"];
export type DivisionLocation = components["schemas"]["DivisionLocation"];
export type AdminDivision = components["schemas"]["AdminDivision"];
export type AdminDivisionLevel = AdminDivision["level"];
export type Candidate = components["schemas"]["Candidate"];
export type CandidateHistory = NonNullable<Candidate["history"]>;
export type CandidateScores = components["schemas"]["CandidateScores"];
export type ScoreComponentKey = keyof CandidateScores;

export type DescribedLabel = {
  label: string;
  description: string;
};

/** Limits from CR-017 Appendix B and OpenAPI `TeachingArea`. */
export const MAX_PARENT_LEARNING_GOALS = 3;
export const MAX_TUTOR_LEARNING_GOALS = 5;
export const MAX_TUTOR_CURRICULA = 4;
export const MAX_TEACHING_STYLES = 3;
export const TEACHING_AREA_RADIUS_MIN = 1;
export const TEACHING_AREA_RADIUS_MAX = 30;
export const TEACHING_AREA_MAX_DIVISIONS = 50;

/** Verbatim reminder for the free-text goal input on PH04 (CR-017 Appendix B, INV-48). */
export const NEED_GOAL_REMINDER =
  "Mô tả việc học của con. Không ghi tên, trường, số điện thoại hay thông tin sức khỏe của con.";

export const LEARNING_GOAL_LABELS: Record<LearningGoal, DescribedLabel> = {
  FOUNDATION: {
    label: "Lấy lại gốc",
    description: "Ôn lại kiến thức nền còn hổng",
  },
  CONSOLIDATE: {
    label: "Củng cố bài trên lớp",
    description: "Theo kịp và chắc bài đang học",
  },
  ADVANCED: {
    label: "Nâng cao",
    description: "Bài khó hơn chương trình",
  },
  GIFTED_EXAM: {
    label: "Ôn thi học sinh giỏi",
    description: "Luyện đề thi học sinh giỏi",
  },
  GRADE10_ENTRANCE: {
    label: "Ôn thi vào lớp 10",
    description: "Luyện đề và chiến lược thi",
  },
};

export const CURRICULUM_LABELS: Record<Curriculum, string> = {
  KET_NOI_TRI_THUC: "Kết nối tri thức với cuộc sống",
  CHAN_TROI_SANG_TAO: "Chân trời sáng tạo",
  CANH_DIEU: "Cánh Diều",
  INTERNATIONAL: "Chương trình quốc tế",
};

export const CURRICULUM_UNKNOWN_LABEL = "Không rõ";

export const TEACHING_STYLE_LABELS: Record<TeachingStyle, DescribedLabel> = {
  PATIENT_EXPLAINING: {
    label: "Giảng chậm, kỹ",
    description: "Giải thích từng bước, nhắc lại khi cần",
  },
  PRACTICE_FOCUSED: {
    label: "Luyện nhiều bài tập",
    description: "Học qua làm bài, chữa bài",
  },
  ENCOURAGING: {
    label: "Khích lệ, nhẹ nhàng",
    description: "Động viên, giữ hứng thú",
  },
  STRUCTURED_STRICT: {
    label: "Kỷ luật, có kế hoạch",
    description: "Mục tiêu rõ, kiểm tra đều",
  },
  INTERACTIVE: {
    label: "Hỏi đáp, tương tác",
    description: "Đặt câu hỏi để con tự nghĩ",
  },
};

export const TEACHING_MODE_LABELS: Record<TeachingMode, string> = {
  ONLINE: "Học trực tuyến",
  IN_PERSON: "Học trực tiếp",
  BOTH: "Cả hai",
};

export const ONLINE_TOOL_LABELS: Record<OnlineTool, string> = {
  DRAWING_TABLET: "Bảng vẽ điện tử",
  CAMERA: "Camera",
  WHITEBOARD_APP: "Bảng trắng trực tuyến",
  SCREEN_SHARING: "Chia sẻ màn hình",
};

export const TUTOR_OCCUPATION_LABELS: Record<TutorOccupation, string> = {
  UNIVERSITY_STUDENT: "Sinh viên",
  SCHOOL_TEACHER: "Giáo viên đang dạy",
  RETIRED_TEACHER: "Giáo viên đã nghỉ hưu",
  OTHER: "Khác",
};

export const TUTOR_GENDER_LABELS: Record<TutorGender, string> = {
  FEMALE: "Nữ",
  MALE: "Nam",
};

export const TUTOR_GENDER_UNDECLARED_LABEL = "Không khai";
export const TUTOR_GENDER_FIELD_LABEL = "Giới tính (không hiện cho phụ huynh)";

export const TUTOR_GENDER_FILTER_LABELS: Record<TutorGender, string> = {
  FEMALE: "Chỉ gợi ý gia sư nữ",
  MALE: "Chỉ gợi ý gia sư nam",
};

export const VERIFICATION_KIND_LABELS: Record<VerificationKind, string> = {
  DEGREE: "Bằng cấp",
  EXPERIENCE: "Kinh nghiệm",
  CRIMINAL_RECORD: "Phiếu lý lịch tư pháp",
};

export const TEACHING_AREA_KIND_LABELS: Record<TeachingAreaKind, string> = {
  RADIUS: "Theo bán kính",
  LIST: "Chọn tỉnh, xã/phường",
};

export const ADMIN_DIVISION_LEVEL_LABELS: Record<AdminDivisionLevel, string> = {
  PROVINCE: "Tỉnh/Thành phố",
  WARD: "Xã/Phường",
};

export const CANDIDATE_HISTORY_LABELS: Record<CandidateHistory, string> = {
  NONE: "Chưa từng học",
  THIS_STUDENT: "Gia sư cũ của con",
  SIBLING: "Đã dạy con khác",
};

export const SCORE_COMPONENT_LABELS: Record<ScoreComponentKey, string> = {
  s: "Khớp nội dung mục tiêu",
  e: "Kinh nghiệm",
  a: "Lịch rảnh",
  d: "Khoảng cách",
  m: "Mục tiêu và phong cách",
  v: "Mức xác minh hồ sơ",
  total: "Tổng điểm xếp hạng",
};

export const LEARNING_GOAL_ORDER = [
  "FOUNDATION",
  "CONSOLIDATE",
  "ADVANCED",
  "GIFTED_EXAM",
  "GRADE10_ENTRANCE",
] as const satisfies readonly LearningGoal[];

export const CURRICULUM_ORDER = [
  "KET_NOI_TRI_THUC",
  "CHAN_TROI_SANG_TAO",
  "CANH_DIEU",
  "INTERNATIONAL",
] as const satisfies readonly Curriculum[];

export const TEACHING_STYLE_ORDER = [
  "PATIENT_EXPLAINING",
  "PRACTICE_FOCUSED",
  "ENCOURAGING",
  "STRUCTURED_STRICT",
  "INTERACTIVE",
] as const satisfies readonly TeachingStyle[];

export const TEACHING_MODE_ORDER = ["ONLINE", "IN_PERSON", "BOTH"] as const satisfies readonly TeachingMode[];

export const ONLINE_TOOL_ORDER = [
  "DRAWING_TABLET",
  "CAMERA",
  "WHITEBOARD_APP",
  "SCREEN_SHARING",
] as const satisfies readonly OnlineTool[];

export const TUTOR_OCCUPATION_ORDER = [
  "UNIVERSITY_STUDENT",
  "SCHOOL_TEACHER",
  "RETIRED_TEACHER",
  "OTHER",
] as const satisfies readonly TutorOccupation[];

export const TUTOR_GENDER_ORDER = ["FEMALE", "MALE"] as const satisfies readonly TutorGender[];

export const VERIFICATION_KIND_ORDER = [
  "DEGREE",
  "EXPERIENCE",
  "CRIMINAL_RECORD",
] as const satisfies readonly VerificationKind[];

export const LEARNING_GOAL_OPTIONS = LEARNING_GOAL_ORDER.map((value) => ({
  value,
  ...LEARNING_GOAL_LABELS[value],
}));

export const CURRICULUM_OPTIONS = CURRICULUM_ORDER.map((value) => ({
  value,
  label: CURRICULUM_LABELS[value],
}));

export const TEACHING_STYLE_OPTIONS = TEACHING_STYLE_ORDER.map((value) => ({
  value,
  ...TEACHING_STYLE_LABELS[value],
}));

export const TEACHING_MODE_OPTIONS = TEACHING_MODE_ORDER.map((value) => ({
  value,
  label: TEACHING_MODE_LABELS[value],
}));

export const ONLINE_TOOL_OPTIONS = ONLINE_TOOL_ORDER.map((value) => ({
  value,
  label: ONLINE_TOOL_LABELS[value],
}));

export const TUTOR_OCCUPATION_OPTIONS = TUTOR_OCCUPATION_ORDER.map((value) => ({
  value,
  label: TUTOR_OCCUPATION_LABELS[value],
}));

export const TUTOR_GENDER_OPTIONS = TUTOR_GENDER_ORDER.map((value) => ({
  value,
  label: TUTOR_GENDER_LABELS[value],
}));

export function labelForTeachingMode(mode: TeachingMode): string {
  return TEACHING_MODE_LABELS[mode];
}

export function labelForLearningGoal(goal: LearningGoal): string {
  return LEARNING_GOAL_LABELS[goal].label;
}

export function labelForCurriculum(curriculum: Curriculum | null | undefined): string {
  return curriculum ? CURRICULUM_LABELS[curriculum] : CURRICULUM_UNKNOWN_LABEL;
}

export function labelForTeachingStyle(style: TeachingStyle): string {
  return TEACHING_STYLE_LABELS[style].label;
}

export function labelForOnlineTool(tool: OnlineTool): string {
  return ONLINE_TOOL_LABELS[tool];
}

export function labelForTutorOccupation(occupation: TutorOccupation): string {
  return TUTOR_OCCUPATION_LABELS[occupation];
}

export function labelForTutorGender(gender: TutorGender | null | undefined): string {
  return gender ? TUTOR_GENDER_LABELS[gender] : TUTOR_GENDER_UNDECLARED_LABEL;
}

export function labelForVerificationKind(kind: VerificationKind): string {
  return VERIFICATION_KIND_LABELS[kind];
}

/** Formats a `DivisionLocation` from Offer/Class without exposing raw enum codes. */
export function formatDivisionLocation(location: DivisionLocation): string {
  const modeLabel = TEACHING_MODE_LABELS[location.teachingMode];
  if (location.teachingMode === "ONLINE" || (!location.wardName && !location.wardCode)) {
    return modeLabel;
  }
  const areaLabel = location.wardName?.trim() || `Mã xã/phường ${location.wardCode}`;
  return `${modeLabel} · ${areaLabel}`;
}

/** Summarizes a tutor's `TeachingArea` in Vietnamese. */
export function formatTeachingAreaSummary(
  area: TeachingArea,
  divisionNames?: Readonly<Record<string, string>>,
): string {
  if (area.kind === "RADIUS") {
    return area.radiusKm != null ? `Trong bán kính ${area.radiusKm} km` : TEACHING_AREA_KIND_LABELS.RADIUS;
  }
  const codes = area.divisionCodes ?? [];
  if (codes.length === 0) {
    return TEACHING_AREA_KIND_LABELS.LIST;
  }
  const names = codes.map((code) => divisionNames?.[code] ?? `Mã đơn vị ${code}`);
  return names.join(", ");
}
