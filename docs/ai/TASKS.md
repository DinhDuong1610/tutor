# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-R0.md](PLAN-R0.md) (mục 5 và 10.6, phạm vi B, FK-14).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

Cập nhật 16/12/2026: P0 đã nghiệm thu nội bộ, chờ Đính xác nhận. **CR-017** (gợi ý gia sư bằng AI và địa điểm, FK-23..FK-26) theo [PLAN-MATCHING-AI.md](PLAN-MATCHING-AI.md), brief `docs/ai/streams/matching/`. Đã gộp vào `dev`: M0, M0-UI (FK-25), M1, M2, M3, M4 (model thật chạy, 46 test), M7a, M7, M8. Đang chạy: M13 (S3 Codex: nối M1–M3, sửa 6 test lỗi và treo của cổng backend), M5 (S4 Codex: matching v2). Chờ: M12 (sau M13), M6, M9, M10, M11. **Cổng backend `dev` đang đỏ** cho tới khi M13 xong.

| Luồng | Agent | Khe | Đã gộp | Lát tiếp theo |
|---|---|---|---|---|
| S0 | Claude Manager | — | W0 xong | Xem "Việc của S0" |
| PM | Claude PM | — | Đã gộp `dev` (FK-20). Nghiệm thu P0: smoke 17/17 có AI thật, web 9/9, mobile đủ màn P0 đạt, cổng backend 1435 | Xong; còn khoảng hở nhỏ ghi trong HANDOFF |
| S1 | Codex | C | S1-1..S1-3, SourceOwners; S1-AI/AI2/AI3 (adapter OpenRouter FK-18, quy đổi VND, worker trong demo, smoke D04 AI thật) | Xong |
| S2 | Gemini | C | S2-1..S2-4 (S2-4: danh sách bản soạn bỏ qua bản bị thu hồi) | Xong |
| S3 | Codex | B | S3-1, S3-2, AccountClasses, ClassGoals.effective | Rảnh |
| S4 | Codex | A | S4-1..S4-8 (tiến trình, chỉ số AUDIT, seed, QT-AI, dữ liệu demo như thật FK-22) | Xong |
| S5 | Codex | B | S5-1..S5-7 (hỗ trợ, hold FK-15, retry, audit; STUDENT cắt theo FK-17) | Xong |
| S6 | Codex | S6a/S6b | U1, U2a–U2g, U4-AI, U5; mobile đủ màn P0 đạt, Jest 1016/1016 | Xong |
| S7 | Codex | 2 | Web admin R0, S7-6/7/8; nghiệm thu web 9/9 (AD02–AD10, 15/12), Vitest 297/297 | Xong; còn ca trạng thái phụ (AD04 chờ, AD08 sau lưu, độ rộng khác 1440) |

## Việc của S0 khi làm tiếp
- [ ] Giao lượt tiếp theo cho cả 5 khe theo cột "Lát tiếp theo".
- [ ] Hợp đồng: `listClassGoals` thêm `limit/cursor`; khi S4 phát lại kết quả cũ thì đưa `Session.resultState` thành bắt buộc.
- [ ] W0-8: `notification-codes.md`.
- [ ] Đọc câu hỏi còn lại trong `docs/ai/streams/S6.md`, `S7.md`, `S3.md`.
- [x] Đính: nhà cung cấp AI (OpenRouter, FK-18) và khóa trong `.env`; cho phép push (FK-19); cho gộp nhánh PM (FK-20); đã chạy thử trên iPhone (Expo Go).
- [ ] Đính: xác nhận nghiệm thu P0 (`docs/evidence/2026-12-15_P0_nghiem_thu.md`); tạo khóa OpenRouter mới sau đợt demo.
