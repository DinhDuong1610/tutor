# Nghiệm thu giao diện vòng 4, 15/12/2026 (sau U2e và sửa seed giờ rảnh 18:00-21:00)

Người rà: PM nghiệm thu (agent). Ảnh app: `docs/ai/acceptance/ui-2026-12-15d/*-app.png` (390x844, chụp ngay sau seed sạch, trước smoke). Ảnh Figma: `docs/ai/acceptance/ui-2026-12-14/<MÃ>-figma.png`. Thang điểm, cột, ngưỡng giữ nguyên `report-2026-12-15c-ui.md`: mỗi mục 0-5 (BC bố cục, MÀU, CHỮ, TP thành phần, KC khoảng cách, CC câu chữ và trạng thái, IC icon và minh họa). **ĐẠT** khi mọi mục từ 4 trở lên. **LỆCH NẶNG** khi BC hoặc TP từ 2 trở xuống. Còn lại **CẦN SỬA**. PH08 so với frame PH09 "Đề nghị đã gửi".

Không trừ điểm theo quyết định Manager 15/12: giới hạn dữ liệu (tên gia sư, tên tệp minh chứng, bài tập tuần), màu nút chính `#B04D0A` (FK-16), tiền tố `[DEMO]`, "OP-25", ảnh chụp sau seed trước smoke.

## Tóm tắt
- Màn có frame so được: **15**. **ĐẠT: 11/15** (PH01, PH02, PH03, PH08, CL01, COM01, GS01, GS02, GS04, GS05, GS06). Vòng 3: 9/15. Vòng 2: 6/14. Vòng 1: 0/11.
- CẦN SỬA: 3/15 (PH04, PH05, PH06). LỆCH NẶNG: 1/15 (CL02, **hồi quy**).
- Tiến bộ: PH08 (có eyebrow + tiêu đề lớn, chip lọc, đầu mục, thẻ cam vòng 48h, nút "Rút đề nghị", "Xem chi tiết đề nghị >", dock, lề 16px); GS04 (nhóm ngày "Thứ 2...Chủ nhật" một khối, chip giờ 18:00-21:00 gọn, nút nét đứt "+ Thêm khung giờ rảnh", 4 thẻ tuần gọn, hết chạm mép); PH04 (ô ngày có icon lịch và giá trị 15/12/2026, có dòng tóm tắt ở thanh dưới); PH05 (nút "Xác nhận & Tìm gia sư", có StudentChip và "Lớp 8", khung mục tiêu và 3 ô có viền); PH06 (avatar "GS" thay "[G", giờ GS-2 không còn 00:00, có nhãn "Tiết kiệm").
- Hồi quy mới: **CL02/CL02t** (xem cuối).

## Bảng điểm

