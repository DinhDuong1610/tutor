# Mã thông báo trong ứng dụng (W0-8)

Nguồn sự thật: `platform/api/Notifications.deliver()` lưu **loại sự kiện outbox** làm `template_code`; hợp đồng trả ở `Notification.eventType` (chuỗi tự do, không enum). Một sự kiện tạo tối đa một thông báo cho mỗi người nhận (`ON CONFLICT (recipient_id, event_id)`). Quản trị không nhận thông báo trong ứng dụng.

Câu chữ hiện ở `mobile/src/features/notifications/eventTitle.ts`, theo vai. Mã không có câu chữ hiện "Bạn có thông báo mới". Cột "Câu chữ" là bản Manager chốt cho mã còn thiếu (S6 thêm khi làm COM01, khe S6a bước 7). "Bên kia" là người còn lại của lớp so với người thực hiện (`actorId`).

| Mã | Phát từ | Người nhận | Đích | Câu chữ (tiêu đề) |
|---|---|---|---|---|
| OFFER_SENT | OfferNotifications | gia sư | OFFER | đã có |
| OFFER_REJECTED | OfferNotifications | phụ huynh | OFFER | đã có |
| OFFER_CANCELLED | OfferNotifications | gia sư | OFFER | đã có |
| OFFER_EXPIRED | OfferNotifications | cả hai | OFFER | đã có |
| CLASS_CREATED | OfferNotifications | cả hai | CLASS | đã có |
| SESSION_CANCELLED | ClassCommandNotifications | bên kia | SESSION | Một buổi học đã bị hủy |
| CLASS_ENDED | ClassCommandNotifications | bên kia | CLASS | Lớp học đã kết thúc |
| CLASS_GOAL_PROPOSED | ClassCommandNotifications | bên kia | CLASS_GOAL | Có đề xuất đổi mục tiêu lớp, cần bạn duyệt |
| CLASS_GOAL_EFFECTIVE | ClassCommandNotifications | bên kia | CLASS_GOAL | Mục tiêu lớp mới đã có hiệu lực |
| CLASS_GOAL_REJECTED | ClassCommandNotifications | bên kia | CLASS_GOAL | Đề xuất đổi mục tiêu lớp không được đồng ý |
| SCHEDULE_CHANGE_PENDING | ScheduleChangeNotifications | bên kia | SCHEDULE_CHANGE | Có đề xuất đổi lịch, cần bạn trả lời |
| SCHEDULE_CHANGE_APPLIED | ScheduleChangeNotifications | bên kia | SCHEDULE_CHANGE | Lịch học đã được đổi |
| SCHEDULE_CHANGE_REJECTED | ScheduleChangeNotifications | bên kia | SCHEDULE_CHANGE | Đề xuất đổi lịch không được đồng ý |
| SCHEDULE_CHANGE_CANCELLED | ScheduleChangeNotifications | bên kia | SCHEDULE_CHANGE | Đề xuất đổi lịch đã được rút lại |
| SCHEDULE_CHANGE_EXPIRED | ScheduleChangeNotifications | bên kia | SCHEDULE_CHANGE | Đề xuất đổi lịch đã hết hạn |
| SCHEDULE_CHANGE_NOT_APPLICABLE | ScheduleChangeNotifications | bên kia | SCHEDULE_CHANGE | Đề xuất đổi lịch không còn áp dụng được |
| LESSON_LOG_PUBLISHED | LessonLogNotifications | phụ huynh | LESSON_LOG_VERSION | Gia sư đã gửi nhật ký buổi học, cần bạn xác nhận |
| LESSON_LOG_CONFIRMATION_REMINDER | LessonLogNotifications (sau 72 giờ, một lần) | phụ huynh | LESSON_LOG_VERSION | Nhắc lại: nhật ký buổi học đang chờ bạn xác nhận |

Mã mới (UC14 hỗ trợ, UC16 xóa dữ liệu, học liệu) do luồng làm thao tác đó thêm dòng vào bảng này cùng commit, và S6 thêm câu chữ. Câu chữ không chứa tên trẻ hay nội dung học (INV-63): màn đích mới hiện chi tiết sau khi kiểm quyền.
