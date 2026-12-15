# Nghiệm thu R0 theo luồng demo

Bộ tiêu chí của PM (FK-05) để nghiệm thu từng luồng demo D1–D12 trong [PLAN-100H](../PLAN-100H.md). Căn cứ: UC và AC trong `docs/baseline/use-cases/`, AT01–AT20 trong [08-nghiem-thu-backlog](../../baseline/08-nghiem-thu-backlog.md), BR trong [02-quy-tac-nghiep-vu](../../baseline/02-quy-tac-nghiep-vu.md), ma trận quyền [03](../../baseline/03-ma-tran-quyen.md), NFR [05](../../baseline/05-yeu-cau-phi-chuc-nang.md), chỉ số [07](../../baseline/07-chi-so-danh-gia.md).

PM chỉ ghi tiêu chí và biên bản. PM không sửa code sản phẩm, không hạ tiêu chí, không tính là đạt khi chưa chạy.

## Danh mục

| File | Luồng | UC | AT chính | Luồng việc | Trạng thái (15/12/2026, [bằng chứng](../../evidence/2026-12-15_P0_nghiem_thu.md)) |
|---|---|---|---|---|---|
| [D01](D01.md) | Đăng ký, hồ sơ con, hồ sơ gia sư, xác minh | UC01–UC03 | AT11 (phần UC01) | đã có | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D02](D02.md) | Nhu cầu, gợi ý B (không AI), đề nghị, chốt lớp | UC04–UC07 | AT01–AT04, AT13 | đã có | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D03](D03.md) | Học liệu, đoạn nguồn, cấp và thu hồi quyền | UC10 | AT05–AT07, AT12 | S1, S6 | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D04](D04.md) | Soạn bài AI có nguồn, sửa, duyệt, công bố; AD08 cấu hình AI (Q1) | UC11 | AT05–AT08, AT12, AT17, AT18 | S2, S6 | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D05](D05.md) | Đổi lịch, hủy buổi, học bù, kết thúc lớp | UC08 (và UC04 bước 5) | AT09, AT13 | S3, S6 | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D06](D06.md) | Nhật ký buổi, phụ huynh xác nhận | UC09 | AT18 | S4, S6 | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D08](D08.md) | Tiến trình học (phần buổi học), số đo đánh giá | UC13 P0 | AT20 | S4, S6, S7 | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D09](D09.md) | Hỗ trợ, quyền tạm 24 giờ, khóa tài khoản, kiểm toán | UC14 | AT11, AT15 | S5, S6, S7 | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D10](D10.md) | Yêu cầu xóa dữ liệu và xử lý (phạm vi tài khoản, phiên bản tài liệu; STUDENT cắt theo FK-17) | UC16 | AT07, AT19 | S5, S6, S7 | PM: đạt smoke và giao diện, chờ Đính xác nhận |
| [D12](D12.md) | Hộp thông báo | UC15 | AT13, AT16 (độ trễ) | mọi luồng, S0 | PM: đạt smoke và giao diện, chờ Đính xác nhận |

### Phạm vi lần này (FK-14, 13/12/2026)

Đính chọn cách B: giữ khung 100 giờ, cắt P1. Bản nghiệm thu này là **bản P0**, theo mục 11.1 không gọi là R0 đầy đủ. Còn 10 luồng: D01–D06, D08 (phần buổi học), D09, D10, D12.

| Ngoài phạm vi lần này | Lý do | Ảnh hưởng tới luồng còn lại |
|---|---|---|
| [D07](D07.md) Giao bài, nộp, nhận xét, mở đáp án (UC12; CL07, CL08) | P1, FK-14 | D08 bỏ phần bài tập (`assignmentCount`, bài nộp); D12 bỏ sự kiện bài tập; AT10 và AC-UC12-* ghi "ngoài phạm vi" |
| [D11](D11.md) Mời học sinh, học sinh xem lịch và bài (UC02 P1; AUTH07, HS01, PH02 phần P1) | P1, FK-14 | Bỏ vai HS-A1 khỏi kiểm tra quyền của mọi luồng; AC-UC02-03, AC-UC02-04 ghi "ngoài phạm vi" |
| Điểm S ngữ nghĩa của UC05 | FK-14 | D02 chỉ nghiệm thu thứ tự B có nhãn, phụ huynh chủ động chọn (INV-38); AT08 phần embedding và vế ngữ nghĩa của AC-UC05-02 ghi "ngoài phạm vi" |

