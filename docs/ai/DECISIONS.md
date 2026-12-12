# Quyết định của dự án riêng (fork)

Áp dụng từ 12/12/2026, khi Đính tách TutorBridge thành dự án riêng `DinhDuong1610/tutor` để hoàn thiện đồ án chuyên ngành. Các quyết định dưới đây **thay** những quy tắc hai người trong `AGENTS.md`, `docs/process/` và `docs/playbooks/` khi mâu thuẫn. Các quyết định nghiệp vụ cũ trong `docs/decisions/` vẫn giữ nguyên.

| Mã | Quyết định | Người chốt | Ngày |
|---|---|---|---|
| FK-01 | Đính làm một mình. Không còn bước Huy rà hay Huy xác nhận; mọi chỗ ghi "Huy chốt", "Huy duyệt" chuyển cho Đính. | Đính | 12/12/2026 |
| FK-02 | Phạm vi: toàn bộ R0 (UC01–UC16, P0 và P1, 52 màn hình), gồm backend, giao diện và AI thật. | Đính | 12/12/2026 |
| FK-03 | Ưu tiên phủ rộng: mỗi UC có luồng chính chạy được từ đầu đến cuối, kiểm quyền và lỗi chính. Ca biên hiếm để sau. Vẫn giữ: không giả dữ liệu, không làm yếu test, không đọc/ghi ngoài quyền. | Đính | 12/12/2026 |
| FK-04 | AI gọi nhà cung cấp thật qua lớp adapter trong `ai-worker/`; nhà cung cấp chọn sau. Khi chưa có khóa API, hệ thống trả trạng thái "AI tạm không dùng được" đúng sự thật, không trả kết quả giả. | Đính | 12/12/2026 |
| FK-05 | **Phân vai (thay bản 12/12):** Đính là khách hàng: đưa yêu cầu, trả lời câu hỏi, nhận sản phẩm. Claude (Opus 5.5, medium) đóng hai vai: **Manager/BA** (phân tích, lập kế hoạch, giao việc cho Codex và Gemini, rà chất lượng, quyết định ngay khi nhận kết quả, gộp vào `dev`) và **PM** (nghiệm thu sản phẩm theo UC và AT). **Codex** làm backend và AI, viết test và chạy test trước khi giao. **Gemini** làm frontend web và mobile thật chỉn chu theo Figma, kiêm viết test frontend. Ba bên làm song song. | Đính | 13/12/2026 |
| FK-06 | Codex và Gemini gặp chỗ thiếu quyết định thì ghi câu hỏi vào mục "Câu hỏi cho Manager" trong file luồng rồi làm tiếp phần không bị ảnh hưởng. Manager quyết định ngay và ghi vào bảng "Manager chọn" bên dưới. Manager chỉ hỏi Đính khi việc đó đổi phạm vi sản phẩm, quyền dữ liệu, xóa dữ liệu, hoặc cần thông tin chỉ Đính có. | Đính | 13/12/2026 |
| FK-12 | Manager tự giao việc và chạy Codex, Gemini ở chế độ tự động toàn quyền trong worktree của luồng (`codex exec --dangerously-bypass-approvals-and-sandbox`, `gemini --yolo`), không hỏi Đính cấp quyền cho từng việc. Codex và Gemini không push, không sửa ngoài worktree. | Đính | 13/12/2026 |
| FK-13 | Gemini chạy trong app Antigravity của Đính (không qua Gemini CLI). Manager gửi việc bằng `agentapi new-conversation` của language server Antigravity (`scripts/ai/dispatch.ps1 -Agent antigravity`, model mặc định `pro`); agent ghi báo cáo cuối vào `D:\IT\JOB\app\tutor-runs\<lần chạy>.done.md`, script chờ file đó. Hội thoại hiện trong Antigravity để Đính theo dõi. Antigravity phải đang mở. | Đính | 13/12/2026 |
| FK-14 | **Thay FK-02 về phạm vi:** giữ khung 100 giờ, cắt P1 (cách B ở mục 10.5 của [PLAN-R0](PLAN-R0.md)). Ngoài phạm vi lần này: UC12 bài tập (D07, phần bài tập của D08, CL07, CL08), UC02 lời mời và trang học sinh (D11, HS01, AUTH07, PH02 phần P1), điểm S ngữ nghĩa của UC05. Báo cáo ghi rõ đây là bản P0, theo mục 11.1 không gọi là R0 đầy đủ. Kế hoạch PLAN-R0 v3 được duyệt kèm cách B. | Đính | 13/12/2026 |
| FK-07 | Không dùng GitHub Issue. Mã việc là mã luồng `S1`–`S7` trong [TASKS.md](TASKS.md); commit ghi `[S3]` thay cho `[TB-xx]`. | Đính | 12/12/2026 |
| FK-08 | Mỗi luồng làm trên nhánh và worktree riêng. Chỉ Claude (vai trò tích hợp) gộp vào `dev` sau khi test của phần đó đạt. Push lên `origin` (repo riêng) do Đính cho phép. | Đính | 12/12/2026 |
| FK-09 | Số migration cấp theo dải: V25–V29 `materials`, V30–V34 `classes`, V35–V39 `learning`, V40–V44 `privacy` và `identity`, V45+ chỉ Claude cấp. Bảng đã có đủ từ V1–V6, nên migration mới chủ yếu là cột và chỉ mục. | Đính | 12/12/2026 |
| FK-10 | Remote: `origin` = `DinhDuong1610/tutor`; `upstream` = repo nhóm cũ, đã chặn push. | Đính | 12/12/2026 |
| FK-11 | Gộp vào nền: #357 (vòng claim của worker, còn 1 ý rà phải sửa), TB-352 (hợp đồng đánh dấu đoạn nguồn, V24), #359 (cảnh báo trang PDF ít chữ), #360 (tài liệu). | Đính | 12/12/2026 |

