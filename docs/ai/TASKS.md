# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-R0.md](PLAN-R0.md) (mục 5 và 10.6, phạm vi B, FK-14).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

Cập nhật 13/12/2026: **tạm dừng chờ hồi token** (Đính). Không lượt nào đang chạy; mọi nhánh đã gộp vào `dev` và đồng bộ.

| Luồng | Agent | Khe | Đã gộp | Lát tiếp theo |
|---|---|---|---|---|
| S0 | Claude Manager | — | W0 xong | Xem "Việc của S0" |
| PM | Claude PM | — | chưa (nhánh `claude/pm-acceptance-50f51e`, D01–D12 theo FK-14, `eb4084d`) | Chờ Đính cho gộp |
| S1 | Codex | C | S1-1..S1-3, SourceOwners, `find`/`title`, `usable` | Rảnh |
| S2 | Codex | C | S2-1, S2-2, S2-3 dở (GET plan-version 409, 2 file chưa commit) | Giao lại S2-3 khi đủ RAM |
| S3 | Codex | B | S3-1, S3-2, AccountClasses, ClassGoals.effective | Rảnh |
| S4 | Codex | A | S4-1..S4-4 (tiến trình, chỉ số AUDIT), seed, smoke | Rảnh |
| S5 | Codex | B | S5-1..S5-6 (hỗ trợ, hold FK-15, retry, audit) | Chờ Đính về scope STUDENT |
| S6 | Codex (thay Gemini) | S6a/S6b | U1a, U2b gộp `dev` (935/935); U2a: PH01+COM01 commit, đang làm PH02 trở đi | Chờ U2a xong rồi gộp |
| S7 | Gemini | 2 | Web admin R0, nút giải phóng hold | Nghiệm thu AD02–AD10 trên :3001 sau U2 |

## Việc của S0 khi làm tiếp
- [ ] Giao lượt tiếp theo cho cả 5 khe theo cột "Lát tiếp theo".
- [ ] Hợp đồng: `listClassGoals` thêm `limit/cursor`; khi S4 phát lại kết quả cũ thì đưa `Session.resultState` thành bắt buộc.
- [ ] W0-8: `notification-codes.md`.
- [ ] Đọc câu hỏi còn lại trong `docs/ai/streams/S6.md`, `S7.md`, `S3.md`.
- [ ] Đính: nhà cung cấp AI và khóa trong `.env` (trước giờ 64); điện thoại Android có Expo Go; cho phép push; cho gộp nhánh PM.
