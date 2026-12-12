# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-100H.md](PLAN-100H.md).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

| Luồng | Agent | Nhánh | Worktree | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| S0 | Claude | `chore/fork-baseline` → `dev` | `D:\IT\JOB\app\tutor` | đang làm | Gộp #357, TB-352, #359, #360; tài liệu điều phối |
| S1 | Claude | `feature/S1-materials-source` | `tutor-wt\S1` | chờ | Sau W0 |
| S2 | Claude | `feature/S2-planning-ai` | `tutor-wt\S2` | chờ | Phần AI chờ chọn nhà cung cấp |
| S3 | Codex | `feature/S3-classes` | `tutor-wt\S3` | chờ | |
| S4 | Codex | `feature/S4-learning` | `tutor-wt\S4` | chờ | |
| S5 | Codex | `feature/S5-privacy` | `tutor-wt\S5` | chờ | Bắt đầu khi S3 xong hoặc khi còn hạn mức |
| S6 | Gemini | `feature/S6-mobile` | `tutor-wt\S6` | chờ | |
| S7 | Gemini | `feature/S7-web-admin` | `tutor-wt\S7` | chờ | |

## Việc của S0 đang chờ
- [ ] Chạy test nền trên `chore/fork-baseline` (backend cần Docker, frontend cần `npm ci`, worker cần `uv`)
- [ ] Gộp `chore/fork-baseline` vào `dev`, push lên `origin` khi Đính cho phép
- [ ] Tạo worktree cho S1–S7
- [ ] Đính chọn nhà cung cấp AI và đặt khóa vào `.env` (không commit)
