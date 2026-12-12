# Quyết định của dự án riêng (fork)

Áp dụng từ 12/12/2026, khi Đính tách TutorBridge thành dự án riêng `DinhDuong1610/tutor` để hoàn thiện đồ án chuyên ngành. Các quyết định dưới đây **thay** những quy tắc hai người trong `AGENTS.md`, `docs/process/` và `docs/playbooks/` khi mâu thuẫn. Các quyết định nghiệp vụ cũ trong `docs/decisions/` vẫn giữ nguyên.

| Mã | Quyết định | Người chốt | Ngày |
|---|---|---|---|
| FK-01 | Đính làm một mình. Không còn bước Huy rà hay Huy xác nhận; mọi chỗ ghi "Huy chốt", "Huy duyệt" chuyển cho Đính. | Đính | 12/12/2026 |
| FK-02 | Phạm vi: toàn bộ R0 (UC01–UC16, P0 và P1, 52 màn hình), gồm backend, giao diện và AI thật. | Đính | 12/12/2026 |
| FK-03 | Ưu tiên phủ rộng: mỗi UC có luồng chính chạy được từ đầu đến cuối, kiểm quyền và lỗi chính. Ca biên hiếm để sau. Vẫn giữ: không giả dữ liệu, không làm yếu test, không đọc/ghi ngoài quyền. | Đính | 12/12/2026 |
| FK-04 | AI gọi nhà cung cấp thật qua lớp adapter trong `ai-worker/`; nhà cung cấp chọn sau. Khi chưa có khóa API, hệ thống trả trạng thái "AI tạm không dùng được" đúng sự thật, không trả kết quả giả. | Đính | 12/12/2026 |
| FK-05 | Ba agent chạy song song: Claude (điều phối, tích hợp, `materials`, AI), Codex (backend `classes`, `learning`, `privacy`), Gemini (mobile, web). Phân luồng ở [PLAN-100H.md](PLAN-100H.md). | Đính | 12/12/2026 |
| FK-06 | **Đề xuất, chưa có hiệu lực.** Thiếu quyết định nghiệp vụ nhỏ thì agent chọn phương án an toàn nhất theo tài liệu thiết kế, ghi vào bảng "Agent chọn" bên dưới rồi làm tiếp. Chỉ dừng khi việc đó đổi quyền dữ liệu, xóa dữ liệu hoặc đổi hợp đồng đã dùng. Khi Đính chưa duyệt và chưa sửa `AGENTS.md`, quy tắc "thiếu quyết định thì dừng và hỏi" của `AGENTS.md` vẫn áp dụng. | Chờ Đính duyệt | 12/12/2026 |
| FK-07 | Không dùng GitHub Issue. Mã việc là mã luồng `S1`–`S7` trong [TASKS.md](TASKS.md); commit ghi `[S3]` thay cho `[TB-xx]`. | Đính | 12/12/2026 |
| FK-08 | Mỗi luồng làm trên nhánh và worktree riêng. Chỉ Claude (vai trò tích hợp) gộp vào `dev` sau khi test của phần đó đạt. Push lên `origin` (repo riêng) do Đính cho phép. | Đính | 12/12/2026 |
| FK-09 | Số migration cấp theo dải: V25–V29 `materials`, V30–V34 `classes`, V35–V39 `learning`, V40–V44 `privacy` và `identity`, V45+ chỉ Claude cấp. Bảng đã có đủ từ V1–V6, nên migration mới chủ yếu là cột và chỉ mục. | Đính | 12/12/2026 |
| FK-10 | Remote: `origin` = `DinhDuong1610/tutor`; `upstream` = repo nhóm cũ, đã chặn push. | Đính | 12/12/2026 |
| FK-11 | Gộp vào nền: #357 (vòng claim của worker, còn 1 ý rà phải sửa), TB-352 (hợp đồng đánh dấu đoạn nguồn, V24), #359 (cảnh báo trang PDF ít chữ), #360 (tài liệu). | Đính | 12/12/2026 |

## Agent chọn (Đính xem lại sau)
Ghi mỗi lựa chọn một dòng: ngày, luồng, nội dung, lý do, tài liệu căn cứ.

| Ngày | Luồng | Lựa chọn | Căn cứ |
|---|---|---|---|
