# Rà hợp đồng sau đợt vá, vòng 4: góc nhìn PM nghiệm thu

- Bản được rà: `contracts/openapi.yaml` tại `a2a384f` (so với `a2a384f~1`), đối chiếu PLAN-R0 mục 10.2 và 10.6, FK-14, K5
- Phạm vi: 10 luồng demo còn lại D01–D06, D08 (phần buổi học), D09, D10, D12
- Cách kiểm: liệt kê 148 thao tác (trước vá 132, thêm 16) kèm `x-authorization`, đọc schema trả về của từng bước trong `Dxx.md`. Không đọc `internal-openapi.yaml` chi tiết (ngoài phạm vi nghiệm thu giao diện)
- Người rà: Claude PM, 13/12/2026

## Chặn

| # | Luồng, bước | Vấn đề | Đề xuất sửa |
|---|---|---|---|
| B1 | D05 bước 4, D06 bước 4–5, D08 bước 2 | 10.2 hứa thêm `Session.resultState`, `makeupForId`, nhưng chỉ `SessionResult` (kết quả `cancelFutureSession`) có hai trường này. `listSessions` trả `SessionPage.items: [Session]` với `state` chỉ có `SCHEDULED, COMPLETED, CANCELLED, ABSENT` và không có `makeupForId`; không có `getSession`. CL02 không hiện được "Chờ phụ huynh xác nhận", "Tranh chấp", liên kết học bù; PH10 không mở được bản ghi gốc theo trạng thái | Thêm `resultState` (cùng enum với `SessionResult`) và `makeupForId` vào `Session`; cân nhắc `getSession` cho PH10 mở bản ghi gốc (AC-UC13-04) |
| B2 | D03 bước 7 | Không có thao tác thu hồi **một** quyền học liệu. Chỉ có `grantMaterial`, `listMaterialGrants` và `revokeMaterial` (thu hồi cả phiên bản). UC10 bước 6 "Cấp/thu hồi quyền xem, tải và dùng AI riêng"; AC-UC10-01 cần thử URL cũ sau thu hồi quyền | Thêm `DELETE /material-versions/{id}/grants/{grantId}` (`revokeMaterialGrant`), chủ nguồn, `If-Match`, tăng `accessEpoch` cho quyền đó |
| B3 | D08 bước 6 (AD02) | `getEvaluationMetrics` trả **một** `Ratio`, không có tham số chọn chỉ số. 10.2 hứa `asOf`, `cohortDays`, `metric` và "nhiều chỉ số trong `AggregateMetrics`"; hiện chỉ có `from`, `to`, `funnelMode`. AD02 cần năm chỉ số mục 10.2 (phễu từng bước, ghép 7 ngày, duy trì 4 tuần, cập nhật buổi, chi phí AI), mỗi số có mẫu số | Thêm `metric` (enum các chỉ số), `cohortDays`, `asOf`; hoặc trả mảng `metrics[]` có `metric`, `ratio`, `eligibleCohortCount`, `notYetEligibleCount`. Phễu cần nhiều bước: trả `steps[]` với số tuyệt đối từng bước |
| B4 | D09 bước 11 | `AuditRecord` thiếu `reason` và `objectVersion` (10.2 hứa thêm). AC-UC14-03 "người/giờ/lý do"; NFR09 "phiên bản" | Thêm `reason` (nullable), `objectVersion` (nullable) vào `AuditRecord` |
| B5 | D10 bước 5 | Mọi thao tác quản trị UC16 ghi "assigned PRIVACY", nhưng không có thao tác phân công và `PrivacyRequest` không có `assigneeId`. AD09 sẽ rỗng với mọi quản trị, hoặc người làm tự hiểu thành "mọi PRIVACY thấy hết" (trái "no global enumeration") | Chọn một và ghi DECISIONS: (a) thêm `assigneeId` + `assignPrivacyRequest` (MANAGE_SUPPORT hoặc PRIVACY quản lý); (b) bỏ chữ "assigned": mọi người có `PRIVACY` xử lý mọi yêu cầu, ghi kiểm toán. Đề nghị (b) cho phạm vi P0 |
| B6 | D09 bước 9 (AD05 từ AD07, G4) | `getAdminAccountView` cho "SUPPORT assigned to an open case **naming this account**", nhưng `SupportCase` chỉ có `reporterId` và `relatedClassId`, không có tài khoản liên quan. Ca D09 (PH-A báo về GS-2) không có cách nào nêu GS-2; quản trị không đọc được thành viên lớp | Thêm `relatedAccountId` (nullable) vào `SupportCase` và `SupportCaseInput` (người báo chỉ chọn được tài khoản là bên còn lại trong lớp của mình), hoặc định nghĩa "naming" = reporter hoặc thành viên `relatedClassId` và trả `relatedAccountIds` trong `SupportCase` cho SUPPORT được giao |
| B7 | D09 bước 9–10 | `lockAccount`, `unlockAccount` ghi "authorized ADMIN": quản trị chỉ có `VERIFY` hay `AUDIT` cũng hiểu là được khóa. Ma trận quyền: xóa/khóa là "xử lý được giao" | Ghi cùng quyền với `getAdminAccountView`: SUPPORT được giao vụ việc nêu tài khoản đó, hoặc MANAGE_SUPPORT. `LockAccountInput` thêm `caseId` để audit gắn vụ việc |
| B8 | D09 bước 7 | `listCaseMessages`, `readSupportOriginal` vẫn ghi `x-authorization: See TB G3 07...`. `SupportMessage.audience` có `INTERNAL_SUPPORT`; nếu không ghi rõ người báo không thấy ghi chú nội bộ thì dễ thành đọc ngoài quyền (S1) | `listCaseMessages`: "reporter: chỉ `REPORTER_AND_SUPPORT`; assigned SUPPORT: tất cả". `readSupportOriginal`: "grantee của grant còn hạn, chưa thu hồi, đúng `capability`; ghi audit mỗi lần đọc" |

