# Danh mục địa giới

`vn2025-v520.csv` là danh mục đầy đủ theo QĐ 19/2025/QĐ-TTg (hiệu lực 01/07/2025):
34 tỉnh/thành, 3.321 xã/phường/đặc khu. Runtime dùng bản này
(`tutorbridge.divisions.catalog-version`, biến `TB_DIVISION_CATALOG`).

- Nguồn: ThangLeQuoc/vietnamese-provinces-database bản v5.2.0, giấy phép MIT,
  tệp `vn_provinces_json_dataset_v5.2.0.zip` (SHA-256 `6a0524549c6c738bbefea3258b06d4f92331797ef0c40fb68711c03dd3ccbf7c`),
  Đính cho phép tải ngày 16/12/2026.
- Mã, tên, mã tỉnh lấy nguyên từ `simplified_json_generated_data_vn_units.json`.
- Tọa độ là **tâm hình học của đa giác lớn nhất** trong ranh giới từng xã
  (`vn_provinces_wards_geojson.zip`), làm tròn 5 chữ số. Đây là tâm ước lượng,
  không phải trụ sở UBND; chỉ dùng cho khoảng cách ước lượng (BR07, CR-017).
- SHA-256 tệp CSV: `1bc94f28bce438675911df5c44266aa5641298d9fee0e5d2d4ec27b5d6a89874`.

`demo-1.csv` dùng cho test (`src/test/resources/application.properties`):
`00001` là xã tổng hợp chỉ dùng cho test (mã này không có trong danh mục thật,
không có tọa độ); `00004` Ba Đình và `00008` Ngọc Hà chép nguyên từ `vn2025-v520.csv`.
Seed demo và smoke dùng `00004`, có trong cả hai tệp.

Runner đọc CSV UTF-8 theo header trong tệp, không có dấu phẩy trong trường;
các tỉnh đứng trước xã/phường. Import cùng giao dịch và chạy lại không tạo bản trùng.
Phiên bản mới cập nhật mã đã có, không xóa đơn vị đang được lịch sử tham chiếu.
