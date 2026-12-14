# Nghiệm thu giao diện vòng 3, 15/12/2026 (sau U2d và sửa seed)

Người rà: PM nghiệm thu (agent). Ảnh app: `docs/ai/acceptance/ui-2026-12-15c/*-app.png` (390x844, chụp ngay sau seed, trước smoke). Ảnh Figma: `docs/ai/acceptance/ui-2026-12-14/<MÃ>-figma.png`. Thang điểm, cột và ngưỡng giữ nguyên báo cáo vòng 2 (`report-2026-12-15b-ui.md`): mỗi mục 0-5 (BC bố cục, MÀU, CHỮ, TP thành phần, KC khoảng cách, CC câu chữ và trạng thái, IC icon và minh họa). **ĐẠT** khi mọi mục từ 4 trở lên. **LỆCH NẶNG** khi BC hoặc TP từ 2 trở xuống. Còn lại **CẦN SỬA**.

Không trừ điểm theo quyết định Manager 15/12: giới hạn dữ liệu (tên gia sư, tên tệp minh chứng, bài tập tuần), màu nút chính `#B04D0A` (FK-16), tiền tố `[DEMO]`, "OP-25".

## Tóm tắt
- Màn có frame so được: **15** (14 của vòng 2 + PH08). PH08 nay so với frame PH09 "Đề nghị đã gửi" (frame này có tồn tại: node 88:762), không so với "Gửi đề nghị".
- **ĐẠT: 9/15** (PH01, PH02, PH03, CL01, COM01, GS01, GS02, GS05, GS06). Vòng 2: 6/14. Vòng 1: 0/11.
- CẦN SỬA: 6/15 (PH04, PH05, PH06, CL02, GS04, PH08). LỆCH NẶNG: 0/15 (vòng 2 có PH06).
- Tiến bộ: PH06 chuyển từ màn giới thiệu sang danh sách thẻ gia sư đúng Figma; GS05 có thẻ cam vòng 48h, hàng 3 ô, chip T2-CN, lưới 4 tuần; GS04 có lịch rảnh thật; PH02 có đủ thẻ nét đứt và "Cài đặt tài khoản"; PH03 có "Tạo mới", chip đề nghị chờ, chip T2-CN; PH04 bộ tăng giảm có số, mặc định 90 phút; lề 16px nhất quán ở PH08, GS03, GS05, GS05list; giờ buổi học 18:00-19:30 đúng; không còn mã `a6176f26`.

## Bảng điểm

