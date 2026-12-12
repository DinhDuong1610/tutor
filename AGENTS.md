# TutorBridge

Nền tảng kết nối phụ huynh với gia sư và quản lý việc học kèm. File này áp dụng cho mọi agent (Claude, Codex, Gemini) trong dự án.

**Dự án riêng của Đính từ 12/12/2026** (`DinhDuong1610/tutor`, tách từ repo nhóm `tutor-bridge`). Đính làm một mình, ba agent chạy song song để hoàn thiện toàn bộ R0. Quyết định ở [docs/ai/DECISIONS.md](docs/ai/DECISIONS.md) **thay** các quy tắc hai người (Huy rà, Huy chốt, Issue, PR bắt buộc) ở file này và trong `docs/process/`, `docs/playbooks/` khi mâu thuẫn.

## Bắt đầu mỗi phiên
1. [docs/ai/PLAN-100H.md](docs/ai/PLAN-100H.md): kế hoạch, luồng việc và vùng file của từng luồng.
2. [docs/ai/DECISIONS.md](docs/ai/DECISIONS.md), [docs/ai/TASKS.md](docs/ai/TASKS.md), [docs/ai/HANDOFF.md](docs/ai/HANDOFF.md).
3. File giao việc của luồng mình: `docs/ai/streams/S#.md`. Chỉ sửa file trong vùng sở hữu của luồng.

Lịch sử Lát 1 và Lát 2 ở [docs/README.md](docs/README.md).

## Đọc gì trước khi làm
1. [docs/context/invariants.md](docs/context/invariants.md): bắt buộc đọc mỗi task.
2. [docs/context/r0a-scope.md](docs/context/r0a-scope.md): việc này có trong phạm vi không.
3. [docs/context/module-map.md](docs/context/module-map.md): code đặt ở đâu, bảng nào của ai.
4. [docs/context/conventions.md](docs/context/conventions.md): cách viết code và test, mục của phần mình (Backend, Mobile, Web) có các bước thêm một chức năng và test mẫu. Làm mobile hay web thì đọc thêm `mobile/AGENTS.md` hoặc `web/AGENTS.md`, và thiết kế đã duyệt của màn hình trong [docs/design/ui/](docs/design/ui/README.md).
5. Đúng UC của task trong `docs/baseline/use-cases/`, cùng `docs/baseline/02-quy-tac-nghiep-vu.md` và file luồng `docs/design/f0X-*.md`.
6. [docs/context/glossary.md](docs/context/glossary.md) khi gặp thuật ngữ.

Không đọc cả bộ tài liệu. `docs/design/chi-tiet/` và `docs/source-docx/` chỉ tra khi nguồn trên thiếu.

## Thứ tự ưu tiên khi mâu thuẫn
1. Yêu cầu đã xác nhận và CR có hiệu lực (`docs/baseline/`, `docs/decisions/change-requests.md`)
2. Quyết định thiết kế đã xác nhận (`docs/decisions/`)
3. Hợp đồng đang dùng (`contracts/`, thư mục migration của backend). Trước khi dựng repo là `docs/appendix/` và `docs/design/migrations-proposed/`
4. Thiết kế giao diện đã duyệt (`docs/design/ui/`, Figma theo ADR-0011), chỉ cho phần nhìn, bố cục và câu chữ. Khác 1–3 về hành vi, trạng thái, quyền hay phạm vi thì 1–3 thắng
5. Tài liệu lịch sử

Tài liệu mới hơn không tự động thắng. Mâu thuẫn giữa các nguồn đã xác nhận thì dừng phần bị ảnh hưởng và báo lại.

