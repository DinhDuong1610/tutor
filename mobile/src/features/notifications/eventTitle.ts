/**
 * The title of a notification, by the reader's role and the event type. Existing labels follow
 * COM01.md/notification-codes.md; U2c adds labels for the events implemented by backend streams. A title never names the
 * child, the price or other private data (UC15, INV-63): the event type alone decides it.
 *
 * `eventType` is a free string in the contract; Đính approved the Lát 1 table on 03/12/2026 (#74),
 * and Manager recorded the Lát 2 codes in docs/design/notification-codes.md (W0-8).
 */
export type InboxRole = "PARENT" | "TUTOR";

/** Event types sent to either party of a class with identical wording (notification-codes.md). */
const COMMON_TITLES: readonly [string, string][] = [
  ["MATERIAL_EXTRACTION_REVIEW", "Học liệu đã trích xuất, cần kiểm tra đoạn nguồn"],
  ["MATERIAL_EXTRACTION_FAILED", "Không trích xuất được học liệu"],
  ["PLAN_PUBLISHED", "Gia sư đã công bố bài soạn cho buổi học"],
  ["SUPPORT_MESSAGE_APPENDED", "Vụ việc hỗ trợ có tin nhắn mới"],
  ["SUPPORT_CASE_ASSIGNED", "Vụ việc hỗ trợ đã có người xử lý"],
  ["SUPPORT_CASE_TRANSITIONED", "Trạng thái vụ việc hỗ trợ đã thay đổi"],
  ["SUPPORT_ACCOUNT_LOCKED", "Một tài khoản trong lớp đã bị khóa"],
  ["SUPPORT_ACCESS_REQUESTED", "Có yêu cầu xem học liệu để hỗ trợ, cần bạn duyệt"],
  ["SUPPORT_ACCESS_APPROVED", "Yêu cầu xem học liệu hỗ trợ đã được đồng ý"],
  ["SUPPORT_ACCESS_REJECTED", "Yêu cầu xem học liệu hỗ trợ không được đồng ý"],
  ["SUPPORT_ACCESS_CANCELLED", "Yêu cầu xem học liệu hỗ trợ đã được hủy"],
  ["SUPPORT_ACCESS_REVOKED", "Quyền xem học liệu hỗ trợ đã bị thu hồi"],
  ["privacy.held", "Yêu cầu xóa dữ liệu đang được giữ tối thiểu"],
  ["privacy.hold-released", "Đã giải phóng phần dữ liệu giữ tối thiểu"],
  ["privacy.hold-review-due", "Đến hạn rà soát dữ liệu giữ tối thiểu"],
  ["privacy.partial-failure", "Yêu cầu xóa dữ liệu cần được xử lý tiếp"],
  ["privacy.active-stores-purged", "Đã xóa dữ liệu tại các kho đang hoạt động"],
  ["privacy.closed", "Yêu cầu xóa dữ liệu đã hoàn tất"],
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

/** Only event metadata is available here; details are read after current access is checked. */
export function eventDescription(eventType: string): string {
  if (eventType === "OFFER_EXPIRED") return "Quá thời hạn chờ phản hồi · Đã đóng tự động";
  if (eventType.startsWith("OFFER_")) return "Mở đề nghị để xem phản hồi và lịch học";
  if (eventType === "CLASS_CREATED") return "Mở lớp để xem lịch học và thỏa thuận đã chốt";
  if (eventType.startsWith("SCHEDULE_CHANGE_") || eventType === "SESSION_CANCELLED") return "Mở lớp để kiểm tra lịch học mới nhất";
  if (eventType.startsWith("CLASS_GOAL_")) return "Mở lớp để xem mục tiêu và lịch sử thay đổi";
  if (eventType.startsWith("LESSON_LOG_")) return "Mở nhật ký buổi học để xem nội dung và xác nhận";
  if (eventType.startsWith("MATERIAL_")) return "Mở học liệu để xem trạng thái nguồn";
  if (eventType === "PLAN_PUBLISHED") return "Xem bài soạn đã công bố trong lớp học";
  if (eventType.startsWith("SUPPORT_")) return "Xem cập nhật trong mục Hỗ trợ";
  if (eventType.startsWith("privacy.")) return "Xem tình trạng yêu cầu trong Quyền dữ liệu";
  return "Mở thông báo để xem chi tiết";
}