| Mã | BC | MÀU | CHỮ | TP | KC | CC | IC | Kết luận | So vòng 3 | Ghi chú chính |
|---|---|---|---|---|---|---|---|---|---|---|
| PH01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Bento, chip "1 đề nghị chờ", thẻ buổi học rỗng có giải thích, "Việc đang chờ" thay "Cập nhật mới nhất", dock. Dữ liệu bé A2 chưa có lớp nên thưa |
| PH02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Hai thẻ con có vòng tiến độ, 2 nút, thẻ nét đứt, nhóm "Cài đặt tài khoản", dock |
| PH03 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | "Tạo mới", chip đề nghị chờ, 3 ô, chip T2-CN, 2 nút. Nhỏ: "Không chọn" thay giờ rảnh; thẻ lịch sử cao, link "Xem lớp" cách xa |
| PH04 | 4 | 4 | 4 | 4 | 3 | 4 | 4 | CẦN SỬA | Cải thiện | Ô ngày đã đúng (icon trong ô, có giá trị), bộ tăng giảm và 90 phút ổn. Còn: thanh dưới là tờ trắng bo thụt vào hai bên đè lên tiêu đề mục 03 (bị cắt ngang), không có đường phân tách như thanh phẳng của Figma; nút "Xem lại nhu cầu" xám vô hiệu khi chưa nhập (đúng hành vi nhưng không so được mục 03/04 trong ảnh) |
| PH05 | 4 | 4 | 4 | 4 | 4 | 3 | 4 | CẦN SỬA | Cải thiện | Đủ nút "Xác nhận & Tìm gia sư", chip học sinh, "Lớp 8", khung mục tiêu, 3 ô, chip T2-CN, lưới 4 tuần. Còn: chip "Đã xác nhận" cạnh "Bản đang lưu" mâu thuẫn với nút "Xác nhận" (chưa xác nhận mà đã nói đã xác nhận); 2 chip trạng thái và 2 chip học sinh xếp 2 hàng (Figma 1 hàng); "Chưa có giờ rảnh"/"Không chọn" dạng chữ thay chip; chưa thấy dòng khiên "Chưa phát sinh chi phí" |
| PH06 | 4 | 4 | 4 | 3 | 4 | 3 | 3 | CẦN SỬA | Cải thiện | Hết lỗi "[G" và 00:00. Còn: giờ rảnh vẫn xếp 2 dòng "18:00-19:30 / 19:30-21:00" cạnh chip ngày, "Khớp đủ 8 buổi" lệch hàng (Figma: giờ + nhãn một khối); Notice vẫn nhét dòng "Danh sách lọc không dùng AI · Chưa giữ chỗ"; avatar chữ "GS" thay vì tranh + khiên; thiếu "Khớp ưu tiên"; hai thẻ GS-1/GS-2 trùng giờ rảnh và mô tả |
| PH08 (so PH09) | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Eyebrow "Theo dõi lời mời", tiêu đề lớn, chip có đếm, thẻ cam vòng 48h, "Rút đề nghị", "Xem chi tiết đề nghị >", dock. Nhỏ: nút lùi là dấu "<" trần ở góc phải (Figma không có, nên bỏ hoặc đưa thành nút trái); "Chưa giữ chỗ" nằm trong câu thay vì chip; thiếu nhóm "Đã chốt lớp"; "Xem chi tiết" là link chứ không phải nút xanh |
| CL01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Vòng 1/8, nhận xét, thẻ thỏa thuận, dock. Nút nhật ký bị dock che khi chưa cuộn |
| CL02 | 2 | 4 | 3 | 3 | 2 | 3 | 4 | **LỆCH NẶNG** | **Xấu đi** (CẦN SỬA -> LỆCH NẶNG) | Thẻ buổi được chọn bị cắt: chip "Đã chốt" và dòng "Toán 8 với [DEMO] GS-1" nằm đè lên tiêu đề "Buổi tiếp theo trong tuần" (chữ chồng lên nhau, không đọc được); thẻ xanh thiếu dòng gia sư, tên buổi, nút "Xem chi tiết buổi học". Điểm cải thiện: hàng buổi tiếp theo đã căn giữa dọc, ô ngày T6 18 đúng |
| COM01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Tiêu đề, chip có đếm, nhóm "Hôm nay", thẻ thông báo. Chỉ 1 thông báo nên nửa dưới trống |
| GS01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Thẻ cam vòng 48h, nút "Xem & Trả lời đề nghị", bento, buổi dạy 18:00-19:30, dock gia sư. Dòng "còn 1 ngày" cạnh "48h" |
| GS02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Chip "Đã xác thực", học phí 100.000, "Sửa", minh chứng, dock. Icon tài liệu nằm riêng một dòng |
| GS04 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Khớp Figma: 7 chip ngày, nhóm ngày + chip 18:00-21:00, nút nét đứt, "Phân bổ 4 tuần" 4 thẻ. Nhỏ: thẻ tuần ghi "7 khung / Theo mẫu tuần" (Figma: "8 khung / Còn trống"), chữ "Theo mẫu tuần" xuống dòng |
| GS05 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Thẻ cam vòng 48h, 3 ô, chip T5/CN, lưới 4 tuần, Từ chối/Chấp nhận. Nhỏ: chip "Còn 48h" lặp vòng và dòng hạn; "còn 1 ngày" mâu thuẫn "48h"; Notice ẩn tên bị thanh dưới che |
| GS06 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Tab, "2/20 đang dùng", Notice, "Tải tệp", dock. Seed chỉ có hàng "Sẵn sàng" |

