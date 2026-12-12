# Kế hoạch triển khai R0 đến nghiệm thu

Phiên bản: **v3, Đính duyệt 13/12/2026 kèm cách B (mục 10.6); mục 10 thay các ước lượng và chỗ mâu thuẫn ở mục 3–5)**. Thay [PLAN-100H](PLAN-100H.md) khi Đính duyệt. Chưa giao việc mới cho đến lúc đó. Năm lượt giao trước khi có kế hoạch (S1, S3, S4, S6, S7) chạy nốt trên nhánh riêng; chỉ gộp phần khớp kế hoạch này.

## 1. Tiêu chí xong dự án

1. 12 luồng demo D01–D12 ([acceptance](acceptance/README.md)) chạy trọn trên backend thật, với mobile (Expo web; D01, D03, D07 chạy thêm một lần trên điện thoại qua Expo Go) và web quản trị.
2. PM có biên bản cho từng luồng trong `docs/evidence/`, kết luận "Đạt" hoặc "Đạt có điều kiện". "Đạt phần đã chạy" chỉ dùng cho phần AI (Q3) và các mục Q4. Không còn lỗi S1, S2.
3. Có bảng trạng thái AT01–AT20: đạt, không đạt, hay chưa nghiệm thu kèm lý do.
4. Toàn bộ test tự động đạt trên `dev`: backend `gradlew test`, frontend lint, typecheck, test, worker ruff, mypy, pytest.
5. Ảnh màn hình từng luồng (chỉ dữ liệu giả, không có mã xác minh, TOTP, token) đã gửi Đính theo giai đoạn.

Xong dự án là xong đồ án, **chưa phải** đủ điều kiện phát hành R0 theo mục 11 của `08-nghiem-thu-backlog` (AT16, AT19 cần môi trường riêng).

AI chạy thật khi Đính đưa khóa. D02 ở mức "Đạt phần đã chạy" cho tới khi có điểm S.

## 2. Hiện trạng đã kiểm (13/12/2026)

| Hạng mục | Số liệu | Cách kiểm |
|---|---|---|
| Backend test trên fork (W0-1) | **1048 ca, 101 bộ, 0 hỏng, 0 bỏ qua**, 7 phút 36 giây (`gradlew test`, `TEMP=C:\gtmp`, JDK 25, Docker) | `build/test-results/test` |
| Thao tác công khai | 132; có 54; **thiếu 78** | So hợp đồng với controller, kể cả mapping dùng hằng (PM sửa vòng 2: UC03 tải minh chứng đã có) |
| Thao tác nội bộ worker | 5 trong hợp đồng, phía Spring chưa có; chưa có filter chain `/internal/v1`, chưa có bảng `worker_tasks` | `SecurityConfig`, `internal-openapi.yaml:12-20` |
| Hợp đồng AI nội bộ | PLAN_DRAFT: "context and result operations TBD" | `internal-openapi.yaml:14` |
| Bảng | 86 (V1–V24); cần thêm `worker_tasks` (V25) | |
| `evaluation_events` | Không có code nào ghi | Tìm trong backend |
| Outbox | Mỗi loại sự kiện chỉ một handler | `OutboxDispatcher.java:39-40` |
| Màn thiếu | Mobile 17, web 7; 11 màn mobile chưa có đặc tả | |
| Môi trường | Docker chạy; Gradle cần `TEMP=C:\gtmp`; uv 0.11 (cần 0.13.9); không có Android; đã cài `react-native-web` (chưa commit) | |

78 thao tác thiếu: S1 13 (TX07–TX09, đọc TX15 học liệu) + 5 nội bộ; S2 11 (TX10–TX14, `getPlanDraft`, `getPublication`) + nội bộ AI mới + 2 quản trị AI; S3 10 (TX17–TX20, UC04); S4 22 (TX21–TX29); S5 22 (UC14 14, UC16 4, UC02 4).

## 3. Quyết định kiến trúc chốt trong kế hoạch