| Mã | BC | MÀU | CHỮ | TP | KC | CC | IC | Kết luận | So vòng 2 | Ghi chú chính |
|---|---|---|---|---|---|---|---|---|---|---|
| PH01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Bento, chip "1 đề nghị chờ", phiếu rỗng có trạng thái rõ, dock đúng. Khối "Việc đang chờ" thay cho "Cập nhật mới nhất" của Figma; ảnh chụp bé A2 chưa có lớp nên thiếu thẻ buổi học (do dữ liệu) |
| PH02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Có thẻ nét đứt "Thêm hồ sơ con khác", nhóm "Cài đặt tài khoản", vòng tiến độ 1/8, dock. Dòng phụ "Mục tiêu: ..." thay vì "Toán 8 · gia sư" (giới hạn dữ liệu) |
| PH03 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Có "Tạo mới", chip "1 đề nghị chờ", chip T2-CN, 3 ô, 2 nút. Mô tả lặp đã bỏ. Nhỏ: dòng "Không chọn" thay cho giờ rảnh; dòng lịch sử là thẻ cao có link "Xem lớp", Figma là hàng gọn; thiếu bản nháp "Nhập tiếp" (seed) |
| PH04 | 3 | 4 | 4 | 3 | 3 | 4 | 4 | CẦN SỬA | Cải thiện nhẹ | Bộ tăng giảm "2 buổi/tuần · 8 buổi/chu kỳ", 90 phút chọn sẵn, chip phạm vi, thanh bước. Còn: ô ngày vẫn là input trơn lồng trong khung, icon lịch lệch ngoài ô; thanh dưới là một tờ trắng bo đè lên tiêu đề mục 03 và mất dòng tóm tắt "8 buổi · 90 phút · Trần..."; chưa thấy mục 03 và 04 |
| PH05 | 4 | 4 | 4 | 3 | 4 | 4 | 3 | CẦN SỬA | Cải thiện nhẹ | Đã có "Bản đang lưu", chip T2-CN, thanh dưới 2 nút + "Tổng tối đa chu kỳ 8 buổi", tiêu đề "Xem lại nhu cầu". Còn: thiếu StudentChip và chip "Lớp 8" ở header, nút vẫn là "Tìm gia sư" (Figma: "Xác nhận & Tìm gia sư"), hai chip trạng thái xếp dọc tốn chỗ, khung mục tiêu và 3 ô không có viền khối như Figma, hàng giờ rảnh là chữ "Không chọn" thay vì chip |
| PH06 | 4 | 4 | 4 | 3 | 4 | 3 | 3 | CẦN SỬA | Cải thiện lớn (LỆCH NẶNG -> CẦN SỬA) | Danh sách thẻ đúng cấu trúc: chip lọc có đếm, Notice "Học phí khớp", thẻ có giá, "Khớp đủ 8 buổi", chip T2-CN, "Xem hồ sơ". Lỗi: avatar hiện "[G" (không bỏ ngoặc vuông, trái quyết định 15/12), giờ thẻ GS-2 hiện **00:00-01:30** (lệch múi giờ), giờ thẻ GS-1 vỡ hai dòng "18:00-19:30 · 19:30-21:00"; tiêu đề nhóm thừa "Danh sách lọc không dùng AI"; thiếu "Khớp ưu tiên"/"Tiết kiệm" |
| PH08 (so PH09) | 3 | 4 | 3 | 3 | 2 | 3 | 3 | CẦN SỬA | Cải thiện nhẹ so với "không so được" | Lề lệch: BrandHeader và tiêu đề thụt 32px, chip học sinh và thẻ 16px; chip học sinh kéo dài hết bề ngang; không có dock (Figma: dock, mục "Tìm gia sư"); thiếu nút lùi/eyebrow; có thêm dòng "Nhu cầu: ..." và đoạn mô tả không có trong Figma; thẻ thiếu vòng giờ, nút "Rút đề nghị", tên gia sư; chip "Đã chốt (0)" ổn |
| CL01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Vòng 1/8 không cắt, washi nhận xét, thẻ thỏa thuận, dock nút giữa cam. Nút "Xem nhật ký buổi học" nằm dưới thẻ thỏa thuận và bị dock che trong ảnh (cuộn được) |
| CL02 | 4 | 4 | 4 | 4 | 3 | 4 | 4 | CẦN SỬA | Cải thiện nhẹ | Đã có link "Thỏa thuận lớp >" và dấu ">" cuối hàng, giờ 18:00. Còn lỗi cũ: hàng "Buổi tiếp theo" ô ngày T6 18 dính đáy trái, giờ ở trên cùng (không căn giữa dọc); hàng bị dock che, chưa thấy nhãn trạng thái |
| COM01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Tiêu đề cụ thể, dòng phụ hướng dẫn, chip có đếm. Chỉ 1 thông báo nên nửa dưới trống (seed); chưa thấy nhóm "Trước đó" |
| GS01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Thẻ cam vòng 48h, nút "Xem & Trả lời đề nghị", bento, buổi dạy sắp tới 18:00-19:30, dock gia sư. Nhỏ: "Thông báo mới" ngoài Figma, dòng phụ lặp giờ "Chưa đọc, 03:32 15/12/2026" |
| GS02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Chip "Đã xác thực", thẻ học phí, nút "Sửa", dock. Nhỏ: icon tài liệu nằm riêng một dòng trong thẻ minh chứng; nút "Xem minh chứng" thay "Nộp phiên bản mới" (giữ ở GS03) |
| GS04 | 3 | 4 | 4 | 3 | 3 | 4 | 4 | CẦN SỬA | Cải thiện nhẹ | Hết trạng thái rỗng, chip xanh 7 ngày, "7 ngày / tuần", nút "Lưu lịch". Còn: mỗi ngày một khối riêng (Thứ 2...Thứ 5...) cao khoảng 280px thay vì gộp nhóm "Thứ 2, Thứ 4, Thứ 6" như Figma nên trang rất dài; chip giờ to hơn Figma, không có nút nét đứt "+ Thêm khung giờ rảnh"; hàng chip dính sát mép trên thẻ (lỗi cũ chưa sửa); mục 02 "Phân bổ 4 tuần" nằm quá xa |
| GS05 (chi tiết) | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Thẻ cam có vòng 48h, hàng 3 ô Chu kỳ/Học phí/Tổng dự kiến, chip T5, CN, lưới 4 tuần, nút Từ chối/Chấp nhận, lề đúng. Nhỏ: chip "Còn 48h" lặp với vòng và dòng hạn; "còn 1 ngày" mâu thuẫn "48h" (thực tế 2 ngày); Notice ẩn tên học sinh bị thanh dưới che trong ảnh đầu (cuộn được) |
| GS06 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Giữ nguyên | Header, chip tab, "2/20 đang dùng", Notice, dock, nút "Tải tệp". Seed vẫn chỉ có 2 hàng "Sẵn sàng", chưa có Xem lại/Đang xử lý/Lỗi để so |

