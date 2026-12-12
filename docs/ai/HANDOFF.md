# Bàn giao chung

Cập nhật: 12/12/2026, Claude (S0).

## Đã làm
- Sao chép dự án từ `D:\IT\JOB\app\tutor_bridge` sang `D:\IT\JOB\app\tutor` (không gồm `node_modules`).
- Đổi remote: `origin` = `DinhDuong1610/tutor`, `upstream` = repo nhóm cũ (chặn push).
- Xóa log crash JVM ở thư mục gốc; cho git bỏ qua `.review/` (bản sao review cũ, chưa xóa).
- Nhánh `chore/fork-baseline` từ `upstream/dev` (`e300b94`), gộp #357, TB-352, #359, #360, không xung đột.
- Viết `docs/ai/`: DECISIONS, PLAN-100H, TASKS, file giao việc `streams/S1`–`S7`; thêm `GEMINI.md`; cập nhật `AGENTS.md` cho làm một mình nhiều agent.

## Còn lại
Xem mục "Việc của S0 đang chờ" trong [TASKS.md](TASKS.md).

## Vướng
- Docker Desktop vừa được bật; test backend cần Docker chạy.
- Chưa chọn nhà cung cấp AI.

## Lệnh
```powershell
docker compose --env-file .env -f infra/compose.yaml up -d --wait
cd backend; ./gradlew.bat test
npm ci; npm run lint; npm run typecheck; npm test
cd ai-worker; $env:UV_SYSTEM_CERTS=1; uv sync --locked; uv run pytest
```