## Nên sửa

| # | Luồng, bước | Vấn đề | Đề xuất sửa |
|---|---|---|---|
| S1 | D09 | `SupportCase`, `SupportCaseInput` thiếu `severity` (10.2 hứa; UC14 đầu vào "mức độ"; AD06 lọc theo mức độ) | Thêm `severity` enum (ví dụ `LOW, NORMAL, HIGH, URGENT`); người báo không bắt buộc, SUPPORT đặt khi phân loại |
| S2 | D09 bước 5 | `listPendingGrantRequests` đúng quyền (chỉ chủ nguồn, CR-006), nhưng mobile chưa có màn nào cho gia sư duyệt (COM02, COM03 là vụ việc của chính người báo; GS-1 không phải người báo). Chưa có mã thông báo "có yêu cầu xem học liệu" | Giao S6b: tab "Yêu cầu xem học liệu" trong COM02 gọi `listPendingGrantRequests`, mở chi tiết `getSupportGrantRequest`, duyệt/từ chối. Thêm mã thông báo vào `notification-codes.md` |
| S3 | D09 | `listCaseGrantRequests` cho "reporter of the case": phụ huynh báo sẽ thấy `materialVersionId`, `purpose` của học liệu gia sư, dù không phải chủ nguồn | Reporter chỉ thấy khi là chủ nguồn; người khác chỉ thấy trạng thái tổng ("đang xin quyền xem học liệu") trong `SupportCase` |
| S4 | D09 | `listOwnOrAssignedCases`: mô tả đúng nhưng `x-authorization` vẫn là câu chung; chưa nói `queue` mặc định và SUPPORT không có MANAGE_SUPPORT gửi `queue=UNASSIGNED|ALL` nhận gì | Chép mô tả vào `x-authorization`; mặc định `MINE` cho người dùng, `ASSIGNED_TO_ME` cho SUPPORT; queue vượt quyền trả 403. Thêm lọc `assigneeId`, `severity` như 10.2 hứa |
| S5 | D09 bước 8 | `transitionSupportCase` chỉ cho assigned SUPPORT; người báo không mở lại được. Tiêu chí D09 của PM ghi "PH-A mở lại" | Giữ hợp đồng (UC14 không bắt người báo tự mở lại). PM sửa D09: người báo gửi tin nhắn, SUPPORT mở lại. Ghi rõ trong mô tả: `RESOLVED|CLOSED → IN_PROGRESS` là mở lại |
| S6 | D08 | `getEvaluationMetrics` ghi "Analytics/admin aggregate permission"; K5 đã chốt dùng `AUDIT` | Sửa `x-authorization: AUDIT`. `Progress.sourceSessionIds` vẫn là mảng không phân trang (10.2 hứa) |
| S7 | D10 | 10.2 hứa "lọc" và "đóng vụ" cho UC16: `listPrivacyRequests` không có lọc `state`; không có thao tác đóng (`CLOSED` có trong enum nhưng không có đường tới); chưa rõ ai thông báo "hoàn tất trong 7 ngày hoặc lý do phần còn giữ" (UC16 bước 5) | Thêm lọc `state`; mô tả `CLOSED` do hệ thống chuyển khi mọi kho `SUCCEEDED` hoặc `HELD_MINIMAL` và đã thông báo, hoặc thêm `closePrivacyRequest`. Thêm mã thông báo hoàn tất/còn giữ |
| S8 | D05 | 10.2 hứa "lịch trống chung cho CL03", không thấy thao tác nào | Thêm đọc giờ trống chung của lớp trong khoảng (chỉ khung trống, không lộ lịch riêng, AC-UC07-04), hoặc ghi rõ CL03 chọn giờ tự do và dựa vào lỗi xung đột của máy chủ (chấp nhận được cho P0, nhưng chạy tay D05 sẽ khó) |
| S9 | D10 bước 1 | COM04 "xem liên kết/quyền đang có" (UC16 bước 1) không có thao tác tổng hợp | Chấp nhận ghép từ `listStudents` (phụ huynh) và `listMaterials` + `listMaterialGrants` (gia sư); ghi rõ trong đặc tả COM04 |

