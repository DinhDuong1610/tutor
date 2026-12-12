# Phạm vi code hiện tại: Lát 1 và Lát 2 của R0a

Theo CR-003 và CR-016. Việc nằm ngoài file này thì **không làm**, kể cả khi có sẵn trong OpenAPI hoặc schema. Muốn thêm phải sửa file này qua PR.

Ba mức cần phân biệt:
- **Lát 1:** đợt code đầu tiên: tài khoản tới chốt lớp. Mô tả từ mục "Mục tiêu" tới "Không làm ở Lát 1".
- **Lát 2:** nguồn, soạn thủ công, duyệt và công bố, AI tắt. Mô tả ở [mục Lát 2](#lát-2-nguồn-soạn-và-duyệt) cuối file.
- **R0a:** bản nội bộ theo PRD, gồm Lát 1 cộng Lát 2.
- **R0:** thí điểm kín, cần toàn bộ P0 và P1.

## Mục tiêu
Trên môi trường thử, phụ huynh tạo được nhu cầu, nhận gợi ý phương án B, gửi đề nghị; gia sư chấp nhận; hệ thống chốt lớp và toàn bộ buổi đúng một lần, kể cả khi đồng thời. Dùng dữ liệu giả, AI tắt.

## Yêu cầu
| Có | Ghi chú |
|---|---|
| FR-01, 02, 03, 39 | Tài khoản, phiên, hồ sơ con |
| FR-04 | Nhu cầu có phiên bản |
| FR-05, 06, 07 | Hồ sơ gia sư, học phí, xác minh |
| FR-08, 19 | Lịch rảnh; xem lớp và buổi |
| FR-09, 10, 12, 13, 14 | Lọc, tối đa năm kết quả, lưu phiên bản, phân biệt rỗng và lỗi |
| FR-11 | Chỉ phương án B. Điểm S chờ OP-11 |
| FR-15, 16, 17 | Đề nghị và chốt lớp |
| FR-18 | Chỉ chuyển mục tiêu ban đầu vào lớp. Đề xuất đổi mục tiêu để sau |
| FR-37, 41 | Lỗi, thử lại, thông báo trong hệ thống cho đề nghị và chốt lớp |

## API: 54 trên 131 thao tác
| Nhóm | Số | operationId |
|---|---|---|
| Xác thực | 11 | `registerAccount`, `verifyEmail`, `resendVerification`, `loginAccount`, `logoutAccount`, `requestRecovery`, `resetPassword`, `listOwnSessions`, `revokeOwnSession`, `changePassword`, `reauthenticate` |
| Quản trị xác minh | 7 | `loginAdmin`, `completeAdminMfa`, `getAdminSession`, `listAssignedVerifications`, `getAssignedVerification`, `decideVerification`, `readAssignedEvidence` |
| Học sinh | 4 | `listStudents`, `createStudent`, `getStudentProfile`, `patchStudent` |
| Hồ sơ gia sư | 7 | `saveTutorProfile`, `getOwnTutorProfile`, `submitTutorProfile`, `getOwnTutorVerification`, `createEvidenceUpload`, `uploadEvidenceContent`, `completeEvidenceUpload` |
| Lịch | 4 | `getTutorCalendar`, `replaceTutorCalendar`, `getStudentCalendar`, `replaceStudentCalendar` |
| Nhu cầu | 5 | `listNeeds`, `createNeedDraft`, `getNeed`, `updateNeedDraft`, `confirmNeed` |
| Gợi ý | 3 | `createMatchingRun`, `getMatchingRun`, `getTutorPublic` |
| Đề nghị | 6 | `sendOffer`, `listOffers`, `getOffer`, `acceptOffer`, `rejectOffer`, `cancelOffer` |
| Lớp | 3 | `listClasses`, `getClass`, `listSessions` (`listClasses`: OP-27, #97) |
| Trạng thái lệnh | 2 | `getCommandStatus`, `findCommandStatus` |
| Thông báo | 2 | `listOwnNotifications`, `markNotificationRead` |

## Màn hình: 26 trên 52
| Kênh | Mã |
|---|---|
| Android chung | AUTH01–AUTH06, COM01 |
| Android phụ huynh | PH01–PH09 |
| Android gia sư | GS01–GS05 |
| Android lớp | CL01, CL02 (chỉ xem) |
| Web quản trị | AD01, AD03, AD04 |

## Giao dịch
TX01–TX06, TX16, TX30 cùng các giao dịch tài khoản của F01. TX05 là rủi ro cao nhất, làm theo playbook `transaction-change`.

## Migration
Áp đủ V1–V6 (CR-005a, CR-009). Có bảng chưa dùng là đúng dự kiến.

## Điều kiện xong Lát 1
- Toàn bộ AC của UC01–UC07 thuộc phạm vi trên đạt, gồm AT01–AT04.
- Test đồng thời TX05 qua hai bản API trên PostgreSQL thật.
- Phân biệt được quyền giữa hai gia đình trên từng API (AC-UC02-02).
- INV liên quan có test.
- Đính và Huy ghi lại giờ thực tế để ước lượng lại R0.

## Không làm ở Lát 1
- UC08 đổi lịch, hủy, kết thúc lớp; UC09 nhật ký và xác nhận; UC10–UC12 học liệu, AI, bài tập; UC13 tiến trình; UC14 hỗ trợ; UC16 xóa dữ liệu.
- Điểm S và mọi gọi AI thật.
- Tài khoản học sinh, lời mời (P1).
- Dữ liệu người dùng thật, push, email nghiệp vụ, thanh toán, iOS, web gia sư.

## Lát 2: nguồn, soạn và duyệt

Theo CR-016 (Đính, 04/12/2026). Kế hoạch, Issue và thứ tự ở [lat-2-ke-hoach.md](../plan/lat-2-ke-hoach.md). Chỉ bắt đầu code sau khi PR mở phạm vi này merge; Lát 1 vẫn phải nghiệm thu xong ở #23.

### Mục tiêu
Trên môi trường thử, gia sư của một lớp đã chốt tải học liệu PDF có văn bản hoặc DOCX, kiểm đoạn nguồn và xác nhận sẵn sàng; soạn thủ công bản soạn cho một buổi từ tối đa năm nguồn; duyệt và công bố; phụ huynh đọc được bản công bố của lớp con mình. Thu hồi nguồn chặn mọi đường đọc dẫn xuất, kể cả khi đồng thời với công bố. Dùng dữ liệu và tệp giả, AI tắt.

### Yêu cầu
| Có | Ghi chú |
|---|---|
| FR-21, 22, 23 | Tải học liệu, xử lý và mở đúng nguồn, cấp và thu hồi quyền |
| FR-24, 26, 28, 29 | Bối cảnh soạn bài, kế hoạch và bài tập cấu trúc, dấu vết phiên bản, sửa duyệt công bố. Chỉ soạn thủ công |
| FR-27 | Kiểm tra nguồn cấu trúc và cảnh báo, áp cho nội dung thủ công |
| FR-30 | Soạn thủ công khi AI tắt |
| FR-25 | Truy xuất trong phạm vi nguồn: chỉ chọn và mở đoạn nguồn bằng tay, chưa có truy xuất bằng embedding |

### API: 24 thao tác công khai cùng `/internal/v1`
| Nhóm | Số | operationId |
|---|---|---|
| Học liệu | 13 | `listMaterials`, `createMaterialUpload`, `uploadMaterialContent`, `completeMaterialUpload`, `getMaterialVersion`, `listSourceSegments`, `getSourceSegment`, `setSourceSegmentUsability`, `markMaterialReady`, `listMaterialGrants`, `grantMaterial`, `revokeMaterial`, `getMaterialOriginal` |
| Bối cảnh | 1 | `createContext`: bối cảnh soạn cho một buổi từ tối đa năm nguồn (TX10) |
| Tác vụ AI | 4 | `getAiAvailability` (TX10, trạng thái AI tắt và quota), `createAiJob`, `getAiJob`, `cancelAiJob`: chỉ trả trạng thái AI tắt, không tạo kết quả |
| Bản soạn | 6 | `createPlanVersion`, `getPlanDraft`, `updatePlanDraft`, `approvePlanVersion`, `publishPlanVersion`, `getPublication` |

F04 có 21 thao tác này, #326 thêm `uploadMaterialContent`, #352 thêm `setSourceSegmentUsability` và `listMaterialGrants`; cùng `releaseAssignmentAnswer` và `getReleasedAnswer` của UC12 (không làm ở Lát 2) là 26 thao tác của `materials` trong `module-map`.

Thêm: hợp đồng nội bộ `/internal/v1` cho worker (#327, ADR-0005), PR hợp đồng riêng. `uploadMaterialContent` (#326) nhận byte qua backend giống `uploadEvidenceContent`; ticket 60 giây (F04) kiểm khi request tới (Đính, 09/12/2026); migration V23 thêm hạn ticket, tên tệp và căn cứ chia sẻ vào `material_versions`. `setSourceSegmentUsability` (#352, AC-UC10-02) cho gia sư đánh dấu một đoạn "không dùng" khi phiên bản ở REVIEW (Đính, 09/12/2026); migration V24 thêm cột `usable` vào `source_segments`. Cũng ở #352: `listMaterialGrants` cho gia sư sở hữu xem ai đang được dùng một phiên bản, và `MaterialVersion` có thêm `mediaType`, `pageCount`, `segmentCount` cho GS06, GS07 (Đính, 09/12/2026, rà #351), và `lowTextPages`: các trang PDF thiếu chữ để GS07 cảnh báo (Đính trên #331, 10/12/2026). Soạn thủ công không cần `USE_AI`: `createContext` chỉ đòi `READ_DERIVATIVE` cho người xem bản công bố, `createAiJob` mới kiểm `USE_AI` (Đính, 09/12/2026).

### Màn hình: 7 màn
| Kênh | Mã |
|---|---|
| Android gia sư | GS06–GS10, tab Học liệu |
| Android lớp | CL06 (phụ huynh và gia sư xem bản công bố) |

### Giao dịch
TX07, TX08, TX09, phần bối cảnh của TX10, phần lease và fencing của TX11 (chỉ cho trích xuất tệp), TX12–TX15. TX09, TX13, TX14 làm theo playbook `transaction-change`.

### Thành phần mới
`ai-worker/` (Python) theo ADR-0005: chỉ trích xuất tệp ở Lát 2, không giữ khóa AI, không gọi nhà cung cấp AI.

### Điều kiện xong Lát 2
- AC của UC10, UC11 thuộc phạm vi trên đạt, gồm AT05, AT06, AT07, AT08 (phần AI tắt), AT12 (phần tệp), AT13 cho soạn và công bố.
- Test đồng thời công bố với thu hồi trên PostgreSQL thật, qua hai bản API.
- Phụ huynh, người ngoài lớp không đọc được nháp, đáp án dự kiến, đoạn nguồn thô trên từng API mới.
- Đính và Huy ghi giờ thực tế trên từng Issue.

### Không làm ở Lát 2
- Mọi gọi AI thật, embedding, điểm S (OP-07, OP-11 còn mở), AD08 cấu hình AI.
- OCR, quét mã độc thật (để trước khi dùng dữ liệu thật).
- UC09 nhật ký: bối cảnh soạn chưa có nhận xét đã xác nhận. UC08, UC12, UC13, UC14 (gồm AD07 quyền tạm 24 giờ), UC16.
- Tài khoản học sinh (P1), dữ liệu và tài liệu thật, push, email nghiệp vụ.
