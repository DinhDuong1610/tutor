# Rà kế hoạch R0, vòng 2: góc nhìn PM nghiệm thu

- Bản được rà: `docs/ai/PLAN-R0.md` v1 trên `chore/fork-baseline` tại `e9d681b`
- Người rà: Claude PM, 13/12/2026
- Căn cứ: bộ tiêu chí [D01–D12](README.md), UC, AC trong `docs/baseline/use-cases/`, mục 11 của [08-nghiem-thu-backlog](../../baseline/08-nghiem-thu-backlog.md), DECISIONS (FK, Q1–Q7), mã nguồn trên `fb93dbb`/`e9d681b`

Mức: **Chặn** (phải sửa trước khi giao việc), **Nên sửa** (sửa trong vòng này), **Gợi ý**.

## Chặn

| # | Vấn đề | Bằng chứng | Đề xuất sửa |
|---|---|---|---|
| C1 | **G15 sai sự thật.** Backend tải minh chứng UC03 đã có: `createEvidenceUpload`, `uploadEvidenceContent`, `completeEvidenceUpload` ở `identity/web/EvidenceUploadController.java` (TB-12, #183), `readAssignedEvidence` ở `AssignedVerificationController.java`; test `identity/EvidenceUploadsHttpTest` 40 ca, `EvidenceCleanupTest` 14 ca. Giao S5 làm lại sẽ đụng code đã có | `grep Mapping` hai controller; 4 thao tác `*Evidence*` trong `openapi.yaml` đều có controller | Bỏ G15 và "UC03 tải minh chứng (3)" khỏi S5; đếm lại số thao tác thiếu (81 có thể là 78) bằng cách so `operationId` với controller. README nghiệm thu giữ D01 "có backend" |
| C2 | **Sự kiện đánh giá không có người phát.** UC13 bước 5 yêu cầu ghi sự kiện vào/ra các bước tìm lớp, soạn, duyệt; bảng `evaluation_events` (V4) không có mã main nào ghi. `getEvaluationMetrics` (S4, TX29) sẽ đọc bảng rỗng, AD02 và AT20 không có dữ liệu thật. Các sự kiện sinh ở `classes` (nhu cầu xác nhận, lượt tìm B/S, gửi, chốt) và `materials.planning` (tạo nháp, duyệt), không ở `learning` | `grep -rn evaluation_events backend/src/main/java` không có kết quả | S0 chốt chủ của bảng và API ghi sự kiện (có khử trùng, định danh giả, không PII). Thêm vào lát S3 (phễu ghép lớp, cả code Lát 1) và lát S2 (soạn, duyệt). S4 chỉ đọc. Thêm vào D08 điều kiện "sự kiện có thật từ D02, D04" |
| C3 | **Không có quyền "đánh giá" cho Q7.** Ràng buộc `capability IN ('VERIFY','SUPPORT','PRIVACY','AUDIT','MANAGE_SUPPORT','CONFIGURE_AI')` ở V5 không có giá trị cho người xem tổng hợp; hợp đồng ghi "Analytics/admin aggregate permission" | `V5__identity_support_privacy_candidate.sql:40` | Manager chọn một: (a) dùng `AUDIT` cho AD02, ghi DECISIONS; (b) migration V45+ (S0) thêm giá trị mới. Ghi vào W0-8 |
| C4 | **Thứ tự kéo P0 sau P1, và phương án cắt làm mất P0.** UC13 (P0) là S4 thứ tự 4, phụ thuộc "S4 lát 2" = UC12 (P1). Mục 8 cắt UC12 trước tiên thì UC13 và D08 mất theo. UC14, UC16 (P0) xếp thứ tự 3–4, sau UC12 (P1) thứ tự 2; S5 lát 1 còn chờ "S3 xong" | PLAN-R0 mục 5 W1, mục 8; UC13 "P0 cơ bản; P1 phần bài tập" | S4: UC09 → UC13 phần buổi (TX29) → UC12 → bổ sung phần bài tập vào UC13. S5 bắt đầu UC14 ngay khi có chỗ, không chờ S3 xong; UC16 trước UC02 lời mời. Mục 8 ghi rõ: cắt P1 không được kéo theo P0 nào |
| C5 | **Cắt P1 là quyết định phạm vi của Đính, không phải của Manager.** Mục 11.1: "Nếu P1 bị cắt phải đổi tên/phạm vi lần phát hành và cập nhật quyết định trước nghiệm thu"; FK-02 Đính chốt P0 và P1; UC12 ghi "P1 bắt buộc cho R0 đầy đủ" | 08 mục 11.1; FK-02; AGENTS "đổi phạm vi thì hỏi Đính" | Mục 8: "Manager **đề xuất** cắt, Đính duyệt; khi cắt, đổi tên lần phát hành (ví dụ R0 trừ P1) và ghi DECISIONS". Thêm dòng này vào mục 9 "Việc cần Đính" |

## Nên sửa

| # | Vấn đề | Đề xuất sửa |
|---|---|---|
| N1 | **Tiêu chí xong mục 1 chưa khớp bộ tiêu chí.** (a) Mục 1.2 chỉ nhận "Đạt" hoặc "Đạt phần đã chạy"; README nghiệm thu có thêm "Đạt có điều kiện" (còn S3). (b) "Đạt phần đã chạy" theo Q3 chỉ dành cho nhánh AI và các mục Q4; nếu dùng cho thiếu môi trường chạy tay thì thành lối tắt. (c) Không có tiêu chí nào cho AT01–AT20 | Sửa 1.2: "Đạt, Đạt có điều kiện (không còn S1, S2), hoặc Đạt phần đã chạy chỉ cho phần AI (Q3) và AT14, AT16, AT19, AC-UC15-04 (Q4)". Thêm 1.5: "Bảng AT01–AT20 và AC của 16 UC, mỗi dòng có trạng thái Đạt / Không đạt / Chưa nghiệm thu kèm lý do". Ghi rõ: xong dự án khác "đủ điều kiện phát hành R0" của mục 11.1; báo cáo nêu phần chưa nghiệm thu |
| N2 | **Bề mặt chạy tay lệch nhau.** Mục 1.1 nhận "Expo web hoặc Android"; README nghiệm thu ghi Android. Expo web không kiểm được trọn: chọn tệp/ảnh thật (GS03, GS06, CL07), phóng chữ 200% và nhãn trợ năng Android (NFR12, AT14), nút quay lại hệ thống | Chạy tay chính trên Expo web; ít nhất D01 (minh chứng), D03 (tải tệp), D07 (ảnh bài nộp) chạy một lần trên điện thoại qua Expo Go. Biên bản ghi bề mặt đã dùng. PM sửa README sau khi Manager chốt |
| N3 | **API dùng chung giữa mô-đun chỉ nêu `ClassAccess`.** Còn các phụ thuộc khác: S2 cần đọc nhật ký đã xác nhận của `learning` (bối cảnh, AC-UC09-04); S4 UC12 cần đọc bản công bố/bài tập đã duyệt của `materials.planning` (UC12 bước 1 "giao bản đã duyệt") nhưng S4 lát 2 xếp trước S2; S5 `readSupportOriginal` cần `materials.access` (đã có G13) | Thêm bảng "API giữa mô-đun" cạnh G1: `LearningContext` (learning → planning), `PublicationAccess` (planning → learning), chủ và thứ tự gộp. Hoặc dời S4 UC12 sau S2 lát đầu |
| N4 | **`ClassAccess` phải mang trạng thái lớp cho BR08.** AC-UC08-03 (kết thúc lớp chặn tạo/soạn mới) chạm S1 (tải, AI), S2 (soạn), S4 (nhật ký, giao bài, nộp). G1 chưa nói `ClassAccess` trả trạng thái | Ghi trong G1: `ClassAccess` trả trạng thái lớp (chờ, hoạt động, đã kết thúc, thời điểm kết thúc). Mỗi lát S1, S2, S4 có ca test "lớp đã kết thúc" |
| N5 | **Dữ liệu demo đến quá muộn** (S8 thứ tự 5, sau mọi lát). D01, D02 đã có code nhưng chưa chạy tay được vì thiếu dữ liệu | S8 lát 0 ngay sau W0 cho `identity`, `classes` (vai PH-A, PH-B, GS-1..4, QT-*, lớp L1, L2). Sau đó mỗi lát gộp kèm seed phần mình, hoặc S8 theo sau từng lát. Seed phải dựng được trạng thái khó tạo qua API: buổi đã qua, đề nghị hết hạn, nhật ký quá 72 giờ, quyền tạm gần hết hạn, lớp đã kết thúc; tài khoản quản trị cho từng capability, TOTP xuất ra tệp ngoài repo; bộ tệp lỗi cho D03 (scan, khóa, macro, quá cỡ, có chỉ dẫn) |
| N6 | **AC-UC16-04 (áp lại danh sách xóa sau khôi phục) là AC của UC16 P0** nhưng PLAN chỉ để AT19 "nếu còn giờ" (Q4) | Phần cơ chế (tombstone áp lại trước khi mở truy cập) giao S5 lát 2 kèm test (`DeletionReplayAfterRestoreTest` trong D10). Chỉ phần đo RPO/RTO là Q4 |
| N7 | **Lát S2 chưa ghi NFR14 và NFR07.** Hạn mức 5/lớp/ngày, 20/gia sư/ngày, 2 tác vụ, hàng chờ 20 (AT17); payload không tên/liên hệ (AT12) | Ghi rõ trong dòng S2 thứ tự 3, kèm test `At17AiQueueLimitsTest`, `At12PromptInjectionTest` theo D04 |
| N8 | **Cổng gộp (mục 6) chưa kiểm thông báo.** D12 nghiệm thu ở W3, lỗi phát hiện muộn | Thêm vào cổng gộp: lát có sự kiện UC15 phải có test "thành công tạo đúng một thông báo cho đúng người; lỗi không tạo" và đã ghi mã vào `notification-codes.md`. Việc nhắc 72 giờ (UC09) giao S4 |
| N9 | **Môi trường nghiệm thu chưa ghi lại.** PLAN nói Gradle chạy được khi `TEMP=C:\gtmp`; biên bản D01/D02 ngày 13/12 vướng đúng lỗi Gradle | Ghi cách chạy vào `docs/process/ci.md` hoặc README nghiệm thu (S0 hoặc PM). Thêm một lệnh dựng môi trường demo (`scripts/demo/up.ps1`: DB, Mailpit, `bootRun` local, seed, Expo web, web) để PM và Manager chạy tay giống nhau |

## Gợi ý

| # | Gợi ý |
|---|---|
| G-1 | AT16 (20 RPS) không có người viết kịch bản tải. Nếu muốn có số ở W3, giao S8 viết kịch bản k6 sớm (rẻ); không thì báo cáo ghi "chưa nghiệm thu" theo Q4 |
| G-2 | AT14: thêm vào cổng gộp "màn mới có nhãn trợ năng và test dùng `getByLabelText`/`getByRole`", để W3 không phải sửa dồn |
| G-3 | Mục 7: D11 cần D04 (CL06) và D07 (CL07) cho học sinh xem bài; D07 cần D04 (bản đã duyệt). Ghi phụ thuộc này vào cột "Sớm nhất nghiệm thu được" |
| G-4 | Mục 1.4 ảnh màn hình: chỉ dữ liệu giả có nhãn, không có mã xác minh, TOTP, token (như README nghiệm thu) |
| G-5 | D02 sẽ ở "Đạt phần đã chạy" tới khi có điểm S (thứ tự 6, cần khóa AI). Báo trước cho Đính để báo cáo không ghi D02 "Đạt" trọn |
| G-6 | PM chạy lại backend cho D01/D02 ngay khi Manager xác nhận cách chạy Gradle, để có số nền thật cho G8 |

## Trả lời bốn câu hỏi của Manager

1. **Đủ gói cho D01–D12?** Đủ gói backend và màn theo bảng mục 7, trừ: D08 thiếu người phát sự kiện đánh giá (C2) và quyền AD02 (C3); D07 phụ thuộc bản công bố của S2 chưa có API dùng chung (N3); D10 thiếu cơ chế áp lại sau khôi phục (N6). Dữ liệu demo đến muộn (N5). Môi trường: chưa có Android (N2), uv cũ chặn phần worker của D03, D04, D10 (G9 đã có), cách chạy Gradle chưa ghi (N9).
2. **Tiêu chí xong đo được và khớp?** Đo được, nhưng lệch mức kết luận và thiếu AT (N1), lệch bề mặt chạy tay (N2).
3. **Cắt giảm làm mất P0?** Có: cắt UC12 kéo theo UC13 vì phụ thuộc thứ tự (C4); và cắt P1 cần Đính duyệt (C5).
4. **AC, AT chưa có người làm:** UC13 bước 5 và AC-UC13-03, AC-UC13-04, AT20 phần sự kiện (C2); AC-UC16-04 (N6); AT16 (G-1); AT14 chỉ ở W3 (G-2); AT12, AT17 chưa ghi trong lát S2 (N7); AC-UC15-01..03 cho mã mới của từng luồng chưa có trong cổng gộp (N8).
