# Nghiệm thu bản P0 (D01–D06, D08–D10, D12), 15/12/2026

Tiêu chí: [docs/ai/acceptance/README.md](../ai/acceptance/README.md) và các file `D0X.md`. Phạm vi theo FK-14 (bản P0, cắt P1) và FK-17 (cắt xóa phạm vi STUDENT).

- Phiên bản: nhánh `dev`. Code chạy smoke cuối: `3ee825a` (sau U4-AI). Mobile Jest chạy trên `3cc4664` (U5), gộp `dev` ở `17fc3de`.
- Môi trường: Windows 11 Pro 22621, Docker (PostgreSQL, Mailpit), JDK 25 (Gradle toolchain), Node 26, Python 3.14 + uv. Máy 16 GB RAM, có lúc thiếu RAM (backend khởi động tới 12 phút).
- AI: OpenRouter, model `anthropic/claude-sonnet-5.5` (FK-18), trần chi chính sách 50.000 VND (FK-21), tỷ giá cấu hình 26.000 VND/USD.
- Người chạy: Claude (S0/PM). **Chưa có xác nhận của Đính.**
- **Kết luận của PM: Đạt** cho 10 luồng P0 theo tiêu chí tự động và nghiệm thu giao diện dưới đây. Chờ Đính xác nhận.

## Test tự động

| Bộ | Lệnh | Đạt | Hỏng | Bỏ qua | Ghi chú |
|---|---|---|---|---|---|
| Backend | `scripts/verify.ps1 -Backend` | 1435 | 0 | 2 | Testcontainers, JVM UTC; log `tutor-runs/verify-backend-20261215-084121.log` |
| Mobile | `npx jest --maxWorkers=1` | 1016 | 0 | 0 | 119 bộ; lint, typecheck exit 0 |
| Web admin | `npx vitest run --maxWorkers=2` | 297 | 0 | 0 | 45 bộ; lint, typecheck exit 0 (S7-8) |
| AI worker | `uv run pytest` | 227 | 0 | 1 | ruff, mypy đạt; 1 bỏ qua là test gọi thật cần bật riêng |
| AI worker, gọi thật | `TB_OPENROUTER_LIVE=1 pytest …::test_fk18_live_openrouter` | 1 | 0 | 0 | Một lượt gọi OpenRouter thật |

## Smoke API trên DB sạch

Quy trình: `down.ps1 -Wipe`, dời `backend/var`, `up.ps1` (backend, ai-worker, Expo web), `seed.ps1`, `smoke.ps1 -AiMoneyCapVnd 50000`.

| Luồng | Bước | Kết quả |
|---|---|---|
| D01 | Hồ sơ con, gia sư, chặn gia đình khác; quản trị MFA, hồ sơ xác minh được giao | 2/2 đạt |
| D02 | Nhu cầu → gợi ý B chủ động → đề nghị → chốt lớp | 1/1 đạt |
| D03 | Nguồn READY, đoạn nguồn, cách ly lớp; cấp và thu hồi quyền tải bản gốc | 2/2 đạt |
| D04 | **AI thật**: nháp riêng, trích dẫn hợp lệ, chi phí VND (414–460 VND/lượt); đường soạn thủ công, duyệt, công bố | 2/2 đạt |
| D05 | Đổi mục tiêu, đổi lịch, hủy, học bù trên lớp mới; kết thúc lớp | 2/2 đạt |
| D06 | Nhật ký mới → công bố → phụ huynh xác nhận, giữ lịch sử | 1/1 đạt |
| D08 | Tiến trình buổi học, cách ly gia đình; số đo xác nhận buổi theo quyền AUDIT | 2/2 đạt |
| D09 | Vụ việc → phân công → xử lý → kiểm toán; nhật ký kiểm toán; quyền tạm xem bản gốc do chủ nguồn duyệt, thu hồi | 3/3 đạt |
| D10 | Từ chối phạm vi STUDENT (FK-17); xóa phiên bản tài liệu riêng của smoke, theo dõi theo quyền PRIVACY | 1/1 đạt |
| D12 | Hộp thông báo, đánh dấu đã đọc, chặn gia đình khác | 1/1 đạt |

**Tổng: 17/17 bước đạt** (`tutor-runs/smoke-20261215ai.log`, lặp lại 17/17 ở `smoke-20261215ui3.log`). Smoke kiểm API, không thay nghiệm thu giao diện.

## Nghiệm thu giao diện (PM chấm theo đặc tả và Figma v2, mọi tiêu chí ≥ 4/5)

| Nhóm | Kết quả | Báo cáo |
|---|---|---|
| Mobile vòng U2/U3 (PH01–PH06, PH08, CL01, CL02, COM01, GS01, GS02, GS04–GS06) | 15/15 | `docs/ai/acceptance/report-2026-12-15e-ui.md` |
| Mobile AI gia sư, AI thật (GS08, GS09, GS10) | 4/4 ảnh | `report-2026-12-15-ai2.md` |
| Mobile còn lại (AUTH01–06, PH07, PH09, PH10, GS03, GS07, CL03–06, COM02–04) | 18/18 | `report-2026-12-15-rest.md`, `report-2026-12-15-rest2.md` |
| Web quản trị (AD02–AD10) | 9/9 | `report-2026-12-15-web{,2,3}.md` |

Ảnh nằm cạnh báo cáo, thư mục `docs/ai/acceptance/ui-2026-12-15*`.

## Giới hạn và khoảng hở đã biết

- Chưa chụp: tab "Tất cả" của CL03, AUTH01 khi đã chọn vai, phần cuối COM04 chi tiết, trạng thái phụ AD04 (chờ), AD08 sau khi lưu, độ rộng khác 1440 px và cỡ chữ 200%.
- Chi phí AI khi phản hồi không có `usage` được quyết toán bằng mức giữ chỗ (tính dư), theo DECISIONS 15/12.
- Không đo độ trễ thông báo (AT16) và chưa chạy trên điện thoại Android thật (Expo Go); ảnh chụp từ Expo web ở bề rộng 390 px.
- Ngoài phạm vi theo FK-14/FK-17: P1 (tài khoản học sinh, lời mời), xóa phạm vi STUDENT.
- Bí mật demo (`TB_DEMO_PASSWORD`, khóa OpenRouter) từng lộ vào log local và lịch sử hội thoại; khuyên Đính đổi trước khi demo chính thức.
