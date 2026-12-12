# Bảng việc

Chỉ Claude (S0) sửa file này khi tích hợp. Agent của luồng ghi trạng thái chi tiết vào `docs/ai/streams/<luồng>.md`. Kế hoạch ở [PLAN-100H.md](PLAN-100H.md).

Trạng thái: `chờ` · `đang làm` · `chờ gộp` · `đã gộp` · `vướng`.

| Luồng | Agent | Nhánh | Worktree | Trạng thái | Ghi chú |
|---|---|---|---|---|---|
| S0 | Claude Manager | `chore/fork-baseline` → `dev` | `D:\IT\JOB\app\tutor` | đang làm | Nền, tài liệu điều phối, `scripts/ai/dispatch.ps1` |
| PM | Claude PM | `pm-acceptance` (worktree của phiên PM) | do app tạo | đang làm | Soạn tiêu chí nghiệm thu D1–D12 |
| S1 | Codex | `feature/S1-materials-source` | `tutor-wt\S1` | đang làm | Lát 1: sửa ý rà #357, TX07 |
| S2 | Codex | `feature/S2-planning-ai` | `tutor-wt\S2` | chờ | Sau S1; phần AI chờ chọn nhà cung cấp |
| S3 | Codex | `feature/S3-classes` | `tutor-wt\S3` | đang làm | Lát 1: TX17–TX18 đổi lịch |
| S4 | Codex | `feature/S4-learning` | `tutor-wt\S4` | đang làm | Lát 1: TX21–TX23 nhật ký buổi |
| S5 | Codex | `feature/S5-privacy` | `tutor-wt\S5` | chờ | Khi một luồng Codex xong |
| S6 | Gemini | `feature/S6-mobile` | `tutor-wt\S6` | vướng | Gemini CLI chưa đăng nhập; chờ link Figma |
| S7 | Gemini | `feature/S7-web-admin` | `tutor-wt\S7` | vướng | Gemini CLI chưa đăng nhập |

## Việc của S0 đang chờ
- [ ] Chạy test nền trên `chore/fork-baseline` (backend cần Docker, frontend cần `npm ci`, worker cần `uv`)
- [ ] Gộp `chore/fork-baseline` vào `dev`, push lên `origin` khi Đính cho phép
- [ ] Tạo worktree cho S1–S7
- [ ] Đính chọn nhà cung cấp AI và đặt khóa vào `.env` (không commit)
