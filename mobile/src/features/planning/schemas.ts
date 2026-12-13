import { z } from "zod";
import { lengthOf } from "@/shared/form/length";
import type { Activity, ActivityKind, Citation, PlanDraftInput } from "./labels";

export const TOPIC_MAX = 500;
export const MAX_CONTEXT_SOURCES = 5;
export const PLAN_TITLE_MAX = 200;
export const PLAN_GOAL_MAX = 2000;
export const ACTIVITY_CONTENT_MAX = 20000;
export const ACTIVITY_MINUTES_MIN = 0;
export const ACTIVITY_MINUTES_MAX = 120;
export const MAX_ACTIVITIES = 50;
export const HOMEWORK_MAX = 20000;
export const PRIVATE_ANSWER_MAX = 20000;

export type ContextTopicForm = {
  topic: string;
};

export const contextTopicSchema = z
  .object({
    topic: z.string(),
  })
  .superRefine((values, ctx) => {
    const trimmed = values.topic.trim();
    if (lengthOf(trimmed) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["topic"],
        message: "Nhập chủ đề buổi học trước khi soạn bài.",
      });
    } else if (lengthOf(trimmed) > TOPIC_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["topic"],
        message: "Chủ đề buổi học tối đa 500 ký tự.",
      });
    }
  })
  .transform((values): ContextTopicForm => ({
    topic: values.topic.trim(),
  }));

export type PlanOverviewForm = {
  title: string;
  goal: string;
};

export const planOverviewSchema = z
  .object({
    title: z.string(),
    goal: z.string(),
  })
  .superRefine((values, ctx) => {
    const title = values.title.trim();
    const goal = values.goal.trim();
    if (lengthOf(title) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["title"],
        message: "Nhập tiêu đề giáo án.",
      });
    } else if (lengthOf(title) > PLAN_TITLE_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["title"],
        message: "Tiêu đề tối đa 200 ký tự.",
      });
    }
    if (lengthOf(goal) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["goal"],
        message: "Nhập mục tiêu buổi học.",
      });
    } else if (lengthOf(goal) > PLAN_GOAL_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["goal"],
        message: "Mục tiêu tối đa 2.000 ký tự.",
      });
    }
  })
  .transform((values): PlanOverviewForm => ({
    title: values.title.trim(),
    goal: values.goal.trim(),
  }));

export type ActivityFormInput = {
  kind: ActivityKind;
  minutesText: string;
  content: string;
};

export type ActivityFormOutput = {
  kind: ActivityKind;
  minutes: number;
  content: string;
};

const MINUTES_DIGITS = /^\d+$/;

export const activitySchema = z
  .object({
    kind: z.enum(["REVIEW", "DISCOVERY", "PRACTICE", "APPLICATION", "SUMMARY"]),
    minutesText: z.string(),
    content: z.string(),
  })
  .superRefine((values, ctx) => {
    const minStr = values.minutesText.trim();
    if (!MINUTES_DIGITS.test(minStr)) {
      ctx.addIssue({
        code: "custom",
        path: ["minutesText"],
        message: "Nhập số phút nguyên từ 0 đến 120.",
      });
    } else {
      const n = Number(minStr);
      if (!Number.isSafeInteger(n) || n < ACTIVITY_MINUTES_MIN || n > ACTIVITY_MINUTES_MAX) {
        ctx.addIssue({
          code: "custom",
          path: ["minutesText"],
          message: "Thời lượng hoạt động từ 0 đến 120 phút.",
        });
      }
    }

    const content = values.content.trim();
    if (lengthOf(content) === 0) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message: "Nhập nội dung hoạt động.",
      });
    } else if (lengthOf(content) > ACTIVITY_CONTENT_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["content"],
        message: "Nội dung hoạt động tối đa 20.000 ký tự.",
      });
    }
  })
  .transform((values): ActivityFormOutput => ({
    kind: values.kind,
    minutes: Number(values.minutesText.trim()),
    content: values.content.trim(),
  }));

export type HomeworkForm = {
  homework: string;
  privateDraftAnswer: string;
};

export const homeworkSchema = z
  .object({
    homework: z.string(),
    privateDraftAnswer: z.string(),
  })
  .superRefine((values, ctx) => {
    if (lengthOf(values.homework) > HOMEWORK_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["homework"],
        message: "Bài tập về nhà tối đa 20.000 ký tự.",
      });
    }
    if (lengthOf(values.privateDraftAnswer) > PRIVATE_ANSWER_MAX) {
      ctx.addIssue({
        code: "custom",
        path: ["privateDraftAnswer"],
        message: "Đáp án riêng tư tối đa 20.000 ký tự.",
      });
    }
  });

/** Re-indexes `ordinal` strictly from `1..n` after insert or delete and preserves/updates `citations`. */
export function buildDraftInput(
  draft: {
    contextId: string | null;
    title: string;
    goal: string;
    activities: readonly Activity[];
    homework: string;
    privateDraftAnswer: string;
    citations: readonly Citation[];
  },
  overrides: Partial<{
    baseVersionId: string;
    title: string;
    goal: string;
    activities: readonly Activity[];
    homework: string;
    privateDraftAnswer: string;
    citations: readonly Citation[];
  }> = {},
): PlanDraftInput {
  const activities = (overrides.activities ?? draft.activities).map((item, idx) => ({
    ordinal: idx + 1,
    kind: item.kind,
    content: item.content,
    minutes: item.minutes,
  }));
  return {
    ...(draft.contextId ? { contextId: draft.contextId } : {}),
    ...(overrides.baseVersionId ? { baseVersionId: overrides.baseVersionId } : {}),
    title: overrides.title ?? draft.title,
    goal: overrides.goal ?? draft.goal,
    activities,
    homework: overrides.homework ?? draft.homework,
    privateDraftAnswer: overrides.privateDraftAnswer ?? draft.privateDraftAnswer,
    citations: [...(overrides.citations ?? draft.citations)],
  };
}