## Màn không có frame Figma (nhận xét chất lượng)

| Màn | Nhận xét |
|---|---|
| GS05list | Lề 16px đã đồng nhất với GS05, có nút lùi và dock "Đề nghị". Thẻ có chip trạng thái màu đúng. Nhược: 3 thẻ cùng tiêu đề "[DEMO] Practice grade eight algebra" và đoạn chữ dài lặp ngày giờ; link "Xem đề nghị"/"Xem lớp" cách xa nội dung, thẻ cao, thiếu tên gia sư |
| GS03 | Lề đã đúng, có dock. Chip "Minh chứng đã kiểm duyệt · Không công khai" vẫn vỡ 2 dòng; khối "Trạng thái / Đã duyệt", chip "Đã xác minh" và 2 đoạn chú giải rời thẻ, lặp nội dung GS02; khoảng trống lớn bên dưới |
| PH10 | Sạch, lề đúng, chip học sinh, tab thời gian, Notice, 2 ô chỉ số, danh sách trạng thái có nhãn màu. Nhỏ: dòng "Kỳ từ ... Cập nhật đến 03:33 15/12/2026" vỡ 2 dòng; nhãn và mô tả lặp ("Vắng" / "Vắng (đã xác nhận)"); không có dock (màn con) |
| COM02 (Tài khoản) | Có dock. Hàng menu vẫn cao không đều, chữ lệch lên trên (khoảng trắng dưới chữ), thiếu chữ chào; thiếu lề bên trên (tiêu đề sát mép), không có header thương hiệu; trống lớn bên dưới |
| COM03 (Hỗ trợ) | Không còn mã thô. Hai hàng chip xếp chồng, trạng thái rỗng chỉ có Notice; nút đáy bám mép, không dock (màn con). Chấp nhận |
| COM04 (Quyền dữ liệu) | Notice rõ, nội dung pháp lý đúng. 3 thẻ lặp nút "Yêu cầu xóa" khối lớn; nên gọn hơn |
| CLt-list | Dock gia sư đúng, nút "Lịch rảnh", giờ buổi tới 18:00-19:30 đúng. Hai thẻ có link "Xem lớp" lặp, thẻ cao |
| CL01t | Như CL01. "Học liệu >" là một link lẻ phía trên tab với khoảng trống thừa; thẻ thỏa thuận bị dock che |
| CL02t | Như CL02. Tên môn vẫn là "lớp Toán 8 đại số" (chữ "lớp" viết thường, 2 chỗ), lỗi căn hàng "Buổi tiếp theo" chưa sửa |
| COM01t | Sạch, 2 thông báo, dock. Hai thông báo trùng tiêu đề "Học liệu đã trích xuất, cần kiểm tra đoạn nguồn" (seed); icon lịch cho học liệu lạc nghĩa |
| PH10t | Không chụp thấy khác biệt đáng kể so với PH10 (chưa mở rộng đánh giá) |

## Mã thô, lỗi dev, cắt nội dung, dock
- Mã thô: không còn chuỗi `a6176f26` hay enum/id trên mọi ảnh. "OP-25" ở GS01 theo Figma, giữ.
- Toast lỗi dev: không có ở ảnh nào.
- Giờ buổi học: 18:00-19:30 ở CL02, CL02t, GS01, CLt-list, GS05 đúng. **Ngoại lệ PH06**: thẻ [DEMO] GS-2 hiển thị "00:00-01:30" và GS-1 hiển thị thêm "19:30-21:00" (xem hồi quy).
- Nội dung bị thanh dưới che: PH04 (tiêu đề mục 03), CL02 (hàng "Buổi tiếp theo"), CL01/CL01t (nút nhật ký, thẻ thỏa thuận), GS05 (Notice ẩn tên). Phần lớn là cuộn được; riêng PH04 thanh dưới là tờ trắng bo che cả vùng.
- Dock: có ở mọi màn cấp cao. PH08 (tương ứng PH09) thiếu dock so với Figma.
- Lề: 16px nhất quán ở hầu hết màn. Còn lệch ở PH08 (header 32px, chip 16px).

## Danh sách sửa (màn dưới ngưỡng)