Hai file D07, D11 giữ nguyên để dùng khi mở lại P1. Báo cáo cuối liệt kê mọi AC, AT ngoài phạm vi kèm lý do, không ghi là đạt.

AT không gắn riêng với một luồng (AT14 trợ năng, AT16 tải, AT19 khôi phục backup, AT17 phần hàng chờ) được ghi trong luồng gần nhất và trong mục "Câu hỏi cho Manager" của biên bản đầu tiên chạm tới chúng.

## Môi trường

| Thành phần | Cách chạy | Ghi vào biên bản |
|---|---|---|
| Mã nguồn | Nhánh hoặc commit Manager giao. PM tạo worktree riêng hoặc `git checkout --detach <sha>` trong worktree PM, không sửa | SHA đầy đủ, `git status` sạch |
| DB, Mailpit | `docker compose --env-file .env -f infra/compose.yaml up -d --wait` | Phiên bản Docker, ảnh `pgvector/pgvector:pg17`, `axllent/mailpit` |
| Backend | `cd backend && ./gradlew test` (Testcontainers); chạy local `SPRING_PROFILES_ACTIVE=local ./gradlew bootRun` | JDK, Gradle, số ca đạt/hỏng/bỏ qua lấy từ `build/test-results/test/TEST-*.xml` |
| Frontend | `npm ci && npm run lint && npm run typecheck && npm test` | Dòng tổng kết từng workspace |
| Worker | `cd ai-worker && uv sync --locked && uv run ruff check . && uv run mypy && uv run pytest` | Chỉ khi luồng dùng worker (D3, D4, D10) |
| Mobile chạy tay | `npm run start --workspace @tutorbridge/mobile` trên Android (máy ảo hoặc thiết bị), trỏ tới backend local | Thiết bị, phiên bản Android, Expo |
| Web quản trị | `npm run dev --workspace @tutorbridge/web` | Trình duyệt và phiên bản |
| Tài khoản quản trị | `AdminSetupRunner`: `TB_ADMIN_SETUP_PASSWORD=... ./gradlew bootRun --args='--tutorbridge.admin-setup.email=... --tutorbridge.admin-setup.output=...'`; mã TOTP từ tệp otpauth | Chỉ ghi email `.test`, không ghi mật khẩu, mã hay khóa |
| Thư xác minh, khôi phục | Mailpit local | Không chụp mã liên kết vào biên bản |

Lần nghiệm thu nào không chạy được một phần (thiếu Android, thiếu khóa AI, thiếu Docker) thì ghi rõ phần đó **chưa nghiệm thu**, không ghi đạt.

## Dữ liệu giả

Chỉ dùng dữ liệu giả, email miền `.test`, tên trẻ dạng "Con A1". Không dùng dữ liệu trẻ thật, không đưa mật khẩu, token, khóa API vào biên bản. Bộ dữ liệu demo do S0 dựng; tối thiểu cần các vai sau, dùng chung cho mọi luồng:

| Mã | Vai | Ghi chú |
|---|---|---|
| PH-A | Phụ huynh A | Hai con: A1 (khối 8), A2 (khối 8) |
| PH-B | Phụ huynh B, gia đình khác | Con B1 (khối 8). Dùng để thử đọc chéo |
| GS-1 | Gia sư đã duyệt, Toán 8 trực tuyến | Dạy lớp L1 của A1 |
| GS-2 | Gia sư đã duyệt | Không thuộc lớp L1; dùng làm "gia sư ngoài lớp" |
| GS-3 | Gia sư kinh nghiệm 0 tháng, đã duyệt | AT03, AC-UC03-01 |
| GS-4 | Gia sư chờ duyệt hoặc bị khóa | Không được xuất hiện trong gợi ý |
| QT-XM | Quản trị có quyền VERIFY | Người xác minh được giao |
| QT-HT | Quản trị có `SUPPORT`, chưa có quyền học liệu | D9, D10 |
| QT-HT2 | Quản trị có `SUPPORT`, không được giao vụ việc nào | D9 kiểm quyền |
| QT-QL | Quản trị có `MANAGE_SUPPORT` | D9 AD06 phân công |
| QT-RT | Quản trị có `PRIVACY` | D10 AD09 |
| QT-KT | Quản trị có `AUDIT` (kiểm toán, xem tổng hợp theo K5) | D9 AD10, D8 AD02 |
| HS-A1 | Học sinh của A1 (P1) | D11, ngoài phạm vi lần này (FK-14) |
| L1 | Lớp GS-1 × A1, đang hoạt động, có buổi quá khứ và tương lai | D3–D8 |
| L2 | Lớp GS-2 × B1 | Lớp của người khác để thử vượt quyền |

