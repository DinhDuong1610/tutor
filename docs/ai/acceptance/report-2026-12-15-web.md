# Báo cáo nghiệm thu giao diện web v1 (admin), 2026-12-15

Ảnh: `docs/ai/acceptance/ui-2026-12-15-web/` (1440x900). Đối chiếu đặc tả `docs/design/ui/screens/AD0X.md`, AD10.md và AD01 (đã đạt). Figma web v2 trống nên chấm theo đặc tả và nhất quán với AD01.

## Tỷ lệ đạt: 4/6 (AD02, AD05, AD06, AD09 đạt; AD03, AD10 chưa đạt)

Thang 1-5; ĐẠT khi mọi tiêu chí >= 4. Cột: Bố cục / Câu chữ / Trạng thái rỗng-lỗi-quyền / Nhất quán AD01 / Không lộ mã thô / Điều hướng.

| Màn | Bố cục | Câu chữ | Trạng thái | Nhất quán | Không lộ mã | Nav | Kết quả |
|---|---|---|---|---|---|---|---|
| AD02 Tổng quan (AUDIT) | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT |
| AD03 Xác minh (VERIFY) | 4 | 4 | 4 | 4 | 2 | 4 | CHƯA ĐẠT |
| AD05 Tài khoản (MANAGE_SUPPORT) | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT |
| AD06 Vụ việc (SUPPORT) | 4 | 5 | 5 | 4 | 5 | 4 | ĐẠT |
| AD09 Quyền riêng tư (PRIVACY) | 4 | 5 | 5 | 4 | 5 | 4 | ĐẠT |
| AD10 Nhật ký (AUDIT) | 4 | 4 | 4 | 4 | 3 | 4 | CHƯA ĐẠT |

Nhận xét chung: token, font, nav, chip lọc, EmptyState (nền xanh nhạt + icon info) nhất quán giữa các màn. Nav hiển thị đúng mục theo quyền (AUDIT: Tổng quan + Nhật ký; VERIFY: Xác minh; MANAGE_SUPPORT/SUPPORT: Vụ việc + Hạn chế tài khoản; PRIVACY: Thu hồi và xóa dữ liệu). Trạng thái rỗng AD06, AD09 đúng kỳ vọng và câu chữ rõ.

## Việc cần sửa theo màn chưa đạt

### AD03 Xác minh gia sư
1. Cột "Phạm vi xin xác minh" hiện enum thô `MATH8_ALGEBRA`: ánh xạ sang nhãn tiếng Việt (ví dụ "Toán 8 - Đại số") theo bảng nhãn môn/lớp.
2. Cột "Mã phiên bản hồ sơ" hiện `72b16231` (mã băm/UUID cắt). Thay bằng nhãn có nghĩa (ví dụ "Phiên bản 1" hoặc ngày gửi), hoặc chỉ hiện trong trang chi tiết; nếu giữ để đối chiếu thì đặt tên cột "Mã tham chiếu" và đúng theo đặc tả.
3. Nhỏ: tên gia sư còn tiền tố `[DEMO]` (dữ liệu seed, bỏ qua khi demo thật). Chưa chụp được trạng thái rỗng "Không có hồ sơ nào được giao cho bạn." (đặc tả dòng 40); cần chụp khi lọc "Đã từ chối".

### AD10 Nhật ký kiểm toán
1. Cột "Người thực hiện", "Mã đối tượng", "Mã truy vết" hiện UUID/chuỗi hex dài bị ngắt dòng 3 dòng, khó đọc. Đặc tả cho phép UUID nhưng yêu cầu `font-mono` gọn có sao chép; cần rút gọn (8 ký tự đầu + nút sao chép, tooltip đầy đủ) hoặc cho cuộn ngang, không ngắt giữa chuỗi.
2. Ô lọc "Loại thao tác", "Loại đối tượng", "Kết quả/Mã truy vết" là ô nhập tự do, người dùng phải biết enum thô. Đổi thành select có nhãn tiếng Việt cho loại thao tác, loại đối tượng.
3. Cột "Phiên bản" và "Lý do" luôn "—" (hợp đồng `AuditRecord` thiếu `reason`/`objectVersion`, đặc tả mục "Cần từ hợp đồng"); cột "Lý do" quá hẹp bị xuống dòng "Lý / do". Nếu chưa có dữ liệu thì ẩn cột hoặc ghi chú, và nới độ rộng.
4. Lưới bộ lọc 3+3+1 cột lệch, ô "Đến thời điểm" đứng một mình; xếp lại 4 cột hoặc gom nhóm.

## Điểm nhỏ ở màn đạt (không chặn)
- AD02: hiện `matching-seven-day-retention-v2` (mã phiên bản định nghĩa) dạng mono; nên có nhãn dễ hiểu. Hàng "Nhu cầu đã xác nhận" ở đáy ảnh bị cắt (chỉ do khung 900px).
- AD05: placeholder UUID toàn số 0 hơi giống giá trị thật; dùng placeholder dạng mô tả.

## Khoảng trống (chưa chụp/kiểm)
- AD08 (cấu hình AI): không chụp được vì chưa có admin demo có capability CONFIGURE_AI. Cần seed/cấp quyền.
- AD04 (chi tiết xác minh) và AD07 (chi tiết vụ việc): cần id hồ sơ/vụ việc, chưa chụp.
- Chưa có trạng thái dữ liệu thật cho AD06, AD09 (danh sách có dòng), AD05 sau khi tra UUID (hồ sơ + khóa), AD03 rỗng, lỗi 403/429/5xx.
- Chưa kiểm chữ 200% và độ rộng khác 1440px.
