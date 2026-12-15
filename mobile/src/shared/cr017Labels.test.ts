import {
  ADMIN_DIVISION_LEVEL_LABELS,
  CANDIDATE_HISTORY_LABELS,
  CURRICULUM_LABELS,
  CURRICULUM_OPTIONS,
  CURRICULUM_ORDER,
  CURRICULUM_UNKNOWN_LABEL,
  LEARNING_GOAL_LABELS,
  LEARNING_GOAL_OPTIONS,
  LEARNING_GOAL_ORDER,
  NEED_GOAL_REMINDER,
  ONLINE_TOOL_LABELS,
  ONLINE_TOOL_OPTIONS,
  ONLINE_TOOL_ORDER,
  SCORE_COMPONENT_LABELS,
  TEACHING_AREA_KIND_LABELS,
  TEACHING_MODE_LABELS,
  TEACHING_MODE_OPTIONS,
  TEACHING_MODE_ORDER,
  TEACHING_STYLE_LABELS,
  TEACHING_STYLE_OPTIONS,
  TEACHING_STYLE_ORDER,
  TUTOR_GENDER_FIELD_LABEL,
  TUTOR_GENDER_FILTER_LABELS,
  TUTOR_GENDER_LABELS,
  TUTOR_GENDER_OPTIONS,
  TUTOR_GENDER_ORDER,
  TUTOR_GENDER_UNDECLARED_LABEL,
  TUTOR_OCCUPATION_LABELS,
  TUTOR_OCCUPATION_OPTIONS,
  TUTOR_OCCUPATION_ORDER,
  VERIFICATION_KIND_LABELS,
  VERIFICATION_KIND_ORDER,
  formatDivisionLocation,
  formatTeachingAreaSummary,
  labelForCurriculum,
  labelForLearningGoal,
  labelForOnlineTool,
  labelForTeachingMode,
  labelForTeachingStyle,
  labelForTutorGender,
  labelForTutorOccupation,
  labelForVerificationKind,
  type AdminDivisionLevel,
  type CandidateHistory,
  type Curriculum,
  type LearningGoal,
  type OnlineTool,
  type ScoreComponentKey,
  type TeachingAreaKind,
  type TeachingMode,
  type TeachingStyle,
  type TutorGender,
  type TutorOccupation,
  type VerificationKind,
} from "./cr017Labels";

const RAW_ENUM_PATTERN = /^[A-Z0-9]+(?:_[A-Z0-9]+)+$/;

