# Rà khả thi PLAN-R0 v2 — backend/AI

Đọc trên `chore/fork-baseline`; không build/test. Tham chiếu O = `contracts/openapi.yaml`, I = `contracts/internal-openapi.yaml`; Vn = migration tương ứng trong `backend/src/main/resources/db/migration/`. Đây là đề xuất, không phải quyết định đã duyệt.

**blocker — hợp đồng và phụ thuộc**

- **K1/S2-1:** `materials → learning.api.ConfirmedLogs` trái `backend/src/test/java/com/tutorbridge/ModuleBoundaries.java:21`. Cần projection nhật ký đủ xác nhận trong materials qua sự kiện, hoặc quyết định kiến trúc mới; interface không giải quyết chiều phụ thuộc.
- **S4-3/UC12:** `Submission` chỉ có `reviewed`, `imageIds` (O:11737); thiếu GET/list `ReviewVersion`, GET ảnh có kiểm quyền. Thêm `listSubmissionReviews`, `readSubmissionImage`; chuẩn hóa revision/ETag của aggregate nhận xét. `getAssignment` chỉ trả bản hiện tại: thêm `getAssignmentVersion` công khai không đáp án để mở đề của lần nộp cũ. Thêm đường PUT ảnh cho kho local và bảng staging: V4:91 chỉ lưu ảnh đã gắn submission.
- **S5-4/UC02:** thêm GET/list lời mời, GET liên kết để lấy trạng thái/revision; `Student` không chứa chúng (O:12360). Làm rõ `listStudents` cho STUDENT và mở quyền đọc lớp: hiện `backend/src/main/java/com/tutorbridge/classes/internal/ClassService.java:147` từ chối STUDENT; `identity/internal/StudentProfiles.java:162` chỉ chấp nhận PARENT. HS01 cần thay code cũ, vượt vùng “phần lời mời”.
- **S5-1/2/UC14, K8:** cần assigneeId, list grant theo case, GET grant; `SupportCase` thiếu `relatedClassId`, đối tượng tài khoản cần xử lý; `lockAccount` cần If-Match nhưng không có GET trạng thái/ETag tài khoản. Thêm projection quản trị giới hạn theo case. Thêm `listSupportGrantRequests`, `listSupportCaseEvents`; `SupportMessageInput`/DTO thiếu audience (V5:72). `listOwnOrAssignedCases` cần scope hàng chờ chưa phân công, state/assignee/category; `listAuditEvents` cần actor/object/event/time filters. Chốt quyền MANAGE_SUPPORT, không mở mọi case cho SUPPORT.
- **S5-3/UC16:** `PrivacyRequest` thiếu scope/subjectId/requesterId và thông tin giữ tối thiểu; thêm GET/list `PrivacyHold`, lọc `listPrivacyRequests` theo state/scope/subject. Nếu không, AD09/COM04 không biết đang xóa gì hoặc vì sao còn giữ (O:13127). Xóa nội dung APPROVED bị trigger chặn (V2:65); cần migration/quy trình purge có kiểm soát, không chỉ thêm `*Erasure`.

**should-fix — phần còn thiếu trong lịch giao**

- **S1-2:** `submitExtraction`/`ExtractionResult` thiếu `lowTextPages`, trong khi `MaterialVersion` bắt buộc trường này (O:10387; I:386). Chốt cách truyền trước triển khai. `ai-worker/README.md:5` xác nhận chưa có extractor và CLI; phải giao rõ, kể cả kiểm tệp độc hại.
- **S2-1/2:** thêm `getContext`, list job theo lớp/buổi, list/current plan-version theo buổi để tìm lại nháp sau đăng nhập. K6 cần cả payload embedding, lỗi AI, replay/fencing và ngân sách; `ai-worker/src/tutorbridge_worker/model.py:98` hiện chỉ có Extraction/Failure. Thêm API source/access/worker giữa các package trước; tránh planning↔worker vòng.
- **S3-2:** thêm list/get `ClassGoalVersion`, trạng thái đồng ý từng bên; `getClass` chỉ có mục tiêu hiệu lực. **S4-1:** thêm truy vấn nháp nhật ký hiện hành; `getCurrentLessonLog` chỉ đọc bản công bố.
- **S4-2/4:** `getEvaluationMetrics` mô tả kỳ/cohort nhưng `parameters: []` (O:6116); thêm from/to/asOf, cohortDays, funnelMode, metric/definitionVersion. `AggregateMetrics` thiếu asOf và phân biệt từng metric. `Progress.sourceSessionIds` không giới hạn: phân trang drill-down; thêm liên kết bài tập theo kỳ. K4 phải thống nhất payload/dedupe trước S3-2/S2-2.
- K2/K3 đúng hướng; kiểm trạng thái lớp đồng bộ, đóng bài bất đồng bộ. K9 cần thứ tự migration khi gộp lệch số. K10 còn thiếu expiry lời mời. K7 phụ thuộc worker/policy và không được tự chuyển B: INV-38 đòi phụ huynh chủ động chọn. K5 dùng AUDIT phù hợp; K8 vẫn thiếu dữ liệu như trên.

**suggestion — giờ thực hiện gồm test mỗi lát**

| Luồng | Ước lượng giờ |
|---|---|
| S1 | S1-1: 4–6; S1-2: 12–16; S1-3: 8–10 |
| S2 | S2-1: 18–24; S2-2: 10–14 |
| S3 | S3-1: 8–12; S3-2: 6–10; S3-3: 10–14 |
| S4 | S4-1: 10–14; S4-2: 5–8; S4-3: 16–22; S4-4: 4–6 |
| S5 | S5-1: 6–8; S5-2: 10–14; S5-3: 20–28; S5-4: 8–12 |
| S8 | S8-1: 4–6; S8-2: 6–10 |

Tách mỗi lượt ≤6 giờ: S1-2 thành queue/lease, HTTP/result, extractor/CLI; S2-1 thành context, quota/policy, AI/result; S4-3 thành giao bài, upload/nộp, nhận xét/đáp án; S5-3 thành block/ledger, purge/holds, restore. Lát khác vượt 6 giờ tách command/read rồi concurrency/security. S8 seed theo module sau migration; AT16 tách riêng sau tích hợp. Tổng 165–235 giờ, chưa gồm W0/W2/W3; kế hoạch có 18 lát, không phải 19. Khe C và S5-3 là đường găng; cần tính lại mốc 100 giờ.