| # | Vấn đề | Quyết định | Nguồn rà |
|---|---|---|---|
| K1 | API dùng chung giữa mô-đun | S0 viết **interface** trước ở W0, chủ mô-đun cài đặt: `classes.api.ClassAccess` (quan hệ lớp, trạng thái lớp và buổi, khóa; S4 cài), `materials.planning.api.PublishedPlans` (bản soạn đã duyệt/công bố và đáp án riêng cho UC12; S2 cài), `learning.api.ConfirmedLogs` (nhật ký đã xác nhận cho bối cảnh soạn; S4 cài), `materials.access.api` kiểm quyền tệp cho `readSupportOriginal` (S1 cài) | KTS B4, PM N3 |
| K2 | Một handler mỗi sự kiện | Sự kiện có nhiều bên nhận thì đặt tên theo bên nhận: `class.ended.learning`, `class.ended.materials`. UC16 không dùng outbox: `privacy` gọi thẳng `api` xóa của từng mô-đun qua `privacy_store_tasks` (privacy được phụ thuộc mọi mô-đun). S5 thêm file mới `<module>/api/*Erasure.java` và cài đặt trong `internal` | KTS B2 |
| K3 | `endClass` ghi "close open assignments" nhưng `classes` không gọi `learning` | Đóng bài tập sau, qua `class.ended.learning` (S4 xử lý); `learning` kiểm trạng thái lớp qua `ClassAccess` mỗi lần ghi. S0 sửa mô tả hợp đồng | KTS B3 |
| K4 | `evaluation_events` (bảng của `learning`) không ai ghi | `classes` (phễu ghép lớp, cả code Lát 1) và `materials.planning` (soạn, duyệt) phát sự kiện outbox `evaluation.*`; S4 viết handler ghi bảng | PM B2 |
| K5 | Quyền xem tổng hợp AD02 (Q7) | Dùng capability `AUDIT` có sẵn, không thêm migration. Thay câu trả lời Q7 cũ | PM B3 |
| K6 | AI nội bộ | W0 thêm vào `internal-openapi.yaml`: `ClaimedTask.planDraft` (provider và model lấy từ `ai_policies`), `getPlanDraftContext` (nguồn đã lọc, kiểm epoch), `submitPlanDraft`; kind `EMBEDDING`, `maxItems` 3, `submitEmbedding`. Công khai: `getAiPolicy`, `updateAiPolicy` (không nhận khóa bí mật, có audit) | KTS B5, S1 |
| K7 | Embedding cho điểm S | Hàng đợi ở `materials.worker`; khi claim lấy việc qua `classes.api`, ghi vector qua `classes.api`. Matching chỉ đọc vector có sẵn, thiếu thì thứ tự B có nhãn. Làm cuối, khi có khóa | KTS S1 |
| K8 | AD05 tìm tài khoản | Không thêm API; AD05 mở từ AD07 với tài khoản trong vụ việc | Manager vòng 1 |
| K9 | Dải migration | S1 V25–V26 (`worker_tasks`), S2 V27–V29, S3 V30–V34, S4 V35–V39, S5 V40–V44, S0 V45+ | KTS B1 |
| K10 | Việc chạy theo lịch | Mỗi việc thuộc lát của chủ, có test đồng hồ giả: nhắc 72 giờ (S4-1), hết hạn đổi lịch 48 giờ (S3-1), hết hạn quyền hỗ trợ 24 giờ (S5-2), quét lease/deadline/`TIMED_OUT` (S1-2 cho trích xuất, S2-1 cho AI), đặt lại `quota_counters` (S2-1), xử lý `privacy_store_tasks` (S5-3). W2 bật `tutorbridge.worker.enabled=true` | KTS S4 |

## 4. Luồng việc và vùng file

| Luồng | Agent | Vùng file |
|---|---|---|
| S0 | Claude Manager | `contracts/`, `packages/api-client`, `platform/` (gồm `SecurityConfig`, chain nội bộ), `ArchitectureTest`, interface K1, `docs/ai/`, `scripts/`, gộp nhánh |
| PM | Claude PM | `docs/ai/acceptance/`, `docs/evidence/` |
| S1 | Codex | `materials/source`, `materials/access`, `materials/worker`, `ai-worker/` phần trích xuất |
| S2 | Codex | `materials/planning`, phần AI của `materials/worker`, `ai-worker/` phần AI |
| S3 | Codex | `classes/` (cả `classes/api/*` trừ `ClassAccess*`) |
| S4 | Codex | `learning/`, `classes/api/ClassAccess*`, `classes/internal/ClassAccess*` |
| S5 | Codex | `privacy/`, phần lời mời của `identity/`, file mới `*/api/*Erasure*`, `*/internal/*Erasure*` |
| S8 | Codex | `*/internal/*Seed*.java`, `scripts/demo/` (trừ `up.ps1` của S0), kịch bản tải AT16 |
| S6a | Gemini | `mobile/src/shared/**`, `features/{navigation,classes,notifications,materials,planning,schedule-changes,lesson-logs,assignments}`, mọi `_layout.tsx`, route `tutor/**`, `parent/classes/**` có sẵn |
| S6b | Gemini | `features/{progress,student,support,privacy,invitations}`, file route **mới**: `parent/classes/[classId]/progress.tsx`, `parent/support/**`, `tutor/support/**`, `student/**` (trừ `_layout`), `(links)/invite*`. Lối vào từ màn có sẵn và component mới: ghi yêu cầu cho S6a |
| S7 | Gemini | `web/` |