## Manager chọn (Đính xem lại sau)
Ghi mỗi quyết định một dòng: ngày, luồng, nội dung, căn cứ tài liệu.

| Ngày | Luồng | Lựa chọn | Căn cứ |
|---|---|---|---|
| 13/12/2026 | PM Q1 | AD08 Cấu hình AI và hạn mức nghiệm thu trong D04: bật AI chỉ sau khi có cấu hình và trần chi đã duyệt. Giao S7 làm AD08, S2 làm phần backend. | UC11, `docs/design/12-ai-chi-phi-migration-phuc-hoi.md` |
| 13/12/2026 | PM Q2 | Đổi mục tiêu lớp (UC04 bước 5, AC-UC04-04) nghiệm thu trong D05. Sửa PLAN: D02 không gồm phần này. | UC04, S3 |
| 13/12/2026 | PM Q3 | Khi chưa có khóa AI, D04 và điểm S của D02 chỉ được kết luận "Đạt phần đã chạy" (nhánh AI tắt), không được ghi "Đạt". Khi có khóa phải nghiệm thu lại nhánh AI thật. | FK-04, AT08 |
| 13/12/2026 | PM Q4 | AT14, AT16, AT19 và AC-UC15-04 chạy ở W3 trên máy local nếu kịp; không kịp thì báo cáo ghi "chưa nghiệm thu" kèm lý do, không ước lượng số. | AGENTS.md "Không giả dữ liệu", mục 11.2 |
| 13/12/2026 | PM Q6 | Dữ liệu demo: Codex làm script seed theo bảng vai trong `docs/ai/acceptance/README.md`, chỉ dữ liệu giả có nhãn, chạy được lặp lại; giao sau lát đầu của S3. | README nghiệm thu |
| 13/12/2026 | S4 | API lớp cho mô-đun khác: S4 thêm **file mới** `classes/api/ClassAccess` (tên gợi ý) cùng cài đặt trong `classes/internal`: kiểm thành viên lớp theo vai trò, đọc thông tin lớp và buổi (classId, studentId, tutorId, trạng thái lớp, giờ dự kiến, trạng thái lịch, revision), khóa lớp rồi buổi trong giao dịch của bên gọi. Không sửa file đã có của `classes` (S3 đang làm). S1, S2 dùng lại API này sau khi gộp, không tự viết bản riêng. Ghi vào `module-map` khi gộp. | `docs/context/module-map.md` |
| 13/12/2026 | S4 | `createLessonLogDraft`: buổi chưa có nhật ký thì `If-None-Match: *` (`WritePrecondition`); đã có thì `If-Match` bằng ETag của head hiện hành từ `getCurrentLessonLog`. ETag của bản nháp là revision của chính bản nháp, dùng cho `updateLessonLogDraft`. | `docs/context/conventions.md` dòng 15, 35; INV-23 |
| 13/12/2026 | S0 | Môi trường: Gradle trên máy này cần `TEMP`, `TMP` là thư mục ngắn (`C:\gtmp`); `TEMP` mặc định dạng 8.3 làm JDK 25 lỗi "Unable to establish loopback connection". `dispatch.ps1` tự đặt cho agent. | Kiểm trên S4, 13/12/2026 |
| 13/12/2026 | S6, S7 | Đính gửi Figma `uuEo9SH3LxWcFbbHHFFBgl` (trang `87:2`): mọi màn mobile mới theo hệ "Xưởng hình giấy" (component `87:7`). Section web v2 `92:702` trống, nên web quản trị giữ v1. Ảnh bảng component lưu ở `docs/design/ui/figma/`. | Tin nhắn của Đính 13/12/2026; `docs/design/ui/07-figma.md` |
| 13/12/2026 | PM Q7 | "Người phân tích" của UC13 dùng tài khoản quản trị có phân công vai trò đánh giá; AD02 và `getEvaluationMetrics` chỉ trả số tổng hợp, không dữ liệu định danh. Không thêm vai mới. | UC13, `docs/baseline/03-ma-tran-quyen.md` |