## Cách nghiệm thu một luồng

1. Nhận tin của Manager: luồng `Dxx`, nhánh hoặc commit.
2. Kiểm tra commit có đủ phần backend và giao diện mà file `Dxx.md` liệt kê; thiếu phần nào thì ghi "chưa đủ để nghiệm thu" và báo lại ngay.
3. Chạy test tự động: toàn bộ backend, toàn bộ frontend, worker nếu liên quan. Đối chiếu danh sách "Test tự động phải có" của luồng; test gợi ý chưa có thì ghi là thiếu (không nhất thiết đúng tên lớp, nhưng phải phủ đúng ý).
4. Chạy tay theo bảng bước của luồng trên Android và web. Mỗi bước ghi đạt hoặc không đạt, kèm bằng chứng.
5. Chạy kiểm tra quyền và ca lỗi. Ca nào chỉ kiểm được bằng API thì gọi API trực tiếp (curl hoặc test HTTP) và ghi lệnh.
6. Ghi biên bản, báo Manager danh sách lỗi theo mức.

## Biên bản

Đường dẫn: `docs/evidence/<yyyy-mm-dd>_<Dxx>_nghiem_thu.md`, ví dụ `docs/evidence/2026-12-20_D03_nghiem_thu.md`. Lần nghiệm thu lại cùng ngày thêm hậu tố `_lan2`.

```markdown
# Nghiệm thu Dxx <tên luồng>, <ngày>

- Phiên bản: <nhánh> tại <sha>
- Môi trường: <OS, Docker, JDK, Node, thiết bị Android, trình duyệt>
- Người chạy: Claude PM. Chưa có xác nhận của Đính.
- Kết luận: Đạt | Đạt có điều kiện | Không đạt

## Test tự động
| Bộ | Lệnh | Đạt | Hỏng | Bỏ qua |

## Tiêu chí
| Mã | Tiêu chí | Kết quả | Bằng chứng |
(AC-UCxx-yy, ATxx, Qn của luồng; kết quả: Đạt, Không đạt, Chưa nghiệm thu kèm lý do)

## Lỗi
| Mã | Mức | Mô tả | Bước tái hiện | Mong đợi | Thực tế |
(Mã lỗi: Dxx-Bnn)

## Ngoài phạm vi lần này
## Câu hỏi cho Manager
```

Bằng chứng chấp nhận: dòng tổng kết test, tên ca test, ảnh chụp màn hình (lưu cạnh biên bản trong thư mục `docs/evidence/<ngày>_<Dxx>/`), lệnh API kèm mã trạng thái và phần thân đã che dữ liệu nhạy cảm, truy vấn SQL chỉ đọc kèm kết quả. Ảnh không chứa mã xác minh, TOTP, token.

## Mức lỗi

| Mức | Định nghĩa | Ảnh hưởng kết luận |
|---|---|---|
| **S1 Chặn phát hành** | Thuộc điều kiện chặn của mục 11.2: đọc hoặc ghi ngoài quyền; trùng lịch đã cam kết; công bố nháp hoặc đáp án chưa mở; mất dữ liệu đã lưu; quyền đã xóa hoặc thu hồi sống lại; nguồn giả hoặc kết quả AI giả; lỗi Toán nghiêm trọng trong bản đã duyệt. Thêm: lộ mật khẩu, token, khóa, mã liên kết trong log hoặc giao diện | Luồng **không đạt**, dù mọi bước khác đạt |
| **S2 Nghiêm trọng** | Luồng chính không đi hết được; AC không đạt nhưng không thuộc S1; trạng thái sai (ví dụ chờ xác nhận bị tính hoàn thành, lỗi AI báo thành công); thiếu test bắt buộc cho quyền hoặc giao dịch | Không đạt |
| **S3 Vừa** | Ca lỗi phụ hiển thị sai, thiếu trạng thái chờ/rỗng/lỗi, câu chữ sai nghĩa, lệch thiết kế đã duyệt về hành vi nhỏ | Đạt có điều kiện, phải có việc sửa |
| **S4 Nhẹ** | Lệch bố cục, chính tả, khoảng cách, không đổi nghĩa | Đạt, ghi lại |

