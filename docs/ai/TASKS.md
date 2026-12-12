# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-R0.md](PLAN-R0.md) (mục 10.6 là thứ tự lát theo phạm vi B, FK-14).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

| Luồng | Agent | Nhánh | Worktree | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| S0 | Claude Manager | `chore/fork-baseline`, `dev` | `D:\IT\JOB\app\tutor` | đang làm | W0 xong phần code (hợp đồng vòng 4, chain nội bộ, CORS, Expo web, script demo); đang gộp W0 vào `dev` |
| PM | Claude PM | `claude/pm-acceptance-50f51e` | do app tạo | chờ gộp | D01–D12 theo FK-14, rà vòng 4 (`6bec65d`, `eb4084d`); chưa gộp vào nhánh nền |
| S1 | Codex | `feature/S1-materials-source` | `tutor-wt\S1` | đã gộp | Sửa heartbeat 401, kiểm upload; tiếp: S1-1 TX07 (dùng ClassAccess), cài `SupportOriginals`, worker gửi `lowTextPages` |
| S2 | Codex | `feature/S2-planning-ai` | `tutor-wt\S2` | chờ | Lane C sau S1; migration `context_logs` (V27–V29), cài `RevocationImpact` |
| S3 | Codex | `feature/S3-classes` | `tutor-wt\S3` | đã gộp | TX17–TX18 xong; tiếp: S3-1 bản chiếu `resultState` (K13) |
| S4 | Codex | `feature/S4-learning` | `tutor-wt\S4` | đã gộp | TX21–TX23 nhật ký buổi |
| S5 | Codex | `feature/S5-privacy` | `tutor-wt\S5` | chờ | Lane B; AD05 controller ở `privacy`, migration V40–V44 |
| S6 | Gemini | `feature/S6-mobile` | `tutor-wt\S6` | đã gộp | GS06, GS07, tab học liệu; tiếp lane S6a |
| S7 | Gemini | `feature/S7-web-admin` | `tutor-wt\S7` | đã gộp | AD06, AD07, 18 đặc tả W0-9 (chờ Manager duyệt) |

## Việc của S0 đang chờ
- [ ] Cổng kiểm `dev` (backend toàn bộ) rồi đồng bộ mọi worktree về `dev`
- [ ] Rà và duyệt 18 đặc tả W0-9 (`docs/design/ui/screens/`), trả lời câu hỏi S7
- [ ] W0-8: `notification-codes.md`
- [ ] Giao W1 theo PLAN-R0 mục 10.6
- [ ] Đính: chọn nhà cung cấp AI và đặt khóa vào `.env` (trước giờ 64); điện thoại Android có Expo Go; cho phép push lên `origin`