Tối đa 3 Codex và 2 Gemini cùng lúc. Hai luồng không sửa cùng file.

## 5. Gói việc và thứ tự

### W0. Nền (giờ 0–8; S0 làm; chặn giao lát mới, không chặn 5 lượt đang chạy)
| Mã | Việc | Xong khi |
|---|---|---|
| W0-1 | Chạy toàn bộ backend test trên `chore/fork-baseline` | Có số thật. Hỏng mà quá 2 giờ chưa sửa xong thì ghi nợ, đi tiếp |
| W0-2 | Nâng uv, chạy test worker | ruff, mypy, pytest đạt |
| W0-3 | Expo web chạy, chụp PH01 và GS01; commit gói web | Có ảnh |
| W0-4 | Hợp đồng theo K3, K6; sinh lại `api-client`; `InternalContractTest` và test hợp đồng đạt | |
| W0-5 | Interface K1 (chỉ chữ ký và Javadoc); chain `/internal/v1` với token băm SHA-256 và cấu hình local | `ArchitectureTest` đạt |
| W0-6 | `scripts/demo/up.ps1`: DB, `TEMP`, JDK, `bootRun` profile `local`, web và Expo web, để PM và Manager chạy giống nhau | |
| W0-7 | Tạo `dev` từ `chore/fork-baseline` sau W0-1..6; mọi worktree rebase | |
| W0-8 | `notification-codes.md`; ghi K1–K10 vào DECISIONS; báo Đính về D02 (G-5) | |
| W0-9 | Đặc tả ngắn 11 màn chưa có đặc tả: Gemini viết, Manager duyệt. **Không chặn Codex**, chỉ chặn S6a, S6b từ thứ tự 3 | |

### W1. Làm song song (giờ 8–64)
Mỗi lát có: test HTTP luồng chính; quyền (hai gia đình, người ngoài lớp); 412; replay; **lớp đã kết thúc** (BR08) với S1, S2, S4; cạnh tranh nếu có khóa; thông báo (giao dịch thành công tạo đúng một, lỗi không tạo); việc chạy theo lịch của lát có test đồng hồ giả.

Codex, ba khe:

| Khe | Lát nối tiếp |
|---|---|
| A | **S4-1** `ClassAccess` + UC09 TX21–TX23 + nhắc 72 giờ (đang chạy) → **S4-2** UC13 phần buổi + handler `evaluation.*` → **S8-1** seed `identity`, `classes`, `learning` (vai PH-A…L2, kể cả trạng thái khó tạo qua API) → **S4-3** UC12 TX24–TX28 + `class.ended.learning` (sau S2-2) → **S4-4** UC13 phần bài tập → **S8-2** seed `materials`, `privacy`, kịch bản tải AT16 |
| B | **S3-1** TX17–TX18 + hết hạn 48 giờ (đang chạy) → **S3-2** TX19, TX20 (`class.ended.*`), UC04 mục tiêu, sự kiện `evaluation.*` của phễu → **S5-1** UC14 vụ việc, tin nhắn, phân công, chuyển trạng thái → **S5-2** UC14 quyền tạm 24 giờ, khóa tài khoản, kiểm toán, `readSupportOriginal` (sau S1-3) → **S5-3** UC16 + `*Erasure` (K2) + áp lại danh sách xóa sau khôi phục (AC-UC16-04) → **S5-4** UC02 lời mời → **S3-3** điểm S (K7, khi có khóa) |
| C | **S1-1** TX07 + đọc TX15 học liệu → **S1-2** V25 `worker_tasks`, 5 thao tác nội bộ, TX08, quét lease → **S1-3** TX09 cấp, thu hồi, API kiểm quyền tệp → **S2-1** K6: AI policy, TX10–TX11, `getPlanDraftContext`, `submitPlanDraft`, adapter nhà cung cấp trong worker, hạn mức (NFR14, AT17), payload không có thông tin cá nhân (NFR07, AT12), quét `TIMED_OUT`, đặt lại hạn mức → **S2-2** TX12–TX14, `getPlanDraft`, `getPublication`, `PublishedPlans`, `evaluation.*` soạn/duyệt, `class.ended.materials` |