**PH04**
1. Ô "Ngày bắt đầu chu kỳ": thành khối có icon lịch nằm trong ô, giá trị mặc định là ngày bắt đầu gợi ý thay vì "dd/mm/yyyy".
2. Thanh dưới: bỏ nền trắng bo trải hết, hiện dòng tóm tắt thật, thêm padding đáy để mục 03 và 04 cuộn qua thanh.

**PH05**
1. Thêm StudentChip + chip "Lớp 8" ở đầu thẻ; gộp "Bản đang lưu" và "Đã xác nhận" thành một hàng.
2. Đổi nút thành "Xác nhận & Tìm gia sư"; hàng giờ rảnh dạng chip xanh; dòng "Chưa phát sinh chi phí" kèm biểu tượng khiên.

**PH06**
1. Avatar bỏ tiền tố `[...]` trước khi lấy chữ cái (hiện "[G"); sửa múi giờ hiển thị giờ rảnh của GS-2 (00:00-01:30 phải là 18:00-19:30 giờ VN) và không để giờ vỡ dòng (rút gọn hoặc chip).
2. Bỏ dòng "Danh sách lọc không dùng AI · Chưa giữ chỗ" khỏi giữa trang (đưa vào Notice nếu bắt buộc); thêm nhãn "Khớp ưu tiên"/"Tiết kiệm" nếu dữ liệu có.

**PH08 (so PH09)**
1. Header theo Figma: eyebrow + tiêu đề cỡ lớn + FilterChips, chip học sinh cùng cỡ như màn khác, một lề 16px; thêm dock "Tìm gia sư".
2. Bỏ dòng "Nhu cầu: ..." và đoạn mô tả; thẻ cam theo mẫu: vòng giờ, tên gia sư + giá, nút "Rút đề nghị" và "Xem chi tiết đề nghị >".

**CL02**
1. Căn giữa dọc ô ngày với khối giờ ở hàng "Buổi tiếp theo" (lỗi tồn tại từ vòng 1).
2. Thêm padding đáy cuộn; tên môn chuẩn hóa "Lớp Toán 8 đại số" (CL02t).

**GS04**
1. Gộp các ngày có cùng khung giờ thành nhóm ("Thứ 2, Thứ 3...") thay vì mỗi ngày một khối cao; thêm nút nét đứt "+ Thêm khung giờ rảnh"; thu chip giờ về cỡ Figma.
2. Thêm padding trên cho hàng chip ngày (đang chạm mép thẻ).

## Vấn đề chung
1. **Căn dọc hàng có ô ngày** (CL02, CL02t): lỗi lặp 3 vòng liên tiếp, nên chuẩn hóa `SessionRow` một lần.
2. **Thanh dưới che nội dung** ở PH04 và các màn có thanh dính: thiếu padding đáy vùng cuộn.
3. **Chuẩn hóa avatar chữ cái** ở mọi nơi dùng chung (PH06 còn "[G").
4. **Múi giờ giờ rảnh gia sư** hiển thị lệch ở PH06 (00:00-01:30), trong khi buổi học đã đúng 18:00. Kiểm tra hàm định dạng giờ rảnh (UTC so với VN) và seed của GS-2.
5. **Lề hai kiểu** còn ở PH08.
6. **Seed**: bé A2 được chọn ở PH01/PH03/COM01 không có lớp và chỉ có 1 thông báo nên các màn trông thưa; đề nghị chụp với bé A1 (có lớp, buổi, nhận xét) để so Figma đúng hơn. GS06 thiếu học liệu ở các trạng thái Xem lại/Đang xử lý/Lỗi; thiếu bản nháp nhu cầu ở PH03.
7. **Nội dung lặp** ở GS05list, COM04, COM01t (thẻ trùng tiêu đề); chấp nhận được nhưng nên giảm.
8. Giữ nguyên các điểm tốt: dock, lề 16px, Notice vạch trái, chip học sinh, không còn toast dev và mã thô.

## Hồi quy so với vòng 2
- **PH06 avatar "[G"**: chữ cái đầu lấy từ chuỗi còn dấu ngoặc vuông (mâu thuẫn quyết định 15/12 "bỏ tiền tố trong ngoặc vuông"). Ở vòng 2 màn này chưa có thẻ gia sư nên không so được; tính là lỗi mới xuất hiện cùng danh sách.
- **PH06 giờ 00:00-01:30**: xuất hiện cho GS-2, trái với buổi học 18:00 đã được sửa.
- Không có hồi quy điểm ở màn ĐẠT vòng 2 (PH01, CL01, COM01, GS01, GS02, GS06 giữ ĐẠT).
