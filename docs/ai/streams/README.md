# File giao việc của từng luồng

Mỗi file `S#.md` có hai phần:
- **Nhiệm vụ:** do Claude (S0) viết, là đề bài của luồng. Agent không sửa phần này.
- **Trạng thái:** agent của luồng cập nhật sau mỗi lát: đã làm gì, commit nào, lệnh test và kết quả thật, còn gì, cần gì từ luồng khác.

Lệnh giao việc cho một agent (Codex, Gemini, Claude) chỉ cần:

> Bạn là agent của luồng S#. Làm việc trong thư mục `D:\IT\JOB\app\tutor-wt\S#`. Đọc `AGENTS.md`, `docs/ai/PLAN-100H.md`, `docs/ai/DECISIONS.md` và `docs/ai/streams/S#.md`, rồi làm lần lượt các việc trong mục Nhiệm vụ. Không push. Sau mỗi lát, commit và cập nhật mục Trạng thái.