describe("CR-017 Vietnamese labels (Appendix B)", () => {
  it("maps every LearningGoal code with exact Appendix B wording and description", () => {
    const expected: Record<LearningGoal, { label: string; description: string }> = {
      FOUNDATION: { label: "Lấy lại gốc", description: "Ôn lại kiến thức nền còn hổng" },
      CONSOLIDATE: { label: "Củng cố bài trên lớp", description: "Theo kịp và chắc bài đang học" },
      ADVANCED: { label: "Nâng cao", description: "Bài khó hơn chương trình" },
      GIFTED_EXAM: { label: "Ôn thi học sinh giỏi", description: "Luyện đề thi học sinh giỏi" },
      GRADE10_ENTRANCE: { label: "Ôn thi vào lớp 10", description: "Luyện đề và chiến lược thi" },
    };
    expect(LEARNING_GOAL_ORDER).toHaveLength(5);
    for (const code of LEARNING_GOAL_ORDER) {
      expect(LEARNING_GOAL_LABELS[code]).toEqual(expected[code]);
      expect(labelForLearningGoal(code)).toBe(expected[code].label);
      expect(LEARNING_GOAL_LABELS[code].label).not.toMatch(RAW_ENUM_PATTERN);
    }
    expect(LEARNING_GOAL_OPTIONS.map((o) => o.value)).toEqual([...LEARNING_GOAL_ORDER]);
  });

  it("maps every Curriculum code with exact Appendix B wording and null fallback", () => {
    const expected: Record<Curriculum, string> = {
      KET_NOI_TRI_THUC: "Kết nối tri thức với cuộc sống",
      CHAN_TROI_SANG_TAO: "Chân trời sáng tạo",
      CANH_DIEU: "Cánh Diều",
      INTERNATIONAL: "Chương trình quốc tế",
    };
    expect(CURRICULUM_ORDER).toHaveLength(4);
    for (const code of CURRICULUM_ORDER) {
      expect(CURRICULUM_LABELS[code]).toBe(expected[code]);
      expect(labelForCurriculum(code)).toBe(expected[code]);
    }
    expect(CURRICULUM_UNKNOWN_LABEL).toBe("Không rõ");
    expect(labelForCurriculum(null)).toBe("Không rõ");
    expect(labelForCurriculum(undefined)).toBe("Không rõ");
    expect(CURRICULUM_OPTIONS.map((o) => o.value)).toEqual([...CURRICULUM_ORDER]);
  });

  it("maps every TeachingStyle code with exact Appendix B wording and description", () => {
    const expected: Record<TeachingStyle, { label: string; description: string }> = {
      PATIENT_EXPLAINING: { label: "Giảng chậm, kỹ", description: "Giải thích từng bước, nhắc lại khi cần" },
      PRACTICE_FOCUSED: { label: "Luyện nhiều bài tập", description: "Học qua làm bài, chữa bài" },
      ENCOURAGING: { label: "Khích lệ, nhẹ nhàng", description: "Động viên, giữ hứng thú" },
      STRUCTURED_STRICT: { label: "Kỷ luật, có kế hoạch", description: "Mục tiêu rõ, kiểm tra đều" },
      INTERACTIVE: { label: "Hỏi đáp, tương tác", description: "Đặt câu hỏi để con tự nghĩ" },
    };
    expect(TEACHING_STYLE_ORDER).toHaveLength(5);
    for (const code of TEACHING_STYLE_ORDER) {
      expect(TEACHING_STYLE_LABELS[code]).toEqual(expected[code]);
      expect(labelForTeachingStyle(code)).toBe(expected[code].label);
    }
    expect(TEACHING_STYLE_OPTIONS.map((o) => o.value)).toEqual([...TEACHING_STYLE_ORDER]);
  });

  it("maps every TeachingMode code with exact Appendix B wording", () => {
    const expected: Record<TeachingMode, string> = {
      ONLINE: "Học trực tuyến",
      IN_PERSON: "Học trực tiếp",
      BOTH: "Cả hai",
    };
    expect(TEACHING_MODE_ORDER).toHaveLength(3);
    for (const code of TEACHING_MODE_ORDER) {
      expect(TEACHING_MODE_LABELS[code]).toBe(expected[code]);
      expect(labelForTeachingMode(code)).toBe(expected[code]);
    }
    expect(TEACHING_MODE_OPTIONS.map((o) => o.value)).toEqual([...TEACHING_MODE_ORDER]);
  });

  it("maps every OnlineTool code with exact Appendix B wording", () => {
    const expected: Record<OnlineTool, string> = {
      DRAWING_TABLET: "Bảng vẽ điện tử",
      CAMERA: "Camera",
      WHITEBOARD_APP: "Bảng trắng trực tuyến",
      SCREEN_SHARING: "Chia sẻ màn hình",
    };
    expect(ONLINE_TOOL_ORDER).toHaveLength(4);
    for (const code of ONLINE_TOOL_ORDER) {
      expect(ONLINE_TOOL_LABELS[code]).toBe(expected[code]);
      expect(labelForOnlineTool(code)).toBe(expected[code]);
    }
    expect(ONLINE_TOOL_OPTIONS.map((o) => o.value)).toEqual([...ONLINE_TOOL_ORDER]);
  });

  it("maps every TutorOccupation code with exact Appendix B wording", () => {
    const expected: Record<TutorOccupation, string> = {
      UNIVERSITY_STUDENT: "Sinh viên",
      SCHOOL_TEACHER: "Giáo viên đang dạy",
      RETIRED_TEACHER: "Giáo viên đã nghỉ hưu",
      OTHER: "Khác",
    };
    expect(TUTOR_OCCUPATION_ORDER).toHaveLength(4);
    for (const code of TUTOR_OCCUPATION_ORDER) {
      expect(TUTOR_OCCUPATION_LABELS[code]).toBe(expected[code]);
      expect(labelForTutorOccupation(code)).toBe(expected[code]);
    }
    expect(TUTOR_OCCUPATION_OPTIONS.map((o) => o.value)).toEqual([...TUTOR_OCCUPATION_ORDER]);
  });

  it("maps every TutorGender code and Appendix B wording for tutor and parent filters", () => {
    const expected: Record<TutorGender, string> = {
      FEMALE: "Nữ",
      MALE: "Nam",
    };
    expect(TUTOR_GENDER_ORDER).toHaveLength(2);
    for (const code of TUTOR_GENDER_ORDER) {
      expect(TUTOR_GENDER_LABELS[code]).toBe(expected[code]);
      expect(labelForTutorGender(code)).toBe(expected[code]);
    }
    expect(TUTOR_GENDER_UNDECLARED_LABEL).toBe("Không khai");
    expect(labelForTutorGender(null)).toBe("Không khai");
    expect(TUTOR_GENDER_FIELD_LABEL).toBe("Giới tính (không hiện cho phụ huynh)");
    expect(TUTOR_GENDER_FILTER_LABELS).toEqual({
      FEMALE: "Chỉ gợi ý gia sư nữ",
      MALE: "Chỉ gợi ý gia sư nam",
    });
    expect(TUTOR_GENDER_OPTIONS.map((o) => o.value)).toEqual([...TUTOR_GENDER_ORDER]);
  });

  it("maps VerificationKind, TeachingAreaKind, AdminDivisionLevel, CandidateHistory, and CandidateScores", () => {
    const verifications: VerificationKind[] = ["DEGREE", "EXPERIENCE", "CRIMINAL_RECORD"];
    for (const code of verifications) {
      expect(VERIFICATION_KIND_LABELS[code].length).toBeGreaterThan(0);
      expect(labelForVerificationKind(code)).toBe(VERIFICATION_KIND_LABELS[code]);
      expect(VERIFICATION_KIND_LABELS[code]).not.toMatch(RAW_ENUM_PATTERN);
    }
    expect(VERIFICATION_KIND_ORDER).toEqual(verifications);

    const areaKinds: TeachingAreaKind[] = ["RADIUS", "LIST"];
    for (const kind of areaKinds) {
      expect(TEACHING_AREA_KIND_LABELS[kind].length).toBeGreaterThan(0);
      expect(TEACHING_AREA_KIND_LABELS[kind]).not.toMatch(RAW_ENUM_PATTERN);
    }

    const divisionLevels: AdminDivisionLevel[] = ["PROVINCE", "WARD"];
    for (const level of divisionLevels) {
      expect(ADMIN_DIVISION_LEVEL_LABELS[level].length).toBeGreaterThan(0);
    }

    const histories: CandidateHistory[] = ["NONE", "THIS_STUDENT", "SIBLING"];
    for (const history of histories) {
      expect(CANDIDATE_HISTORY_LABELS[history].length).toBeGreaterThan(0);
      expect(CANDIDATE_HISTORY_LABELS[history]).not.toMatch(RAW_ENUM_PATTERN);
    }

    const scoreKeys: ScoreComponentKey[] = ["s", "e", "a", "d", "m", "v", "total"];
    for (const key of scoreKeys) {
      expect(SCORE_COMPONENT_LABELS[key].length).toBeGreaterThan(0);
      expect(SCORE_COMPONENT_LABELS[key]).not.toContain("%");
      expect(SCORE_COMPONENT_LABELS[key]).not.toContain("phù hợp");
    }
  });

  it("includes exact PH04 health/PII reminder and location/area formatters", () => {
    expect(NEED_GOAL_REMINDER).toBe(
      "Mô tả việc học của con. Không ghi tên, trường, số điện thoại hay thông tin sức khỏe của con.",
    );

    expect(formatDivisionLocation({ teachingMode: "ONLINE", wardCode: null, wardName: null })).toBe("Học trực tuyến");
    expect(
      formatDivisionLocation({ teachingMode: "IN_PERSON", wardCode: "26734", wardName: "Phường Bến Nghé" }),
    ).toBe("Học trực tiếp · Phường Bến Nghé");
    expect(formatDivisionLocation({ teachingMode: "BOTH", wardCode: "26734", wardName: null })).toBe(
      "Cả hai · Mã xã/phường 26734",
    );

    expect(formatTeachingAreaSummary({ kind: "RADIUS", radiusKm: 10 })).toBe("Trong bán kính 10 km");
    expect(formatTeachingAreaSummary({ kind: "LIST", divisionCodes: ["79", "26734"] }, { "79": "TP. Hồ Chí Minh" })).toBe(
      "TP. Hồ Chí Minh, Mã đơn vị 26734",
    );
  });
});