## Màn không có frame Figma (nhận xét chất lượng)

| Màn | Nhận xét |
|---|---|
| GS05list | Giữ như vòng 3. Ba thẻ cùng tiêu đề "[DEMO] Practice grade eight algebra", đoạn chữ dài lặp ngày giờ, link "Xem đề nghị/Xem lớp" cách xa, thẻ cao. Nên bỏ câu lặp "8 buổi, 90 phút..." |
| GS03 | Lề, dock đúng. Chip "Minh chứng đã kiểm duyệt · Không công khai" vẫn vỡ 2 dòng; khối "Trạng thái/Đã duyệt", chip "Đã xác minh" và 2 đoạn chú giải rời thẻ, lặp GS02; trống lớn bên dưới |
| PH10 | Sạch, nhãn trạng thái màu. Dòng "Kỳ từ ... Cập nhật đến 04:05 15/12/2026" vỡ 2 dòng; nhãn lặp mô tả ("Vắng"/"Vắng (đã xác nhận)", "Đã hủy"/"Đã hủy"); chip học sinh kéo dài hết bề ngang |
| COM02 | Có dock. Hàng menu cao không đều, chữ lệch lên trên; tiêu đề "Tài khoản" sát mép trên, không có header thương hiệu; thiếu chữ chào; trống lớn. Chưa sửa từ vòng 3 |
| COM03 | Chấp nhận (như vòng 3) |
| COM04 | Notice rõ; 3 thẻ lặp nút "Yêu cầu xóa" khối lớn (như vòng 3) |
| CLt-list | Dock gia sư, "Lịch rảnh", giờ buổi tới 18:00-19:30 đúng. Hai thẻ cao, link "Xem lớp" lặp và cách xa nội dung; thẻ "Đã kết thúc" thiếu buổi tới nên khoảng trống |
| CL01t | Như CL01 |
| CL02t | **Cùng lỗi chồng chữ như CL02** (nhưng tên môn đã chuẩn hóa "Lớp Toán 8 đại số", sửa được lỗi vòng 3) |
| COM01t | Như vòng 3, sạch, có dock |
| PH10t | Không khác biệt đáng kể so với PH10 |

## Mã thô, lỗi dev, cắt nội dung, dock
- Mã thô và toast lỗi dev: không có ở ảnh nào.
- Giờ buổi học: 18:00-19:30 đúng ở CL02, GS01, CLt-list, GS05; giờ rảnh 18:00-21:00 đúng ở GS04, PH06. Lỗi 00:00 đã hết.
- Nội dung bị che hoặc chồng: **CL02/CL02t (chồng chữ)**, PH04 (tiêu đề mục 03 bị thanh dưới cắt), CL01/CL01t (nút nhật ký), GS05 (Notice).
- Dock: có ở mọi màn cấp cao kể cả PH08.
- Lề 16px nhất quán, không còn lề 32px ở PH08.

## Danh sách sửa (màn dưới ngưỡng)

**CL02 / CL02t (ưu tiên cao nhất)**
1. Sửa thẻ buổi được chọn (khối xanh): chiều cao đang bị cắt khiến chip "Đã chốt" và dòng "Toán 8 với ..." tràn xuống đè tiêu đề "Buổi tiếp theo trong tuần". Cho thẻ tự giãn theo nội dung (bỏ chiều cao cố định), thêm đủ: dòng giờ, dòng "T3, 15/12 · Buổi 7/8 · 90 phút", hàng tên buổi + gia sư/lớp, nút "Xem chi tiết buổi học >".
2. Thêm khoảng cách dưới thẻ xanh trước tiêu đề mục (16-24px) và padding đáy cuộn.

