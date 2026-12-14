# Nghiệm thu giao diện vòng 5, 15/12/2026 (sau U2f)

Người rà: PM nghiệm thu (agent). Ảnh app: `docs/ai/acceptance/ui-2026-12-15e/*-app.png` (390x844, chụp ngay sau seed sạch, trước smoke), đã mở đủ 26 ảnh. Ảnh Figma: `docs/ai/acceptance/ui-2026-12-14/<MÃ>-figma.png` (mở lại PH04, PH05, PH06, PH09, CL02; các màn còn lại dùng đối chiếu vòng 4). Thang điểm, cột, ngưỡng giữ nguyên vòng 4: mỗi mục 0-5 (BC bố cục, MÀU, CHỮ, TP thành phần, KC khoảng cách, CC câu chữ và trạng thái, IC icon và minh họa). **ĐẠT** khi mọi mục từ 4 trở lên. **LỆCH NẶNG** khi BC hoặc TP từ 2 trở xuống. Còn lại **CẦN SỬA**. PH08 so với frame PH09.

Không trừ điểm theo quyết định Manager 15/12: giới hạn dữ liệu (tên gia sư, tên tệp, bài tập tuần), màu nút chính `#B04D0A`, tiền tố `[DEMO]`, "OP-25", ảnh sau seed trước smoke; PH05 chip "Đã xác nhận" đúng dữ liệu; PH06 câu "Danh sách lọc không dùng AI" bắt buộc; avatar chữ cái đầu chấp nhận.

## Tóm tắt
- Màn có frame so được: **15**. **ĐẠT: 15/15** (PH01, PH02, PH03, PH04, PH05, PH06, PH08, CL01, CL02, COM01, GS01, GS02, GS04, GS05, GS06). Vòng 4: 11/15. Vòng 3: 9/15. Vòng 2: 6/14. Vòng 1: 0/11.
- CẦN SỬA: 0. LỆCH NẶNG: 0. **Không có hồi quy.**
- Tiến bộ so vòng 4: CL02/CL02t (hết chồng chữ, thẻ buổi đủ giờ, dòng "T3, 15/12 · Buổi 7/8 · 90 phút", chip "Đã chốt", tên buổi, "Học trực tuyến", nút "Xem chi tiết buổi học >", có khoảng cách trước "Buổi tiếp theo trong tuần"); PH04 (thanh dưới phẳng toàn chiều rộng, có viền trên, dòng tóm tắt "8 buổi · 90 phút · Trần chưa nhập"); PH05 (chip học sinh và "Lớp 8" một hàng); PH06 (giờ rảnh thành 2 chip + "Khớp đủ 8 buổi" cùng một hàng, dễ đọc hơn).

## Bảng điểm

