# Danh mục địa giới

`demo-1.csv` chỉ là tập con nhỏ của địa giới có hiệu lực từ 01/07/2025,
dùng cho test và demo, chờ S0 nạp bản đầy đủ đã kiểm chứng. M1 không tải dữ liệu.
Tọa độ để trống vì chưa có tâm xã/phường đã kiểm chứng; không coi NULL là 0
và không dùng tập con này làm bằng chứng đã hoàn thành ghép theo khoảng cách.

Runner đọc CSV UTF-8 theo header trong tệp, không có dấu phẩy trong trường;
các tỉnh đứng trước xã/phường. Cấu hình `tutorbridge.divisions.catalog-version`
là tên tệp không gồm đuôi. Import cùng giao dịch và chạy lại không tạo bản trùng.
Phiên bản mới cập nhật mã đã có, không xóa đơn vị đang được lịch sử tham chiếu.
