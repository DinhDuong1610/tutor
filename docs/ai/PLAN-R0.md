# Kế hoạch triển khai R0 đến nghiệm thu

Phiên bản: **v1 (nháp, đang rà)**. Thay [PLAN-100H](PLAN-100H.md) khi Đính duyệt. Chưa giao việc mới cho đến lúc đó (xem "Nhật ký rà").

## 1. Mục tiêu và tiêu chí xong của dự án

Xong dự án khi đủ cả bốn điều sau:
1. 12 luồng demo D01–D12 ([acceptance](acceptance/README.md)) chạy trọn trên backend thật, với giao diện mobile (Expo web hoặc Android) và web quản trị.
2. PM có biên bản cho từng luồng trong `docs/evidence/`. Kết luận "Đạt" hoặc "Đạt phần đã chạy" (Q3), không còn lỗi S1, S2.
3. Toàn bộ test tự động đạt trên nhánh tích hợp: backend `gradlew test`, frontend lint, typecheck, test, worker ruff, mypy, pytest.
4. Có ảnh màn hình từng luồng cho báo cáo, đã gửi Đính theo từng giai đoạn.

AI: chạy thật khi Đính đưa khóa. Thiếu khóa thì D04 và điểm S chỉ kiểm nhánh "AI tạm không dùng được" (FK-04, Q3).

## 2. Hiện trạng đã kiểm (13/12/2026)

| Hạng mục | Số liệu | Cách kiểm |
|---|---|---|
| Thao tác hợp đồng công khai | 132, đã có 51, **thiếu 81** | So `contracts/openapi.yaml` với controller |
| Thao tác nội bộ worker (`internal-openapi.yaml`) | 5, phía Spring **chưa có cái nào**; worker Python đã có vòng nhận việc trích xuất | Tìm `"/internal"` trong backend |
| Bảng dữ liệu | 86 bảng có sẵn (V1–V24) | Migration |
| Màn mobile thiếu | 17: GS06–GS10, CL03–CL08, PH10, HS01, AUTH07, COM02–COM04 | `mobile/src/app` |
| Màn web thiếu | 7: AD02, AD05–AD10 | `web/src/app` |
| Đặc tả màn đã duyệt | GS06–GS10, CL06 có đặc tả và Figma; 11 màn còn lại chỉ có dòng mô tả trong `docs/design/03-man-hinh.md` | `docs/design/ui/screens/` |
| Test nền | Frontend 825 đạt. **Backend toàn bộ chưa từng chạy trên bản fork** (trước đây vướng Docker, Gradle) | |
| Môi trường | Docker chạy; Gradle chạy được khi `TEMP=C:\gtmp`; uv 0.11 (cần 0.13.9); không có Android; đã cài `react-native-web` cho mobile (chưa commit) | |

81 thao tác thiếu theo luồng:

| Luồng | Nhóm | Số |
|---|---|---|
| S1 | TX07 (3), TX08 (4), TX09 (1), đọc TX15 học liệu (5) + 5 thao tác nội bộ phía Spring | 13 + 5 |
| S2 | TX10 (3), TX11 (2), TX12 (2), TX13 (1), TX14 (1), `getPlanDraft`, `getPublication` | 11 |
| S3 | TX17 (2), TX18 (4), TX19 (1), TX20 (1), UC04 mục tiêu lớp (2) | 10 |
| S4 | TX21–TX23 (6), TX24–TX28 (14), TX29 (2) | 22 |
| S5 | UC14 (14), UC16 (4), UC02 (4), **UC03 tải minh chứng (3), kế hoạch cũ bỏ sót** | 25 |

## 3. Lỗ hổng phải xử lý trước khi giao việc