Kết luận luồng:
- **Đạt**: mọi AC và AT trong phạm vi luồng đạt, test bắt buộc có và đạt, không lỗi S1–S3.
- **Đạt có điều kiện**: không có S1, S2; còn S3 có việc sửa được Manager giao.
- **Không đạt**: có S1 hoặc S2, hoặc phần chính chưa chạy được.

Phần "chưa nghiệm thu" (do thiếu môi trường) không làm luồng không đạt, nhưng luồng không được ghi "Đạt" trọn; ghi "Đạt phần đã chạy" và nêu phần còn lại.

## Quy tắc chung áp dụng mọi luồng

- Mọi lệnh ghi có `Idempotency-Key` (trừ các lệnh xác thực theo CR-014); phát lại cùng khóa cùng thân trả kết quả cũ, khác thân trả 409.
- Lệnh sửa có `If-Match`; phiên bản cũ trả 412, thiếu trả 428.
- Người ngoài quyền nhận 404 giống đối tượng không tồn tại (không lộ sự tồn tại), trừ chỗ hợp đồng ghi 403.
- Thông báo thành công trên giao diện chỉ hiện sau khi máy chủ xác nhận (NFR05).
- Mỗi màn có trạng thái chờ, rỗng, lỗi, thử lại (NFR12); kiểm nhanh phóng chữ 200% ở màn chính của luồng.
- Log backend trong lúc chạy tay không chứa mật khẩu, token, mã liên kết, tên con hay học liệu nguyên văn.

## Câu hỏi cho Manager (13/12/2026)

| # | Vấn đề | Căn cứ | Đề nghị của PM |
|---|---|---|---|
| Q1 | AD08 Cấu hình AI và hạn mức (web) không thuộc luồng demo nào, nhưng UC11 yêu cầu duyệt cấu hình và trần chi trước khi bật AI | PLAN-100H D1–D12; 03-man-hinh AD08; UC11 tiền điều kiện; NFR14 | Đưa AD08 vào D04 (S7 làm) |
| Q2 | UC04 bước 5 (đổi mục tiêu lớp, AC-UC04-04) giao S3 nhưng không ở luồng demo nào; D02 ghi "đã có" nhưng phần này chưa có code | PLAN-100H S3; UC04 | Nghiệm thu ở D05 (đã viết sẵn mục "Mục tiêu lớp") |
| Q3 | Khi chưa có khóa AI (FK-04), D04 và điểm S của D02 chỉ kiểm được nhánh "AI tạm không dùng được". Luồng có được tính đạt không | FK-02 "AI thật"; FK-04 | Ghi "Đạt phần đã chạy", AI thật là điều kiện còn mở |
| Q4 | AT14 (trợ năng), AT16 (20 RPS, 30 phút), AT19 (khôi phục backup), AC-UC15-04 (p95 10 giây) không thuộc luồng demo nào và cần môi trường riêng | 08 mục 11.1–11.2 | Manager chốt chạy ở W3 hay ghi "chưa nghiệm thu" trong báo cáo |
| Q5 | Ai chạy tay trên Android: PM không có sẵn máy ảo hay thiết bị | PLAN-100H W2 | Manager cho biết máy ảo Android dùng được, hoặc Đính chạy tay theo bảng bước còn PM chấm biên bản |
| Q6 | Bộ dữ liệu demo (PH-A, PH-B, GS-1..4, QT-XM/HT/KT, HS-A1, L1, L2) chưa có | PLAN-100H S0 "dữ liệu demo" | S0 dựng script seed theo bảng ở mục "Dữ liệu giả" |
| Q7 | UC13 nhắc "người phân tích" nhưng ma trận quyền chỉ có quản trị; AD02 dùng quyền nào | UC13 chủ thể; 03-ma-tran-quyen | Chốt tên quyền xem tổng hợp cho AD02 |