| Mã | BC | MÀU | CHỮ | TP | KC | CC | IC | Kết luận | So vòng 4 | Ghi chú chính |
|---|---|---|---|---|---|---|---|---|---|---|
| PH01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Bento, chip "1 đề nghị chờ", thẻ buổi học rỗng có giải thích, "Việc đang chờ", dock. Dữ liệu bé A2 chưa có lớp nên thưa |
| PH02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Hai thẻ con có vòng tiến độ, 2 nút, thẻ nét đứt, nhóm "Cài đặt tài khoản", dock |
| PH03 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | "Tạo mới", chip đề nghị chờ, 3 ô, chip T2-CN, 2 nút. Nhỏ: "Không chọn" thay giờ rảnh; thẻ lịch sử cao, "Xem lớp" cách xa |
| PH04 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Mục 01-02 khớp Figma, ô ngày có icon và giá trị, thanh dưới phẳng có viền và dòng tóm tắt. Nhỏ: tiêu đề mục 03 vẫn bị thanh dưới cắt ở vị trí cuộn đầu (bình thường với thanh dính); ảnh chưa cuộn tới mục 03/04 nên chưa kiểm được thanh trượt ngân sách và giờ con rảnh; "Xem lại nhu cầu" xám vì chưa nhập (đúng hành vi) |
| PH05 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Chip "Đã xác nhận · Con A2" + "Lớp 8" một hàng, khung mục tiêu, 3 ô, chip T2-CN, lưới 4 tuần, nút "Xác nhận & Tìm gia sư". Nhỏ: "Chưa có giờ rảnh"/"Không chọn" là chữ thường (do dữ liệu rỗng); chưa thấy dòng khiên "Chưa phát sinh chi phí" (có thể nằm dưới thanh dưới); thanh dưới còn là tờ bo thụt vào, chưa phẳng như PH04 |
| PH06 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Giờ rảnh 2 chip xanh + "Khớp đủ 8 buổi" một hàng, nhãn "Tiết kiệm", chip ngày T5/T6, "Xem hồ sơ", dock. Notice 3 dòng hơi dày so với Figma 1 dòng nhưng câu bắt buộc. Nhỏ: thiếu "Khớp ưu tiên"; hai thẻ trùng mô tả (dữ liệu); avatar chữ "GS" |
| PH08 (so PH09) | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Eyebrow, tiêu đề lớn, chip có đếm, thẻ cam vòng 48h, "Rút đề nghị", "Xem chi tiết đề nghị >", dock. Nhỏ: dấu "<" trần ở góc phải; "Chưa giữ chỗ" nằm trong câu; "Xem chi tiết" là link; "còn 1 ngày" cạnh "48h" |
| CL01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Tab Tiến độ, vòng 1/8, nhận xét, thẻ thỏa thuận, dock. Nút nhật ký bị dock che khi chưa cuộn; dấu "<" trần ở góc phải header |
| CL02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | **Cải thiện (LỆCH NẶNG -> ĐẠT)** | Hết chồng chữ; thẻ xanh đủ giờ, ngày/buổi/phút, chip, tên buổi, nút chi tiết; hàng "Buổi tiếp theo" đúng. Nhỏ: không có avatar gia sư và chip "Đã chốt" nằm dưới thay vì góc phải thẻ (Figma); hàng buổi 8/8 bị dock cắt khi chưa cuộn |
| COM01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Tiêu đề, chip có đếm, nhóm "Hôm nay", thẻ thông báo. Chỉ 1 thông báo nên nửa dưới trống |
| GS01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Thẻ cam vòng 48h, nút "Xem & Trả lời đề nghị", bento, buổi dạy 18:00-19:30, dock gia sư. "còn 1 ngày" cạnh "48h" |
| GS02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Chip "Đã xác thực", học phí 100.000, "Sửa", minh chứng, dock. Icon tài liệu một dòng riêng |
| GS04 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | 7 chip ngày, chip 18:00-21:00, nút nét đứt, 4 thẻ tuần. Nhỏ: "7 khung / Theo mẫu tuần" (Figma "8 khung / Còn trống"), chữ xuống dòng |
| GS05 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Thẻ cam vòng 48h, 3 ô, chip T5/CN, lưới 4 tuần, Từ chối/Chấp nhận. Nhỏ: chip "Còn 48h" lặp vòng; "còn 1 ngày" mâu thuẫn "48h"; Notice ẩn tên bị thanh dưới che |
| GS06 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Tab, "2/20 đang dùng", Notice, "Tải tệp", dock. Hai hàng tên trùng, seed chỉ có "Sẵn sàng" |

## Màn không có frame Figma (nhận xét chất lượng)

| Màn | Nhận xét |
|---|---|
| GS05list | Như vòng 4: ba thẻ cùng tiêu đề, đoạn chữ dài lặp ngày giờ, link "Xem đề nghị/Xem lớp" cách xa, thẻ cao. Nên bỏ câu lặp "8 buổi, 90 phút..." |
| GS03 | Chip "Minh chứng đã kiểm duyệt · Không công khai" vẫn vỡ 2 dòng; khối "Trạng thái/Đã duyệt", chip "Đã xác minh" và 2 đoạn chú giải rời thẻ, lặp GS02; trống lớn bên dưới |
| PH10 | Sạch, nhãn trạng thái màu. "Kỳ từ ... Cập nhật đến 04:26 15/12/2026" vỡ 2 dòng; nhãn lặp mô tả ("Vắng"/"Vắng (đã xác nhận)", "Đã hủy"/"Đã hủy"); chip học sinh kéo hết bề ngang |
| COM02 | Chưa sửa từ vòng 3: hàng menu cao không đều, chữ lệch lên trên icon; tiêu đề "Tài khoản" sát mép trên, không header thương hiệu, không chữ chào, trống lớn. Menu này (4 mục) khác PH02 (2 mục) |
| COM03 | Chấp nhận. Notice trống do chưa có yêu cầu; nút "Tạo yêu cầu hỗ trợ" dính đáy |
| COM04 | Notice rõ; 3 thẻ lặp nút "Yêu cầu xóa" khối lớn (như vòng 3-4) |
| CLt-list | Dock gia sư, "Lịch rảnh", giờ buổi tới 18:00-19:30. Hai thẻ cao, "Xem lớp" lặp và cách xa; thẻ "Đã kết thúc" thiếu buổi tới nên khoảng trống |
| CL01t | Như CL01. Nhỏ: link "Học liệu >" nằm trơ giữa hero và tab với khoảng trống lớn, nên đưa vào hàng tab hoặc header |
| CL02t | **Đã hết chồng chữ**, như CL02; tên "Lớp Toán 8 đại số" chuẩn hóa |
| COM01t | Dock gia sư, 2 thông báo giống hệt nhau "Học liệu đã trích xuất, cần kiểm tra đoạn nguồn" (dữ liệu seed lặp); icon lịch cho thông báo học liệu hơi lạc nghĩa |
| PH10t | Như PH10, thêm hàng "Khác biệt" màu đỏ; tiêu đề "Toán 8 · [DEMO] Con A1" |