| # | Lỗ hổng | Ảnh hưởng | Cách xử lý đề xuất | Ai |
|---|---|---|---|---|
| G1 | Không có API lớp dùng chung: `classes/api` chỉ có `AcceptOffer` | Chặn S1, S2, S4 (S1, S4 đã báo chặn) | `ClassAccess` trong `classes/api`, file mới. S4 đang làm; gộp **trước mọi lát khác**, rồi S1, S2, S5 dùng lại | S4 → S0 gộp |
| G2 | Hợp đồng nội bộ không có thao tác nộp kết quả AI (`PLAN_DRAFT` chỉ có trong enum) | D04 không chạy được | Thêm `submitPlanDraft` vào `internal-openapi.yaml`, theo ADR-0005 | S0 |
| G3 | Hợp đồng không có thao tác quản trị cấu hình AI | AD08 (Q1) không có backend | Thêm `getAiPolicy`, `updateAiPolicy` (bật/tắt, nhà cung cấp, model, trần tiền; có audit; không nhận khóa bí mật) | S0 |
| G4 | AD05 không có cách tìm tài khoản; chỉ có `lockAccount` theo id | AD05 chỉ vào được từ vụ việc | Đề xuất **không thêm API**: AD05 mở từ AD07 với tài khoản trong vụ việc. Phạm vi nhỏ nhất, đúng UC14 | Manager quyết, ghi DECISIONS |
| G5 | Điểm S (UC05 bước 3): hợp đồng không có trường điểm, embedding chưa có | D02 phần S | Giữ thứ tự B, có nhãn "không dùng AI" (đúng ngoại lệ UC05) cho tới khi có khóa AI; S2 làm embedding sau D04 | S2, ưu tiên thấp |
| G6 | Mã thông báo mới của từng mô-đun phải có câu chữ ở COM01 mobile | D12 thiếu chữ | Mỗi luồng backend ghi mã mới vào mục "Mã thông báo mới" của file luồng; S0 gom thành `docs/ai/notification-codes.md`; S6 làm câu chữ | S0, S6 |
| G7 | Dữ liệu demo (Q6) chưa có | Chặn chạy tay W2 và nghiệm thu | `LocalSeed` từng mô-đun theo bảng vai trong acceptance README; một gói riêng sau khi các mô-đun có bảng dùng | S8 Codex |
| G8 | Backend toàn bộ chưa chạy trên fork | Không biết nền có hỏng không | Chạy `gradlew test` trên `chore/fork-baseline` ngay | S0 |
| G9 | uv cũ: test worker chưa chạy hợp lệ | Không kiểm được S1, S2 phần Python | Đính chạy `winget upgrade astral-sh.uv`, hoặc S0 cài uv bản mới vào thư mục người dùng | S0 |
| G10 | Mobile không chạy trên web, không có Android | Không chụp được màn, PM không chạy tay được | Đã cài `react-native-web`; S0 kiểm Expo web chạy, commit. Thiếu thì hỏi Đính dùng điện thoại Expo Go | S0 |
| G11 | S6 một mình 17 màn, 11 màn chưa có đặc tả | Nút thắt lớn nhất | Tách S6a (gia sư, lớp: GS06–GS10, CL03–CL08) và S6b (phụ huynh, học sinh, hỗ trợ: PH10, HS01, AUTH07, COM02–COM04). Màn chưa có đặc tả: Gemini viết đặc tả ngắn theo TEMPLATE trước, Manager duyệt, rồi mới code | S0 |
| G13 | UC16 xóa dữ liệu chạm bảng của mọi mô-đun; UC14 `readSupportOriginal` cần API kiểm quyền tệp của `materials.access` | S5 phụ thuộc S1 và cần mã ở mô-đun khác | Theo module-map: `privacy` phát sự kiện qua outbox, mỗi mô-đun xử lý phần mình. S5 được thêm **file mới** `*/internal/PrivacyErasure*.java` ở mô-đun khác (như `ClassAccess`); `readSupportOriginal` làm sau khi S1 gộp | S5 |
| G14 | Bảng embedding (`embedding_configs`, `tutor_profile_embeddings`, `need_version_embeddings`) thuộc `classes`, không thuộc `materials.planning` | Điểm S không phải việc của S2 | Điểm S chuyển cho S3 sau lát 2; vị trí gọi nhà cung cấp embedding chốt theo ADR-0005 ở vòng rà 2 | S0 |
| G15 | Màn `tutor/evidence.tsx` đã có nhưng backend tải minh chứng (UC03) chưa có; README nghiệm thu ghi D01 "có backend" | D01 đánh giá sai | Sửa README nghiệm thu; S5 làm UC03 ở lát đầu | PM, S5 |
| G12 | Giới hạn của gói Codex Plus, Gemini Pro (hạn mức theo cửa sổ giờ) | Agent dừng giữa chừng | Giao lát nhỏ, mỗi lát commit được; lượt bị cắt thì giao tiếp từ commit cuối | S0 |

