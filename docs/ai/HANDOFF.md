# Bàn giao chung

Cập nhật: 13/12/2026, Claude (S0).

## Đã làm
- Kế hoạch [PLAN-R0.md](PLAN-R0.md) qua 3 vòng rà, Đính duyệt phương án B (FK-14: cắt P1). Vòng 4 rà riêng hợp đồng: các quyết định ghi ở DECISIONS, mục "S0 vòng 4".
- Hợp đồng: public 150 thao tác, nội bộ 8 (`e66ab52`). Backend trả `accountId`, capability quản trị, `Session.makeupForId`. `resultState` chưa bắt buộc tới khi S3 làm bản chiếu.
- `/internal/v1` có chain riêng (token băm SHA-256, `TB_INTERNAL_TOKEN_HASHES`); CORS cho Expo web; bản web của lưu phiên và chọn tệp; cổng `SupportOriginals`, `RevocationImpact`; `scripts/demo/up.ps1`, `down.ps1` (`f6d334c`).
- `dev` = `chore/fork-baseline` + S3, S6, S7, S1 (S4 đã có trong nền). Đã sửa khi gộp: web gửi `audience` trên tin nhắn hỗ trợ; assertion AT04 tách buổi gốc và buổi học bù (theo ghi chú S3).

## Kết quả kiểm (13/12/2026)
- Nhánh nền `f6d334c`: backend 1084/1084.
- `dev` sau gộp: frontend lint, typecheck đạt; api-client 3, shared 22, mobile 695, web 183. Worker: ruff, mypy đạt, pytest 60/60. Backend: xem lượt cổng kiểm mới nhất trong `..\tutor-runs\dev-gate-backend2.log`.
- Expo web: màn đăng nhập hiện đúng, gọi được API từ trình duyệt.

## Còn lại
Xem "Việc của S0 đang chờ" trong [TASKS.md](TASKS.md).

## Vướng
- Chưa có nhà cung cấp AI và khóa.
- Nhánh PM chưa gộp vào nền (chờ Đính cho phép gộp nhánh của phiên PM).

## Lệnh
```powershell
powershell -File scripts\demo\up.ps1      # DB, backend :8080, web :3000, Expo web :8081
powershell -File scripts\demo\down.ps1
$env:TEMP='C:\gtmp'; $env:TMP='C:\gtmp'; backend\gradlew.bat -p backend test
npm ci; npm run lint; npm run typecheck; npm test
cd ai-worker; $env:UV_SYSTEM_CERTS=1; uv sync --locked; uv run pytest
```