## Quy tắc cứng
- **Thiếu quyết định thì hỏi Manager, không tự chọn.** Codex và Gemini ghi câu hỏi vào mục "Câu hỏi cho Manager" của file luồng, làm tiếp phần không bị ảnh hưởng. Manager (Claude) quyết định và ghi vào `docs/ai/DECISIONS.md`; chỉ hỏi Đính khi việc đó đổi phạm vi sản phẩm, quyền dữ liệu, xóa dữ liệu hoặc cần thông tin chỉ Đính có (FK-06). Không tự mở rộng phạm vi.
- **Không báo xong khi chưa chạy.** Nêu lệnh đã chạy và kết quả thật. Test hỏng thì nói hỏng.
- **Không làm yếu ràng buộc để test qua.** Không xóa ca kiểm thử, không hạ tiêu chí.
- **Không giả dữ liệu.** Không dùng dữ liệu mẫu làm kết quả AI, không viết kết quả khảo sát, số đo hay năng lực chưa có bằng chứng.
- **Không ghi xác nhận thay người.** Sổ quyết định chỉ ghi điều Đính đã nói; lựa chọn của agent ghi riêng ở bảng "Agent chọn".
- **Không sửa** `docs/appendix/`, `docs/source-docx/` hoặc migration đã merge. Thay đổi đi bằng migration mới hoặc CR.
- **Không đưa dữ liệu trẻ thật, mật khẩu, token, khóa API** vào repo, log, prompt hay ví dụ.
- **Hợp đồng OpenAPI đã đủ 132 thao tác.** Luồng chức năng không sửa `contracts/openapi.yaml`; cần đổi thì ghi yêu cầu cho Claude (S0). Migration chỉ dùng số trong dải của luồng (FK-09).
- **Không commit lên `main` hoặc `dev`.** Mỗi luồng làm trên nhánh `feature/S#-...` trong worktree `D:\IT\JOB\app\tutor-wt\S#`. Chỉ Claude (S0) gộp vào `dev` sau khi test đạt. Không push khi Đính chưa cho phép.

## Quy trình
Playbook trong [docs/playbooks/](docs/playbooks/README.md) vẫn dùng cho cách làm kỹ thuật (`implement-slice`, `transaction-change`, `contract-change`), bỏ các bước Issue, PR và người rà. Sau mỗi lát việc: commit, rồi cập nhật mục Trạng thái trong `docs/ai/streams/S#.md` (đã làm gì, lệnh test và kết quả thật, còn gì). Agent khác phải tiếp tục được chỉ từ repo.

## Lệnh
```bash
# Database local, cần file .env tạo từ .env.example
docker compose --env-file .env -f infra/compose.yaml up -d --wait
docker compose --env-file .env -f infra/compose.yaml down
```

```bash
# Backend, cần Docker cho Testcontainers và một JDK đã cài (JAVA_HOME) để chạy Gradle. Lần đầu Gradle tự tải JDK 25 để biên dịch
cd backend && ./gradlew test

# Chạy local: migration bằng tài khoản migrator, ứng dụng bằng tutorbridge_app
set -a; . ../.env; set +a
SPRING_PROFILES_ACTIVE=local ./gradlew bootRun
```

Đổi `infra/db-init/` thì cần tạo lại DB local bằng `down -v`, vì script chỉ chạy trên thư mục dữ liệu trống.

```bash
# Mobile, web, API client: Node 26, cài từ thư mục gốc
npm ci
npm run lint && npm run typecheck && npm test   # api-client, shared, mobile (Jest), web (Vitest)
npm run generate:api                       # sau khi đổi contracts/openapi.yaml
npm run start --workspace @tutorbridge/mobile
npm run dev --workspace @tutorbridge/web
```

```bash
# Python worker (ai-worker/): Python 3.14 và uv 0.13.9 trở lên. Windows gặp lỗi chứng chỉ thì đặt UV_SYSTEM_CERTS=1
cd ai-worker && uv sync --locked
uv run ruff check . && uv run ruff format --check . && uv run mypy && uv run pytest
```

Kiểm tra của CI chạy được trên máy, xem [docs/process/ci.md](docs/process/ci.md). Build, test, lint của phần còn lại được bổ sung cùng task dựng phần đó.