## 4. Luồng việc và vùng file

| Luồng | Agent | Vùng file | Ghi chú |
|---|---|---|---|
| S0 | Claude Manager | `contracts/`, `packages/api-client`, file dùng chung backend (`SecurityConfig`, `ArchitectureTest`, `platform`), `docs/ai/`, gộp nhánh | Duy nhất sửa hợp đồng |
| PM | Claude PM | `docs/ai/acceptance/`, `docs/evidence/` | |
| S1 | Codex | `materials/source`, `materials/access`, `materials/worker`, `ai-worker/` phần trích xuất | |
| S2 | Codex | `materials/planning`, `ai-worker/` phần AI, adapter nhà cung cấp | Sau S1 vì cùng `ai-worker` |
| S3 | Codex | `classes/` trừ file `ClassAccess*` | |
| S4 | Codex | `learning/`, `classes/api/ClassAccess*`, `classes/internal/ClassAccess*` | |
| S5 | Codex | `privacy/`, phần lời mời và minh chứng của `identity/` | |
| S8 | Codex | `*/internal/*Seed*.java`, `scripts/demo/` | Dữ liệu demo |
| S6a | Gemini | `mobile/src/features/{materials,planning,schedule-changes,lesson-logs,assignments}`, route `mobile/src/app/tutor/**`, `parent/classes/**`, và `mobile/src/shared/**` | Chủ của component dùng chung và thanh điều hướng |
| S6b | Gemini | `mobile/src/features/{progress,student,support,privacy,invitations}`, route `parent/**` còn lại, `student/**`, `(links)/invite*` | Cần component mới thì ghi yêu cầu cho S6a |
| S7 | Gemini | `web/` | |

Song song tối đa: 3 Codex, 2 Gemini. Hai luồng không bao giờ sửa cùng file.

## 5. Gói việc, phụ thuộc và thứ tự

### W0. Nền (giờ 0–6, S0 làm, chặn mọi giao việc mới)
| Mã | Việc | Xong khi |
|---|---|---|
| W0-1 | Chạy toàn bộ backend test trên `chore/fork-baseline` (G8) | Có số đạt, hỏng thật; hỏng thì sửa hoặc ghi lại trước khi giao |
| W0-2 | Nâng uv, chạy test worker (G9) | ruff, mypy, pytest đạt |
| W0-3 | Expo web chạy, chụp được PH01 và GS01; commit gói `react-native-web` (G10) | Có ảnh |
| W0-4 | Hợp đồng: `submitPlanDraft` (G2), `getAiPolicy` và `updateAiPolicy` (G3); sinh lại `api-client`; chạy test hợp đồng | `npm run generate:api` sạch, test đạt |
| W0-5 | Gộp `ClassAccess` của S4 (G1) sau khi rà và chạy test | Có trên nhánh tích hợp |
| W0-6 | Tạo nhánh tích hợp `dev` từ `chore/fork-baseline`; mọi worktree rebase | `dev` có W0-1..5 |
| W0-7 | Đặc tả ngắn cho 11 màn chưa có đặc tả (G11): Gemini viết, Manager duyệt | 11 file trong `docs/design/ui/screens/` |
| W0-8 | `notification-codes.md` khung (G6); quyết định G4, G5 ghi DECISIONS | |

### W1. Làm song song theo lát (giờ 6–60)
Mỗi lát: một nhóm giao dịch, kèm test HTTP luồng chính, quyền (hai gia đình, người ngoài lớp), 412, replay, và test cạnh tranh nếu có khóa.

