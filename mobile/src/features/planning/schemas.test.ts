import { ACTIVITY_KIND_LABELS, aiDisabledMessage, aiJobFailureMessage, sumActivityMinutes } from "./labels";
import { activitySchema, buildDraftInput, contextTopicSchema, homeworkSchema, planOverviewSchema } from "./schemas";

describe("planning schemas and labels", () => {
  it("validates topic length by Unicode code points", () => {
    const ok500 = "😀".repeat(500);
    expect(contextTopicSchema.safeParse({ topic: ok500 }).success).toBe(true);
    expect(contextTopicSchema.safeParse({ topic: `${ok500}a` }).success).toBe(false);
    expect(contextTopicSchema.safeParse({ topic: "   " }).success).toBe(false);
  });

  it("validates plan overview title and goal bounds", () => {
    expect(planOverviewSchema.safeParse({ title: "Ôn tập", goal: "Nắm chắc hằng đẳng thức." }).success).toBe(true);
    expect(planOverviewSchema.safeParse({ title: "", goal: "OK" }).success).toBe(false);
    expect(planOverviewSchema.safeParse({ title: "a".repeat(201), goal: "OK" }).success).toBe(false);
    expect(planOverviewSchema.safeParse({ title: "OK", goal: "a".repeat(2001) }).success).toBe(false);
  });

  it("validates activity integer minutes 0..120 and content", () => {
    expect(
      activitySchema.parse({ kind: "SUMMARY", minutesText: "0", content: "Tổng kết nhanh" }),
    ).toEqual({ kind: "SUMMARY", minutes: 0, content: "Tổng kết nhanh" });
    expect(activitySchema.safeParse({ kind: "PRACTICE", minutesText: "120", content: "Luyện tập" }).success).toBe(true);
    expect(activitySchema.safeParse({ kind: "PRACTICE", minutesText: "121", content: "Quá giờ" }).success).toBe(false);
    expect(activitySchema.safeParse({ kind: "PRACTICE", minutesText: "15.5", content: "Lẻ" }).success).toBe(false);
    expect(activitySchema.safeParse({ kind: "PRACTICE", minutesText: "15", content: "   " }).success).toBe(false);
  });

  it("validates homework and privateDraftAnswer bounds", () => {
    expect(homeworkSchema.safeParse({ homework: "", privateDraftAnswer: "" }).success).toBe(true);
    expect(homeworkSchema.safeParse({ homework: "a".repeat(20001), privateDraftAnswer: "" }).success).toBe(false);
    expect(homeworkSchema.safeParse({ homework: "", privateDraftAnswer: "a".repeat(20001) }).success).toBe(false);
  });

  it("re-indexes activity ordinals via buildDraftInput and computes total minutes and error labels", () => {
    const built = buildDraftInput({
      contextId: null,
      title: "Bài 1",
      goal: "Mục tiêu",
      activities: [
        { ordinal: 3, kind: "REVIEW", content: "A", minutes: 20 },
        { ordinal: 9, kind: "APPLICATION", content: "B", minutes: 70 },
      ],
      homework: "BT",
      privateDraftAnswer: "DA",
      citations: [],
    });
    expect(built.activities.map((a) => a.ordinal)).toEqual([1, 2]);
    expect("contextId" in built).toBe(false);
    expect(sumActivityMinutes(built.activities)).toBe(90);
    expect(ACTIVITY_KIND_LABELS.DISCOVERY).toBe("Khám phá");
    expect(aiDisabledMessage(null)).toContain("tự soạn thủ công");
    expect(aiJobFailureMessage("UNKNOWN_CODE")).toContain("Không tạo được bản nháp bằng AI");
  });
});
