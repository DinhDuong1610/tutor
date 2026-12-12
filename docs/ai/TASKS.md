# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-R0.md](PLAN-R0.md) (mục 5 và 10.6, phạm vi B, FK-14).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

Cập nhật 13/12/2026: **tạm dừng chờ hồi token** (Đính). Không lượt nào đang chạy; mọi nhánh đã gộp vào `dev` và đồng bộ.

| Luồng | Agent | Khe | Đã gộp | Lát tiếp theo |
|---|---|---|---|---|
| S0 | Claude Manager | — | W0 xong | Xem "Việc của S0" |
| PM | Claude PM | — | chưa (nhánh `claude/pm-acceptance-50f51e`, D01–D12 theo FK-14, `eb4084d`) | Chờ Đính cho gộp |
| S1 | Codex | C | S1-1 phần TX15, worker `lowTextPages`, `planDraft` | Hoàn tất TX07 bằng `ClassAccess.lockClass` (đã có, `2d6073f`) → S1-2 |
| S2 | Codex | C | — | Sau S1-3 (S2-1, S2-2) |
| S3 | Codex | B | S3-1, S3-2 (TX19–TX20, UC04, K13) | S5-1. Còn nợ: `limit/cursor` cho `listClassGoals` (hợp đồng, S0); cổng đọc mục tiêu hiệu lực cho S2 |
| S4 | Codex | A | S4-1, S4-2 | Phát `lesson-log.withdrawn.materials` (DECISIONS, câu hỏi S4); phát lại kết quả cũ cho bản chiếu K13 → S8-1 seed |
| S5 | Codex | B | — | S5-1 sau S3 |
| S6 | Gemini | S6a | GS06, GS07, CL03, CL01 kết thúc lớp/mục tiêu, CL04 + lối vào CL02 | CL05 → GS08 → GS09 |
| S7 | Gemini | 2 | AD06, AD07 (bản đủ), AD10, AD05 | Proxy bản gốc chỉ PDF và text (DECISIONS, câu hỏi S7) → AD08, AD09, AD02 |

## Việc của S0 khi làm tiếp
- [ ] Giao lượt tiếp theo cho cả 5 khe theo cột "Lát tiếp theo".
- [ ] Hợp đồng: `listClassGoals` thêm `limit/cursor`; khi S4 phát lại kết quả cũ thì đưa `Session.resultState` thành bắt buộc.
- [ ] W0-8: `notification-codes.md`.
- [ ] Đọc câu hỏi còn lại trong `docs/ai/streams/S6.md`, `S7.md`, `S3.md`.
- [ ] Đính: nhà cung cấp AI và khóa trong `.env` (trước giờ 64); điện thoại Android có Expo Go; cho phép push; cho gộp nhánh PM.