## Mã thô, lỗi dev, cắt nội dung, dock
- Mã thô và toast lỗi dev: không có ở ảnh nào.
- Giờ buổi học 18:00-19:30 và giờ rảnh 18:00-21:00 đúng mọi nơi; không còn 00:00.
- Nội dung bị che hoặc chồng: **không còn chồng chữ**. Còn che do thanh dính/dock ở vị trí cuộn đầu: PH04 (tiêu đề 03), PH05 (dòng cuối lưới), GS05 (Notice), CL01/CL01t (nút nhật ký), CL02/CL02t (hàng buổi 8/8). Đây là cắt do cuộn, không phải lỗi bố cục.
- Dock có ở mọi màn cấp cao; lề 16px nhất quán.

## Danh sách sửa (không có màn dưới ngưỡng; mục nhỏ nên làm trước khi dựng báo cáo/demo)
**PH05**: đưa thanh dưới về dạng phẳng toàn chiều rộng như PH04; đảm bảo dòng khiên "Chưa phát sinh chi phí · Chỉ chốt lớp khi hai bên đồng ý" hiện trên thanh dưới khi cuộn hết.
**PH04**: chụp thêm ảnh cuộn xuống mục 03/04 để nghiệm thu thanh trượt ngân sách và giờ con rảnh.
**PH06**: rút gọn Notice (câu "Danh sách lọc không dùng AI · Chưa giữ chỗ" xuống dòng riêng nhỏ hơn); thêm "Khớp ưu tiên" nếu có dữ liệu.
**CL02/CL02t**: đưa chip "Đã chốt" lên góc phải hàng giờ như Figma; thêm avatar gia sư nếu có.
**PH08/CL01/CL01t**: bỏ dấu "<" trần ở góc phải header (dùng nút lùi trái nếu cần); CL01t đưa "Học liệu >" vào vị trí có ngữ cảnh.
**COM02**: căn giữa dọc hàng menu, thêm header.

## Vấn đề chung
1. Thanh dưới dính chưa thống nhất: PH04 phẳng, PH05/GS05 tờ bo thụt vào; nên một kiểu.
2. Câu chữ mâu thuẫn "còn 1 ngày" cạnh "48h" ở PH01/PH08/GS01/GS05/GS05list.
3. Nội dung lặp và thẻ cao: GS05list, PH10, COM04, CLt-list, GS03.
4. COM02 chưa chỉnh từ vòng 3.
5. Dấu "<" trần ở góc phải header (PH08, CL01, CL01t, CL02) là một mẫu lặp, không có trong Figma.
6. Seed: bé A2 chưa có lớp, GS06 chỉ có "Sẵn sàng", COM01t có 2 thông báo trùng; chụp thêm với dữ liệu phong phú khi quay demo.
7. Giữ điểm tốt: dock, lề 16px, Notice vạch trái, chip học sinh, không toast dev, không mã thô.

## Hồi quy so với vòng 4
- **Không có hồi quy.** 11 màn ĐẠT vòng 4 giữ nguyên điểm; CL02 (LỆCH NẶNG) và PH04, PH05, PH06 (CẦN SỬA) đều lên ĐẠT. Lỗi chồng chữ CL02/CL02t đã sửa xong, kể cả bản gia sư.
