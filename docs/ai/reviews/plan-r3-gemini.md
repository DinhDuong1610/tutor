# Rà soát khả thi Frontend (S6a, S6b, S7) — `PLAN-R0.md` v2

## 1. Blocker

### 1.1 Thiếu hợp đồng (`contracts/openapi.yaml`)
- **Phiên/quyền:** `SessionCredential` (`:12184`) và `AdminSessionView` (`:12228`) thiếu `accountId`; `AdminSessionView` thiếu `capabilities[]`. Tắc `CL03` (`proposerId`), `COM03` (`authorId`), `COM04` (`createPrivacyRequest` `scope=ACCOUNT` cần `subjectId`), `AD06`/`AD07` (tự nhận), và ẩn menu theo quyền ở `layout.tsx:12-14`.
- **Học sinh P1:** `listClasses` (`:1090`, `ClassService.java:65,147`) chỉ nhận `PARENT|TUTOR` (403 với `STUDENT`), chặn `HS01`. `Student` (`:9606`) thiếu API đọc lời mời/liên kết (`GET /students/{studentId}/invitations` hoặc `/link`) cho `PH02` trước `revokeStudentLink`.
- **Lớp/lịch:** Thiếu `GET /classes/{classId}/goal-versions` để đọc `PROPOSED` cho `decideClassGoal` (`CL01`). `Session` (`:10166`) thiếu `resultState` (`AWAITING_TUTOR|AWAITING_PARENT|DISPUTED`) và `makeupForId` (`CL02`/`CL03`). `CL03` thiếu lịch trống chung/đối phương (`getTutorCalendar`/`getStudentCalendar` chỉ chủ đọc).
- **Nhật ký (`CL04`/`CL05`):** Thiếu `GET /sessions/{sessionId}/lesson-log-versions` và API đọc `AttendanceDecision` (`note`, `decisionRevision`) khi `DISPUTED`.
- **Soạn bài (`GS07`–`GS10`, `CL06`):** Thiếu `GET /classes/{classId}/sessions/{sessionId}/plan-versions` và `GET /classes/{classId}/ai-jobs` để mở lại nháp/job. `RevocationResult` (`:11116`)/`MaterialVersion` thiếu bài bị ảnh hưởng (`GS07.md:50-51`). `PlanDraft` (`:10889`) thiếu `contextId`; `Publication.citations` (`:11002`) thiếu tên học liệu. `GS06.md:78` chưa có mã lỗi trần 20 bản.
- **Bài tập P1 (`CL07`/`CL08`):** `prepareSubmissionImage` (`:4981`) thiếu API tải ảnh lên và `GET` đọc ảnh `Submission.imageIds` (`:11737`). Thiếu `GET /submissions/{submissionId}/review-versions` (`Submission` chỉ có `reviewed`).
- **Hỗ trợ (`COM02`/`COM03`/`AD06`/`AD07`):** Ngoài `assigneeId` và list/get grant, `SupportCase` (`:12861`) thiếu `relatedClassId`, `severity`, `updatedAt`; `SupportMessage`/`Input` (`:12924`) thiếu `audience` (`INTERNAL_SUPPORT`); `listOwnOrAssignedCases` thiếu filter (`state`, `assigneeId`); thiếu `GET /support/grant-requests` (chủ nguồn khác `reporterId` không thấy yêu cầu để duyệt ở `COM03`/thu hồi), danh sách nhân sự `SUPPORT` cho `assignSupportCase`, metadata học liệu theo `relatedClassId`, và API từ chối/hủy `SupportGrantRequest`.
- **Quản trị (`AD02`/`AD05`/`AD08`–`AD10`):** `AD05` thiếu `GET /admin/accounts/{accountId}` (trạng thái, lớp ảnh hưởng) và `POST .../unlock` (D09 bước 10). `listAuditEvents` (`:8313`) thiếu filter; `AuditRecord` (`:13201`) thiếu `reason`, `objectVersion`. `PrivacyRequest` (`:13127`) thiếu `scope`, `subjectId`, `requesterId`, danh sách `PrivacyHold`, filter và API thử lại kho lỗi/đóng vụ. `getEvaluationMetrics` (`:6114`) thiếu params (`from`, `to`, `funnelMode`, `metric`); `AggregateMetrics` (`:12058`) chỉ trả 1 `Ratio`, thiếu chi phí AI/hỗ trợ. `AD08` chờ `getAiPolicy`/`updateAiPolicy` (W0-4).

