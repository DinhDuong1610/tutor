# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-R0.md](PLAN-R0.md) (mục 5 và 10.6, phạm vi B, FK-14).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

Cập nhật 13/12/2026: **tạm dừng chờ hồi token** (Đính). Không lượt nào đang chạy; mọi nhánh đã gộp vào `dev` và đồng bộ.

| Luồng | Agent | Khe | Đã gộp | Lát tiếp theo |
|---|---|---|---|---|
| S0 | Claude Manager | — | W0 xong | Xem "Việc của S0" |
| PM | Claude PM | — | chưa (nhánh `claude/pm-acceptance-50f51e`, D01–D12 theo FK-14, `eb4084d`) | Chờ Đính cho gộp |
| S1 | Codex | C | S1-1..S1-3, SourceOwners, `find`/`title`, `usable` | Rảnh |
| S2 | Codex | C | S2-1, S2-2 (cổng trích dẫn) | Chờ nhà cung cấp AI của Đính để chạy AI thật |
| S3 | Codex | B | S3-1, S3-2, AccountClasses, ClassGoals.effective | Rảnh |
| S4 | Codex | A | S4-1, S4-2, S8-1, S8-2 seed, `smoke.ps1` | **Đang chạy** S4-3: `getClassProgress`, `getEvaluationMetrics` → seed privacy |
| S5 | Codex | B | S5-1, S5-2, AD05, phần S5-3 (đã gộp 13/12) | **Đang chạy** S5-3 hold UC16 theo DECISIONS 13/12 |
| S6 | Gemini | S6a/S6b | Toàn bộ màn mobile R0, a11y polish | **Đang chạy** S6-polish-2: cảnh báo prop `acc…` trên Expo web |
| S7 | Gemini | 2 | Toàn bộ web admin R0, AT14 a11y | Rảnh |

## Việc của S0 khi làm tiếp
- [ ] Giao lượt tiếp theo cho cả 5 khe theo cột "Lát tiếp theo".
- [ ] Hợp đồng: `listClassGoals` thêm `limit/cursor`; khi S4 phát lại kết quả cũ thì đưa `Session.resultState` thành bắt buộc.
- [ ] W0-8: `notification-codes.md`.
- [ ] Đọc câu hỏi còn lại trong `docs/ai/streams/S6.md`, `S7.md`, `S3.md`.
- [ ] Đính: nhà cung cấp AI và khóa trong `.env` (trước giờ 64); điện thoại Android có Expo Go; cho phép push; cho gộp nhánh PM.