Gemini, hai khe:

| Thứ tự | Khe 1: S6a | Khe 2: S7 rồi S6b |
|---|---|---|
| 1 | GS06, GS07 (đang chạy) | S7 AD06, AD07 (đang chạy) |
| 2 | W0-9 đặc tả 11 màn | S7 AD10, AD05 |
| 3 | CL03 | S7 AD08, AD09, AD02 |
| 4 | CL04, CL05 | S6b COM02, COM03, COM04 |
| 5 | GS08, GS09, GS10, CL06 | S6b PH10 |
| 6 | CL07, CL08 | S6b AUTH07, HS01 |
| 7 | Lối vào cho màn S6b, câu chữ COM01 cho mã mới | |

Ước lượng: Codex 19 lát × 2–4 giờ, cộng 15% cho phần ngoài 78 thao tác (nội bộ, handler, việc theo lịch) ≈ 70 giờ-lát / 3 khe ≈ 24–30 giờ thực, cộng giao lại và chờ hạn mức ≈ 45 giờ. Gemini 24 màn + 11 đặc tả ≈ 45 giờ / 2 khe ≈ 25 giờ. Mỗi lượt giao tối đa 6 giờ, dừng nếu 45 phút không tiến triển; hết giờ thì giao tiếp từ commit cuối.

### W2. Nối và chạy thật (giờ 64–85)
1. `dev` đủ mọi lát; `scripts/demo/up.ps1` dựng môi trường với seed và `tutorbridge.worker.enabled=true`.
2. Từng luồng D01–D12: Manager chạy tay trên Expo web và web quản trị, sửa lỗi nối (giao lại đúng luồng), chụp ảnh gửi Đính.
3. D01, D03, D07 chạy thêm trên điện thoại qua Expo Go (nếu Đính có).
4. Có khóa AI: bật qua AD08, chạy D04 thật.

### W3. Nghiệm thu (giờ 85–100)
1. PM nghiệm thu D01–D12, lập bảng AT01–AT20.
2. Lỗi S1, S2 sửa ngay; S3 giao sửa nếu còn giờ.
3. AT14, AT16, AT19 (phần đo RPO/RTO), AC-UC15-04: chạy nếu còn giờ, không thì ghi "chưa nghiệm thu".
4. Gói ảnh, số liệu test và biên bản cho báo cáo.

## 6. Cổng kiểm mỗi lần gộp (Manager)

1. Diff chỉ trong vùng file của luồng; không sửa hợp đồng, migration ngoài dải, test cũ.
2. Đúng hợp đồng: đường dẫn, mã lỗi, header.
3. Manager tự chạy lại: backend `gradlew test` toàn bộ (gồm `ArchitectureTest`, `InternalContractTest`); frontend lint, typecheck, test; worker nếu đụng.
4. Có các ca test bắt buộc của W1 (quyền, 412, replay, lớp đã kết thúc, thông báo, việc theo lịch).
5. Giao diện: có trạng thái chờ, rỗng, lỗi; nhãn trợ năng cho nút và ô nhập (AT14); so ảnh với Figma.
6. Không bí mật, dữ liệu trẻ thật, kết quả AI giả.
7. File luồng có trạng thái thật. Gộp vào `dev`, rebase worktree khác, giao lát tiếp.
8. Lát có giao diện: chụp màn, gửi Đính kèm báo cáo tiến độ.

## 7. Ánh xạ nghiệm thu

