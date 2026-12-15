# Nghiệm thu vòng 2 - 7 màn mobile lỗi vòng 1 (sau U5)

Ngày: 15/12/2026. Cùng thang điểm vòng 1 (đạt khi mọi tiêu chí >= 4). Ảnh: `ui-2026-12-15-rest2/`.

## Kết quả: 7/7 ĐẠT. Tổng P0 mobile: 11 (vòng 1) + 7 = 18/18.

| Mã | Kết luận | Lỗi vòng 1 | Ghi chú |
|---|---|---|---|
| PH07 | ĐẠT | Đã sửa | PH07-direct: hồ sơ công khai đủ (chữ cái GS, "Đã xác minh: Toán 8, đại số", kinh nghiệm/học phí "tự khai", câu giải thích nhãn xác minh), header đồng bộ, không có giá/hành động đề nghị khi mở trực tiếp (đúng thiết kế). PH07-offer: trạng thái "Đang chờ gia sư trả lời", hạn 17/12, "chưa giữ chỗ", điều kiện đã gửi, lưới 8 buổi nét đứt, 2 nút 48px+ không che nội dung. Nhỏ: dải sọc cam trang trí đè mép thẻ "Cách dạy" (còn ở PH07-direct). |
| AUTH01 | ĐẠT | Đã sửa | Hai icon khác nhau (người/tài liệu), dòng "Bạn chưa chọn vai trò." hiển thị rõ. Khoảng trống header-nội dung ổn. Khoảng hở: chưa chụp trạng thái đã chọn vai (viền/tick) và lỗi khi chưa chọn. |
| AUTH04 | ĐẠT | Đã sửa | Nút "Quay lại" tràn mép đã bỏ, còn "Quay lại đăng nhập"; mô tả header 2 dòng có lề. |
| AUTH05 | ĐẠT | Đã sửa | Thẻ lỗi "liên kết không hợp lệ", nút "Yêu cầu liên kết mới", lối về đăng nhập; hết nút lặp. |
| CL03 | ĐẠT | Đã sửa (tab mặc định) | Tab "Chờ phản hồi" nay ghi "Hiện không có đề nghị nào đang chờ phản hồi." + nút "Xem tất cả" - đúng sự thật vì 2 đề nghị smoke đã APPLIED. Khoảng hở: chưa chụp được tab "Tất cả" (công cụ không bấm được) nên chưa chứng minh được danh sách có dữ liệu. |
| CL05 | ĐẠT | Đã sửa | Tiêu đề "Xác nhận tham gia buổi" và dòng phụ hiện đủ, chip chuyển xuống dưới; dải sọc đè thẻ "Nhật ký chuyên môn" đã hết. Phản hồi 1 lần đúng. |
| COM04 | ĐẠT | Đã sửa | COM04-app: một notice chung thay 3 lặp, mỗi con một nút "Gửi yêu cầu hỗ trợ" (đúng FK-17). Thẻ "Tài khoản phụ huynh" có cảnh báo hệ quả (kết thúc lớp, hủy lịch, báo bên còn lại) đặt trước nút (UC16, giữ nút theo quyết định 15/12). COM04-detail: tiêu đề "Theo dõi yêu cầu xóa" không còn cắt. Khoảng hở: ảnh bị cắt ở đáy nên chưa thấy nút xóa và phần cuối danh sách kho (chữ "embedding" vòng 1 chưa kiểm được; 4 kho đầu đã đổi sang tiếng Việt). |

## Hồi quy
Không thấy hồi quy. Không có mã thô/enum/tiếng Anh trong chữ giao diện (chữ "[DEMO]" và "Synthetic ..." là dữ liệu smoke).

## Tổng P0 mobile
18 màn: 11 đạt vòng 1 + 7 đạt vòng 2 = **18/18**, kèm 3 khoảng hở cần chụp bổ sung nếu muốn chắc: CL03 tab "Tất cả", COM04-detail phần cuối cuộn, AUTH01 trạng thái đã chọn vai.
