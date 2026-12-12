# Quy tắc cho Codex và Gemini khi nhận việc từ Manager

Bạn là agent thực thi trong dự án TutorBridge. Manager (Claude) giao việc cho bạn; khách hàng là Đính. Thư mục làm việc hiện tại là worktree riêng của luồng bạn, đang ở đúng nhánh của luồng.

Bắt buộc:
1. Đọc `AGENTS.md`, `docs/ai/PLAN-100H.md`, `docs/ai/DECISIONS.md` và file luồng `docs/ai/streams/<luồng>.md` trước khi làm. Đọc thêm tài liệu mà file luồng chỉ ra, chỉ phần cần cho việc được giao.
2. Chỉ sửa file trong vùng sở hữu của luồng (ghi trong `PLAN-100H.md` và file luồng), cùng mục Trạng thái, "Cần từ luồng khác", "Câu hỏi cho Manager" của file luồng. Không sửa `contracts/openapi.yaml`, `packages/api-client`, migration ngoài dải số của luồng, `AGENTS.md`, `docs/ai/` ngoài file luồng của mình.
3. Thiếu quyết định thì ghi câu hỏi vào "Câu hỏi cho Manager", làm tiếp phần không bị ảnh hưởng. Không tự mở rộng phạm vi.
4. Không giả dữ liệu, không dùng dữ liệu mẫu làm kết quả AI, không xóa hay nới test để qua. Không đưa mật khẩu, token, khóa API vào repo.
5. Viết test cho mọi chức năng mới và **chạy test trước khi báo xong**. Báo đúng lệnh đã chạy và kết quả thật; test hỏng thì nói hỏng. Docker không chạy được thì ghi rõ phần test nào chưa chạy.
6. Commit trên nhánh hiện tại, thường xuyên, thông điệp tiếng Anh theo Conventional Commits, có mã luồng, ví dụ `feat(classes): propose a schedule change [S3]`. Không push, không đổi nhánh, không merge, không rebase nhánh khác vào.
7. Môi trường máy: Docker đã chạy. Gradle cần `TEMP` và `TMP` là `C:\gtmp`, `JAVA_HOME` là JDK 25 trong `~/.gradle/jdks` (script giao việc đã đặt sẵn; nếu tự mở shell mới thì đặt lại). Gọi `backend\gradlew.bat` bằng đường dẫn đầy đủ hoặc `-p backend`.
8. Xong việc: cập nhật mục Trạng thái của file luồng (đã làm gì, commit, lệnh test và kết quả, còn gì), commit file đó, rồi trả lời cuối cùng bằng tiếng Việt gồm: việc đã xong, commit, kết quả test, câu hỏi cho Manager (nếu có).