| Luồng | Backend | Màn | Phụ thuộc luồng khác |
|---|---|---|---|
| D01 | có | có | — |
| D02 | có (+ S3-3 điểm S) | có | — |
| D03 | S1-1..3 | GS06, GS07 | — |
| D04 | S2-1, S2-2 | GS08–GS10, CL06, AD08 | D03 |
| D05 | S3-1, S3-2 | CL03 | — |
| D06 | S4-1 | CL04, CL05 | — |
| D07 | S4-3 | CL07, CL08 | D04 |
| D08 | S4-2, S4-4, sự kiện từ S2, S3 | PH10, AD02 | D06, D07 |
| D09 | S5-1, S5-2 | COM02, COM03, AD05–AD07, AD10 | D03 (tệp gốc) |
| D10 | S5-3 | COM04, AD09 | D05 (kết thúc lớp) |
| D11 | S5-4 | AUTH07, HS01 | D04, D07 |
| D12 | mọi luồng | COM01 | tất cả |

## 8. Rủi ro và cắt giảm

| Rủi ro | Dấu hiệu | Phương án |
|---|---|---|
| Codex chậm | Giờ 40 chưa xong S4-1, S3-2, S1-3, S5-1 | **Manager đề xuất, Đính duyệt** cắt P1: UC12 (D07, phần bài tập của D08), HS01, AUTH07, UC02 (D11). Cắt P1 phải đổi tên lần phát hành (mục 11.1) |
| Hết hạn mức gói | Lượt dừng không có commit | Giao tiếp từ commit cuối; Claude nhận lát nhỏ |
| Không có khóa AI | Giờ 64 chưa có khóa | D04 và D02 "Đạt phần đã chạy" |
| Xung đột khi gộp | Hai luồng đụng file chung | Chỉ S0 sửa file chung; interface K1 có trước |
| Gemini lệch thiết kế | Ảnh khác Figma | So ảnh trước khi gộp |

## 9. Việc cần Đính

| Việc | Khi nào |
|---|---|
| Duyệt kế hoạch này và chọn cách A, B hay C ở mục 10.5 | Trước khi giao lát mới |
| Chọn nhà cung cấp AI, đặt khóa vào `.env` | Trước giờ 64 |
| Nâng uv (`winget upgrade astral-sh.uv`) nếu S0 không tự cài được | W0 |
| Có điện thoại Android cài Expo Go cho D01, D03, D07 không | Trước W2 |
| Duyệt cắt P1 nếu đến mốc giờ 40 bị trễ | Khi xảy ra |
| Cho phép push lên `origin` | Khi muốn |

## 10. Điều chỉnh sau vòng 3 (thay chỗ mâu thuẫn ở mục 3–5)

### 10.1 Sửa quyết định
- **K1 sửa:** `materials` không được phụ thuộc `learning` (`ModuleBoundaries.java:21`). Bỏ `learning.api.ConfirmedLogs`. Bối cảnh soạn bài dùng sự kiện `lesson-log.confirmed.materials` (S4 phát, S2 giữ bản chiếu tối thiểu trong `context_logs`).
- **K7 sửa:** điểm S không tự chuyển sang thứ tự B; phụ huynh chủ động chọn danh sách không dùng AI (INV-38).
- **K10 thêm:** hết hạn lời mời học sinh (S5-4).
- **K11 mới:** HS01 cần mở quyền STUDENT ở `ClassService.java:147` và `StudentProfiles.java:162`: S3 sửa phần `classes`, S5 sửa phần `identity`, trong lát S5-4.
- **K12 mới:** UC16 xóa nội dung đã duyệt bị trigger chặn (V2:65): S5-3 cần migration trong dải V40–V44 cho đường xóa có kiểm soát, rà kỹ trước khi gộp.