## Đã đủ cho nghiệm thu

| Luồng | Nhận xét |
|---|---|
| D01, D02 | Không đổi hành vi. `AdminSessionView` có `accountId`, `capabilities` (đủ cho web ẩn/hiện mục theo quyền). D02 không có điểm S theo FK-14 |
| D03 (trừ B2) | Tải, xử lý, đoạn, đánh dấu không dùng, cấp quyền, thu hồi phiên bản có `RevocationResult.affectedPlanVersionIds`, `derivativesBlocked` (đủ cho AC-UC10-04) |
| D04 | `createContext`/`getContext`, `getAiAvailability`, `createAiJob`/`getAiJob`/`listAiJobs`/`cancelAiJob`, `listPlanVersions`, `PlanDraft.contextId`, `Citation.materialTitle`, `warnings`, duyệt, công bố, `getPublication`, `getAiPolicy`/`updateAiPolicy` (không nhận khóa bí mật, có `reason`, có trần tiền và hàng chờ) |
| D05 (trừ B1, S8) | Đổi, học bù (`ChangeInput.kind=MAKEUP`), rút, từ chối, hủy buổi, kết thúc lớp (mô tả K3), mục tiêu lớp (`listClassGoals`, `proposeClassGoal`, `decideClassGoal`, hai mốc duyệt) |
| D06 (trừ B1) | `listLessonLogVersions` (phụ huynh chỉ bản đã công bố), `getCurrentLessonLog`, `AttendanceDecision` có `resultState`, `LogVersion.eligibleForNewAiContext` (AC-UC09-04) |
| D12 | Không đổi thao tác thông báo; cần mã mới cho S2, S7 |

## Việc của PM theo FK-14
- README nghiệm thu: D07, D11 chuyển sang "ngoài phạm vi lần này"; D08 bỏ phần bài tập; D02 bỏ điểm S (đã sửa cùng commit này).
- Sau khi Manager chốt B5, B6, S5: sửa `D09.md`, `D10.md` cho khớp (người mở lại vụ việc, nơi gia sư duyệt quyền tạm, người xử lý yêu cầu xóa).