Codex (tối đa 3 cùng lúc):

| Thứ tự | Lát | Phụ thuộc | Luồng demo |
|---|---|---|---|
| 1 | S4 UC09 TX21–TX23 | W0-5 | D06 |
| 1 | S3 TX17–TX18 đổi lịch | — | D05 |
| 1 | S1 TX07–TX09 + đọc TX15 + 5 thao tác nội bộ | W0-5 | D03 |
| 2 | S3 TX19, TX20, UC04 mục tiêu | S3 lát 1 | D05 |
| 2 | S4 UC12 TX24–TX28 | S4 lát 1 | D07 |
| 3 | S2 TX10–TX14, `getPlanDraft`, `getPublication`, `submitPlanDraft`, AI policy, adapter | S1, W0-4 | D04 |
| 3 | S5 UC03 tải minh chứng, UC14 (trừ `readSupportOriginal`) | S3 xong (nhường chỗ) | D01, D09 |
| 4 | S4 UC13 TX29 | S4 lát 2 | D08 |
| 4 | S5 UC16 (G13), UC02, `readSupportOriginal` | S5 lát 1, S1 | D10, D11, D09 |
| 5 | S8 dữ liệu demo cho mọi mô-đun | các lát trên đã gộp | W2 |
| 6 | S3 điểm S (embedding), khi có khóa AI (G14) | S3 lát 2, S2 adapter, khóa | D02 |

Ước lượng công suất: lát Codex 3–6 thao tác mất 2–4 giờ kể cả test. 81 thao tác ≈ 22 lát ≈ 66 giờ-lát, 3 luồng song song ≈ 25–30 giờ thực, cộng giao lại và chờ hạn mức thì ≈ 40 giờ. Gemini: 24 màn × 1,5–2 giờ ≈ 40 giờ-màn, 2 luồng song song ≈ 20–25 giờ. Cả hai nằm trong W1 (54 giờ) nếu không bị chặn; dư địa chính dành cho giao lại.

Giới hạn mỗi lượt giao: một lát, tối đa 6 giờ (`-TimeoutMinutes 360`), dừng nếu 45 phút không có tiến triển. Lượt hết giờ thì Manager đọc commit và giao tiếp phần còn lại.

Gemini (tối đa 2 cùng lúc), làm theo hợp đồng và mock, không chờ backend:

| Thứ tự | S6a | S6b hoặc S7 |
|---|---|---|
| 1 | GS06, GS07 (đang chạy) | S7 AD06, AD07 (đang chạy) |
| 2 | CL03 đổi lịch | S7 AD10, AD05 |
| 3 | CL04, CL05 nhật ký | S7 AD08, AD09, AD02 |
| 4 | GS08, GS09, GS10, CL06 | S6b COM02, COM03, COM04 |
| 5 | CL07, CL08 bài tập | S6b PH10, AUTH07, HS01 |
| 6 | Câu chữ thông báo COM01 cho mã mới | |

### W2. Nối và chạy thật (giờ 60–85)
1. Nhánh `dev` đủ mọi lát; S8 seed chạy được bằng `bootRun` profile `local`.
2. Mobile (Expo web) và web chạy với backend local. Mỗi luồng D01–D12: Manager chạy tay, sửa lỗi nối (giao lại cho đúng luồng), chụp ảnh gửi Đính.
3. Có khóa AI: bật AI qua AD08, chạy D04 thật.

### W3. Nghiệm thu (giờ 85–100)
1. PM nghiệm thu D01–D12 theo `docs/ai/acceptance/`, ghi biên bản.
2. Lỗi S1, S2 sửa ngay; S3 giao sửa nếu còn giờ.
3. AT14, AT16, AT19, AC-UC15-04: chạy nếu còn giờ, không thì ghi "chưa nghiệm thu" (Q4).
4. Gói ảnh, số liệu test và biên bản cho báo cáo.

## 6. Cổng kiểm mỗi lần gộp (Manager)

