import { eventDescription, eventTitle, UNKNOWN_EVENT_TITLE } from "./eventTitle";

describe("U2c notification metadata", () => {
  it.each([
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
  ])("labels %s for both parties", (code, title) => {
    expect(eventTitle("PARENT", code)).toBe(title);
    expect(eventTitle("TUTOR", code)).toBe(title);
    expect(eventDescription(code)).not.toContain(code);
  });

  it("keeps unknown event codes private and preserves the fallback", () => {
    expect(eventTitle("PARENT", "NEW_UNRECOGNIZED_CODE")).toBe(UNKNOWN_EVENT_TITLE);
    expect(eventDescription("NEW_UNRECOGNIZED_CODE")).toBe("Mở thông báo để xem chi tiết");
  });

  it("uses context rather than repeating the timestamp in the subtitle", () => {
    expect(eventDescription("CLASS_CREATED")).toBe("Mở lớp để xem lịch học và thỏa thuận đã chốt");
    expect(eventDescription("OFFER_EXPIRED")).toBe("Quá thời hạn chờ phản hồi · Đã đóng tự động");
  });
});