**PH04**
1. Thanh dưới: bỏ tờ trắng bo thụt hai bên; dùng thanh phẳng toàn chiều rộng với viền trên mảnh, dòng tóm tắt + 2 nút, và padding đáy vùng cuộn để tiêu đề mục 03/04 không bị cắt giữa chừng.
2. Kiểm tra lại mục 03 (thanh trượt ngân sách) và 04 (giờ con rảnh) bằng ảnh cuộn xuống để nghiệm thu.

**PH05**
1. Bỏ chip "Đã xác nhận" trước khi bấm "Xác nhận & Tìm gia sư" (chỉ giữ "Bản đang lưu · tên con"); gộp StudentChip và "Lớp 8" cùng hàng.
2. Giờ rảnh: dùng chip xanh theo ngày giờ khi có dữ liệu; khi rỗng ghi một dòng gọn. Thêm dòng khiên "Chưa phát sinh chi phí · Chỉ chốt lớp khi hai bên đồng ý" dưới thẻ.

**PH06**
1. Giờ rảnh trong thẻ: gộp "18:00-21:00" một dòng (hoặc chip) + "Khớp đủ 8 buổi" cạnh chip ngày; không xếp 2 dòng giờ.
2. Bỏ dòng "Danh sách lọc không dùng AI" khỏi Notice giữa trang (đưa xuống chân trang hoặc tooltip), thêm nhãn "Khớp ưu tiên" cho thẻ đầu nếu có dữ liệu; avatar có khiên xác thực thay vì chữ "GS" trơn (nếu không có ảnh, dùng avatar tròn có icon).

**PH08 (nhỏ, đã ĐẠT)**: bỏ dấu "<" trần ở góc phải; chuyển "Chưa giữ chỗ" thành chip; làm "Xem chi tiết đề nghị" thành nút phụ xanh.

## Vấn đề chung
1. **Thẻ có chiều cao cố định bị cắt** (CL02/CL02t) là lỗi lớn nhất vòng này; kiểm tra cả các thẻ cùng component trên màn khác.
2. **Thanh dưới dính che nội dung**: PH04 và các màn có thanh dính (CL01, GS05) vẫn cần padding đáy vùng cuộn đủ lớn.
3. **Trạng thái và câu chữ mâu thuẫn**: "Đã xác nhận" ở PH05 trước khi xác nhận; "còn 1 ngày" cạnh "48h" ở GS01/GS05/PH08/GS05list.
4. **Giờ rảnh gia sư** hiển thị đúng 18:00-21:00 nhưng còn xếp 2 dòng (PH06); thống nhất một mẫu chip giờ với GS04.
5. **Nội dung lặp và khối cao**: GS05list, PH10, COM04, CLt-list.
6. **COM02** (Tài khoản) chưa được chỉnh: hàng menu cao không đều, thiếu header.
7. **Seed**: bé A2 chưa có lớp nên PH01, PH03, COM01 thưa; nên chụp thêm với bé A1 khi so Figma. GS06 chưa có trạng thái Xem lại/Đang xử lý/Lỗi.
8. Giữ nguyên điểm tốt: dock, lề 16px, Notice vạch trái, chip học sinh, không toast dev, không mã thô.

## Hồi quy so với vòng 3
- **CL02 và CL02t: HỒI QUY NẶNG** (CẦN SỬA -> LỆCH NẶNG). Chữ chồng lên nhau ở ranh giới thẻ buổi và tiêu đề "Buổi tiếp theo trong tuần", thẻ buổi mất các dòng tên gia sư và nút "Xem chi tiết buổi học". Ở vòng 3 phần này chưa bị cắt. Nghi do thay đổi chiều cao thẻ khi sửa căn giữa dọc ở U2e.
- Không hồi quy ở các màn ĐẠT vòng 3 (PH01, PH02, PH03, CL01, COM01, GS01, GS02, GS05, GS06 giữ nguyên).
- Lỗi vòng 3 đã sửa: PH06 "[G" và 00:00-01:30; PH08 lề 32px; GS04 trang quá dài; PH04 ô ngày; PH05 nhãn nút.