1. Diff chỉ nằm trong vùng file của luồng; không sửa hợp đồng, migration ngoài dải, test cũ.
2. Đối chiếu hợp đồng: đường dẫn, mã lỗi, header (`Idempotency-Key`, `If-Match`, `ETag`, `Cache-Control`).
3. Manager tự chạy lại: backend `gradlew test` toàn bộ (không chỉ gói của luồng); frontend lint, typecheck, test; worker nếu đụng.
4. Không có bí mật, dữ liệu trẻ thật, kết quả AI giả.
5. File luồng đã cập nhật trạng thái thật.
6. Gộp vào `dev`, rebase các worktree khác, giao lát tiếp.
7. Lát có giao diện: chụp màn, gửi Đính kèm báo cáo tiến độ.

## 7. Ánh xạ nghiệm thu

| Luồng demo | Gói backend | Màn | Sớm nhất nghiệm thu được |
|---|---|---|---|
| D01 | có + S5 UC03 tải minh chứng | có | W0 (phần đã có), W2 |
| D02 | có (+ S2 điểm S) | có | W0 |
| D03 | S1 | GS06, GS07 | W2 |
| D04 | S2 + AD08 | GS08–GS10, CL06, AD08 | W2, AI thật khi có khóa |
| D05 | S3 | CL03 | W2 |
| D06 | S4 lát 1 | CL04, CL05 | W2 |
| D07 | S4 lát 2 | CL07, CL08 | W2 |
| D08 | S4 lát 3 | PH10, AD02 | W2 |
| D09 | S5 lát 1 | COM02, COM03, AD05–AD07, AD10 | W2 |
| D10 | S5 lát 2 | COM04, AD09 | W2 |
| D11 | S5 lát 2 | AUTH07, HS01 | W2 |
| D12 | mọi luồng | COM01 | W3 |

## 8. Rủi ro và phương án cắt giảm

| Rủi ro | Dấu hiệu | Phương án |
|---|---|---|
| Codex chậm hơn ước lượng | Giờ 40 chưa xong thứ tự 1–3 | Cắt P1 trước: UC12 (D07), HS01, AUTH07, UC02 (D11); ghi "ngoài phạm vi lần này" |
| Hết hạn mức gói | Agent dừng sớm, lượt trả về không có commit | Giao tiếp từ commit cuối; Claude nhận bớt lát nhỏ |
| Không có khóa AI | Giờ 60 chưa có khóa | D04 nghiệm thu "Đạt phần đã chạy" |
| Xung đột khi gộp | Hai luồng đụng file chung | Chỉ S0 sửa file chung; luồng ghi yêu cầu |
| Gemini lệch thiết kế | Ảnh khác Figma | Manager so ảnh với `docs/design/ui/figma/` trước khi gộp |

## 9. Việc cần Đính

| Việc | Khi nào cần |
|---|---|
| Duyệt kế hoạch này | Trước khi giao việc mới |
| Chọn nhà cung cấp AI, đặt khóa vào `.env` | Trước giờ 60 |
| Nâng uv (`winget upgrade astral-sh.uv`) nếu S0 không tự cài được | W0 |
| Cho phép push lên `origin` | Khi muốn có bản trên GitHub |
| Chốt bề mặt demo mobile: Expo web trên máy tính (đã cài) hay điện thoại thật qua Expo Go (Q5) | Trước W2 |

## Nhật ký rà

| Vòng | Người rà | Ngày | Kết quả |
|---|---|---|---|
| 1 | Manager tự rà | 13/12/2026 | Thêm G13 (UC16 chạm mọi mô-đun, `readSupportOriginal` cần S1), G14 (điểm S thuộc `classes`, không thuộc S2), G15 (UC03 thiếu backend dù có màn); ước lượng công suất và giới hạn mỗi lượt; câu hỏi bề mặt demo mobile. Kiểm: `SecurityConfig` mở endpoint qua `PublicEndpoints` của từng mô-đun và thông báo qua `OutboxHandler` của từng mô-đun, nên không có điểm nghẽn file chung ở hai chỗ này |
| 2 | PM, kiến trúc sư độc lập | | |
| 3 | Codex, Gemini (khả thi) | | |
| Duyệt | Đính | | |
