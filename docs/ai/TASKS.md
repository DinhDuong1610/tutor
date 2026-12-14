# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-R0.md](PLAN-R0.md) (mục 5 và 10.6, phạm vi B, FK-14).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

Cập nhật 13/12/2026: **tạm dừng chờ hồi token** (Đính). Không lượt nào đang chạy; mọi nhánh đã gộp vào `dev` và đồng bộ.

| Luồng | Agent | Khe | Đã gộp | Lát tiếp theo |
|---|---|---|---|---|
| S0 | Claude Manager | — | W0 xong | Xem "Việc của S0" |
| PM | Claude PM | — | chưa (nhánh `claude/pm-acceptance-50f51e`, D01–D12 theo FK-14, `eb4084d`) | Chờ Đính cho gộp |
| S1 | Codex | C | S1-1..S1-3, SourceOwners, `find`/`title`, `usable` | Rảnh |
| S2 | Gemini | C | S2-1..S2-3 | S2-4 (danh sách bản soạn) bị dừng vì RAM, chờ chạy lại |
| S3 | Codex | B | S3-1, S3-2, AccountClasses, ClassGoals.effective | Rảnh |
| S4 | Codex | A | S4-1..S4-4 (tiến trình, chỉ số AUDIT), seed, smoke | Rảnh |
| S5 | Codex | B | S5-1..S5-6 (hỗ trợ, hold FK-15, retry, audit) | Chờ Đính về scope STUDENT |
| S6 | Codex (thay Gemini) | S6a/S6b | U1a, U2b gộp; U2a commit PH02–PH09, GS05; 39 file AUTH/COM/PH10 chưa commit | Bị dừng vì RAM, chờ Đính cho chạy lại |
| S7 | Gemini | 2 | Web admin R0, hold FK-15, S7-6 (WEB01–02, AD02–AD10 theo đặc tả, 288/288) | Nghiệm thu AD trên :3001 ở U3 |

## Việc của S0 khi làm tiếp
- [ ] Giao lượt tiếp theo cho cả 5 khe theo cột "Lát tiếp theo".
- [ ] Hợp đồng: `listClassGoals` thêm `limit/cursor`; khi S4 phát lại kết quả cũ thì đưa `Session.resultState` thành bắt buộc.
- [ ] W0-8: `notification-codes.md`.
- [ ] Đọc câu hỏi còn lại trong `docs/ai/streams/S6.md`, `S7.md`, `S3.md`.
- [ ] Đính: nhà cung cấp AI và khóa trong `.env` (trước giờ 64); điện thoại Android có Expo Go; cho phép push; cho gộp nhánh PM.