### 10.2 W0-4 thành "đợt vá hợp đồng" (S0, ước 8–10 giờ, chặn W1)
Hợp đồng là nguồn đúng duy nhất, nên mọi chỗ thiếu mà hai vòng rà tìm ra được vá một lần trước khi giao lát, cùng sinh lại `api-client`:
| Nhóm | Thêm hoặc sửa |
|---|---|
| Phiên | `accountId` trong `SessionCredential`, `AdminSessionView`; `capabilities[]` trong `AdminSessionView` |
| Lớp, lịch | list/get `ClassGoalVersion`; `Session.resultState`, `makeupForId`; lịch trống chung cho CL03; mô tả `endClass` theo K3; quyền STUDENT đọc lớp (K11) |
| Nhật ký | đọc nháp hiện hành; list phiên bản theo buổi; đọc `AttendanceDecision` |
| Học liệu, soạn | `lowTextPages` trong `submitExtraction`; `getContext`; list `ai-jobs`, `plan-versions` theo buổi; bài bị ảnh hưởng khi thu hồi; `PlanDraft.contextId`; tên học liệu trong `citations`; mã lỗi trần 20 bản; K6 đủ payload, lỗi, fencing |
| Bài tập | tải và đọc ảnh nộp; list `ReviewVersion`; `getAssignmentVersion` không đáp án |
| Hỗ trợ | `SupportCase.assigneeId`, `relatedClassId`, `severity`, `updatedAt`; `audience` cho tin nhắn; lọc `state`, `assigneeId`, hàng chờ chưa phân công; list, get, từ chối, hủy yêu cầu quyền tạm; list quyền tạm theo vụ việc; danh sách nhân sự SUPPORT; GET tài khoản và `unlock` cho AD05; lọc và thêm `reason`, `objectVersion` cho kiểm toán |
| Riêng tư | `PrivacyRequest.scope`, `subjectId`, `requesterId`; list `PrivacyHold`; lọc; thử lại kho lỗi, đóng vụ |
| Lời mời | list/get lời mời và liên kết |
| Đánh giá | tham số `from`, `to`, `asOf`, `cohortDays`, `funnelMode`, `metric` cho `getEvaluationMetrics`; nhiều chỉ số trong `AggregateMetrics`; phân trang `Progress.sourceSessionIds` |
| AI quản trị | `getAiPolicy`, `updateAiPolicy` |

Mỗi thay đổi bám UC và BR; chỗ nào đổi phạm vi sản phẩm thì hỏi Đính. Sau đợt vá: PM và một kiến trúc sư rà lại diff hợp đồng (vòng 4, ngắn).

### 10.3 W0 bổ sung
- **W0-3 mở rộng:** vá Expo web: `storage.ts` dùng bộ lưu web khi không có `expo-secure-store`; CORS local cho Expo web trong `SecurityConfig`; `EXPO_PUBLIC_API_URL`; `pickFile` trên web.
- **W0-9 mở rộng:** đặc tả 7 trang AD và WEB01–WEB02; sửa `GS08.md` (AI bật được), `GS09.md` (màn sửa hoạt động).
- **S6-prep (Gemini, 3 giờ, trước S6b):** `Checkbox`, `SegmentTabs`, `student/_layout.tsx`, `app/index.tsx` cho STUDENT, `RoleTabBar` có STUDENT.

### 10.4 Chủ file mobile sửa
- S6a thêm: `features/{home,tutor-home}`, `parent/account/index.tsx`, `tutor/account/index.tsx`, `app/index.tsx`, CL01, CL02 (mở CL03–CL08, GS08), PH01, GS01, COM01.
- S6b thêm: `features/{students,account}` (PH02 P1, AUTH07), route mới `parent/privacy/**`, `tutor/privacy/**`, `tutor/support/**` (S6a không tạo file dưới các thư mục này).

### 10.5 Ước lượng thật và hệ quả
| Phần | Ước lượng của người làm | Khe | Giờ thực |
|---|---|---|---|
| Backend, AI (Codex) | 165–235 giờ-lát (chia ≤6 giờ: 36–40 lát) | 3 | 55–80 |
| Mobile S6a | ~55 | 1 | 55 |
| Mobile S6b + web S7 | ~51 | 1 | 51 |
| W0 (gồm vá hợp đồng) | | S0 | 12–16 |
| W2 + W3 | | | 25–35 |

Đường găng ≈ 16 + 70 + 30 ≈ **110–130 giờ** với phạm vi đầy đủ, vượt 100 giờ. Ba cách:
| Cách | Nội dung | Kết quả dự kiến |
|---|---|---|
| A | Giữ đủ R0, kéo dài | ≈ 120–130 giờ |
| B | Giữ 100 giờ, cắt P1: UC12 (D07, phần bài tập của D08), UC02 (D11, HS01, AUTH07, PH02 P1), điểm S | Backend giảm ≈ 45–60 giờ-lát, mobile ≈ 25 giờ-lát; vừa 100 giờ, 10/12 luồng demo |
| C | Giữ đủ R0, thêm khe: 1–2 phiên Claude làm lát backend (tốn hạn mức Claude của Đính), Codex lên 4 khe nếu hạn mức Plus cho phép | ≈ 95–105 giờ, rủi ro hạn mức |

**Đính chọn B (FK-14, 13/12/2026).**

