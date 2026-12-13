/**
 * The title of a notification, by the reader's role and the event type. Wording is verbatim from
 * docs/design/ui/screens/COM01.md and docs/design/notification-codes.md. A title never names the
 * child, the price or other private data (UC15, INV-63): the event type alone decides it.
 *
 * `eventType` is a free string in the contract; Đính approved the Lát 1 table on 03/12/2026 (#74),
 * and Manager recorded the Lát 2 codes in docs/design/notification-codes.md (W0-8).
 */
export type InboxRole = "PARENT" | "TUTOR";

/** Event types sent to either party of a class with identical wording (notification-codes.md). */
const COMMON_TITLES: readonly [string, string][] = [
  ["CLASS_CREATED", "Lớp học đã được chốt"],
  ["SESSION_CANCELLED", "Một buổi học đã bị hủy"],
  ["CLASS_ENDED", "Lớp học đã kết thúc"],
  ["CLASS_GOAL_PROPOSED", "Có đề xuất đổi mục tiêu lớp, cần bạn duyệt"],
  ["CLASS_GOAL_EFFECTIVE", "Mục tiêu lớp mới đã có hiệu lực"],
  ["CLASS_GOAL_REJECTED", "Đề xuất đổi mục tiêu lớp không được đồng ý"],
  ["SCHEDULE_CHANGE_PENDING", "Có đề xuất đổi lịch, cần bạn trả lời"],
  ["SCHEDULE_CHANGE_APPLIED", "Lịch học đã được đổi"],
  ["SCHEDULE_CHANGE_REJECTED", "Đề xuất đổi lịch không được đồng ý"],
  ["SCHEDULE_CHANGE_CANCELLED", "Đề xuất đổi lịch đã được rút lại"],
  ["SCHEDULE_CHANGE_EXPIRED", "Đề xuất đổi lịch đã hết hạn"],
  ["SCHEDULE_CHANGE_NOT_APPLICABLE", "Đề xuất đổi lịch không còn áp dụng được"],
];

const TITLES: Record<InboxRole, ReadonlyMap<string, string>> = {
  PARENT: new Map([
    ...COMMON_TITLES,
    ["OFFER_REJECTED", "Gia sư đã trả lời đề nghị của bạn"],
    ["OFFER_EXPIRED", "Một đề nghị của bạn đã hết hạn"],
    ["LESSON_LOG_PUBLISHED", "Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận"],
    ["LESSON_LOG_CONFIRMATION_REMINDER", "Nhắc lại: nhật ký buổi học đang chờ bạn xác nhận"],
  ]),
  TUTOR: new Map([
    ...COMMON_TITLES,
    ["OFFER_SENT", "Bạn có đề nghị nhận lớp mới"],
    ["OFFER_CANCELLED", "Phụ huynh đã hủy một đề nghị"],
    // Figma has no tutor wording for an expired offer: Đính chose this one, in the tutor's voice (#74, 28/11/2026).
    ["OFFER_EXPIRED", "Một đề nghị nhận lớp đã hết hạn"],
  ]),
};

// An event type the app does not know yet still shows and can be marked read (Đính, #74, 28/11/2026).
export const UNKNOWN_EVENT_TITLE = "Bạn có thông báo mới";

export function eventTitle(role: InboxRole, eventType: string): string {
  return TITLES[role].get(eventType) ?? UNKNOWN_EVENT_TITLE;
}