### 1.2 Expo Web lỗi thật (`PLAN-R0.md:7,73,108`)
- `mobile/src/shared/session/storage.ts:2,34,50,54` gọi thẳng `expo-secure-store` (native-only, `ExpoSecureStore.js:1-2`), làm `saveSession` crash khi đăng nhập web.
- `SecurityConfig.java:54-99` thiếu CORS cho Expo web; `client.ts:5` mặc định `10.0.2.2:8080`; `pickFile.ts:15-20` dùng `new File(asset.uri)` (native-only).

### 1.3 Sở hữu file & thứ tự S6a/S6b (`PLAN-R0.md:60-61`)
- Trống chủ: `mobile/src/app/index.tsx` (chặn `STUDENT` ở `:21-30`), `features/students/**` (`PH02` P1), `features/account/**` (`AUTH07`, `D11.md:42`), `parent/account/index.tsx`, `tutor/account/index.tsx`, `features/home`, `features/tutor-home`.
- Xung đột: S6a giữ `tutor/**` đè `tutor/support/**` của S6b; S6b thiếu route `COM04` (`parent/privacy/**`, `tutor/privacy/**`). S6b cần `student/_layout.tsx` (của S6a) và `CL02`/`CL06`/`CL07` cho `STUDENT`, nhưng S6a tới **thứ tự 7** mới mở lối vào cho S6b.

## 2. Should-fix
- **Thiếu đặc tả Web & màn sửa (`PLAN-R0.md:28,79`):** W0-9 bỏ sót **7 trang AD (`AD02, AD05–AD10`) và `WEB01–02`** (`page.tsx:5`, `huong-dan/page.tsx:7` còn `<ComingSoon>`), trái `web/AGENTS.md:9`. `GS08.md:31,42` vẫn ghi AI tắt; `GS09.md:60` thiếu màn sửa hoạt động/bài tập.
- **Sót việc W1 (`PLAN-R0.md:94-102`):** Thiếu `PH02` P1, cập nhật `CL01` (`endClass`, mục tiêu, nhãn `ENDED` ở `labels.ts:8-11`), `CL02` (`SessionSheet` mở `CL03–08`, `GS08`), `PH01`/`GS01`, `WEB01–02`, nav web, và mở rộng `COM01` (`eventTitle.ts:11-24`, `NotificationsScreen.tsx:26-34`).
- **Tách lát ≤6h & ước lượng (`PLAN-R0.md:104`):** `offers` (3 màn)=2.629 dòng, `tutor-evidence`=1.163 dòng, `verifications`=668 dòng; mức `45h` (~1,3h/màn) bất khả thi:
  - `W0-9`: Mobile 11 màn + sửa GS08/09 (**5–6h**); tách 7 AD web (**3h**).
  - `S6a` (**~55h**): `GS06+Checkbox/SegmentTabs+tab CL01` (5h) → `GS07` (4,5h) → `CL03` (5h) → `CL01 end/goal` (3,5h) → `CL04+CL02 entry` (4h) → `CL05` (3h) → `GS08` (4,5h) → `GS09+subpage` (5,5h) → `GS10+CL06` (5,5h) → `CL08` (5h) → `CL07` (5h) → `COM01/PH01/GS01` (5h).
  - `S7` (**~25,5h**): `AD06+AD07` (6h) → `AD10+AD05` (5h) → `AD08+Nav` (5h) → `AD09+WEB01/02` (5,5h) → `AD02` (4h).
  - `S6b` (**~25,5h**): `COM02+COM03` (6h) → `COM04` (5h) → `PH10` (5h) → `PH02 P1+AUTH07` (5,5h) → `HS01` (4h).
  - **Tổng thực tế:** **~106–115 giờ-lát (~55–58h thực trên 2 khe)**, gấp ~2,3 lần kế hoạch.

## 3. Suggestion
- Mở lát **`S6-prep` (~3h)** làm trước `Checkbox`, `SegmentTabs`, `student/_layout.tsx`, `app/index.tsx`, `RoleTabBar` (`STUDENT`) trước khi chạy S6b.
- Vá `storage.ts` + CORS + `EXPO_PUBLIC_API_URL` ngay trong `W0-3`.
- Chốt rõ "chia sẻ liên hệ" ở `CL01` (`03-man-hinh.md:88`) có thuộc R0 không.