### 10.6 Phạm vi sau khi cắt P1 (thay mục 5 ở chỗ mâu thuẫn)
- **Bỏ lát:** S4-3 (UC12), S4-4 (UC13 phần bài tập), S5-4 (UC02), S3-3 (điểm S). K11 (quyền STUDENT) bỏ. S8-2 kịch bản tải AT16 chỉ làm nếu còn giờ.
- **Bỏ màn:** CL07, CL08, HS01, AUTH07, PH02 phần P1. S6-prep chỉ còn `Checkbox`, `SegmentTabs`.
- **Bỏ khỏi đợt vá hợp đồng:** nhóm "Bài tập" và "Lời mời" ở 10.2.
- **Luồng demo còn 10:** D01–D06, D08 (phần buổi học), D09, D10, D12. D02 không có điểm S: thứ tự B có nhãn, phụ huynh chủ động chọn (INV-38).
- **Khe Codex:** A: S4-1 → S4-2 → S8-1 → S8-2. B: S3-1 → S3-2 → S5-1 → S5-2 → S5-3. C: S1-1 → S1-2 → S1-3 → S2-1 → S2-2. Lát trên 6 giờ tách theo 10.5 (S1-2, S2-1, S5-3 mỗi lát thành 2–3 lượt).
- **Khe Gemini:** S6a: GS06, GS07 → CL03 → CL01 kết thúc lớp, mục tiêu → CL04 + lối vào CL02 → CL05 → GS08 → GS09 → GS10 + CL06 → COM01, PH01, GS01. Khe 2: S7 AD10, AD05 → AD08 + điều hướng → AD09, WEB01–02 → AD02 → S6b COM02, COM03 → COM04 → PH10.
- **Ước lượng sau cắt:** Codex ≈ 120–170 giờ-lát / 3 khe ≈ 40–57 giờ; Gemini ≈ 85 giờ-lát / 2 khe ≈ 43 giờ. Đường găng ≈ 14 + 57 + 28 ≈ 99 giờ: sát khung, không còn dư địa. Ở mốc giờ 40, Manager báo tiến độ cho Đính.

## Nhật ký rà

| Vòng | Người rà | Ngày | Kết quả |
|---|---|---|---|
| 1 | Manager | 13/12/2026 | Thêm G13 (UC16 chạm mọi mô-đun), G14 (điểm S thuộc `classes`), ước lượng, giới hạn mỗi lượt |
| 2a | Kiến trúc sư độc lập (subagent) | 13/12/2026 | 5 chặn: chain nội bộ và `worker_tasks` không ai làm; một handler mỗi sự kiện; `endClass` ngược phụ thuộc; UC12 phụ thuộc S2; hợp đồng AI thiếu context. 5 nên sửa: embedding, chủ điều hướng mobile, hai chủ `classes/api`, việc theo lịch, lát quá lớn. Đã đưa vào K1–K10, mục 4, 5 |
| 2b | PM (`docs/ai/acceptance/plan-review-round2.md`, nhánh PM `bb26a51`) | 13/12/2026 | 5 chặn: UC03 đã có (đếm lại 78); `evaluation_events` không ai ghi; thiếu quyền cho Q7; P0 xếp sau P1; cắt P1 cần Đính. 9 nên sửa, 6 gợi ý. Đã đưa vào mục 1, 3 (K4, K5), 5, 6, 7, 8, 9 |
| 3a | Codex (`docs/ai/reviews/plan-r3-codex.md`) | 13/12/2026 | K1 `ConfirmedLogs` sai chiều phụ thuộc; nhiều thiếu hụt hợp đồng (UC12, UC02, UC14, UC16, chỉ số); `lowTextPages`; trigger chặn xóa; ước 165–235 giờ-lát. Đã đưa vào mục 10 |
| 3b | Gemini (`docs/ai/reviews/plan-r3-gemini.md`) | 13/12/2026 | Thiếu hụt hợp đồng phía màn (phiên thiếu `accountId`, lịch, nhật ký, soạn, hỗ trợ, quản trị); Expo web hỏng `expo-secure-store`, CORS; vùng file mobile chưa có chủ; thiếu đặc tả web; ước 106–115 giờ-lát. Đã đưa vào mục 10 |
| Duyệt | Đính | 13/12/2026 | Duyệt kèm cách B, cắt P1 (FK-14) |
