# Nghiệm thu giao diện vòng 2, 15/12/2026 (sau U2c và seed demo phong phú)

Người rà: PM nghiệm thu (agent). Ảnh app: `docs/ai/acceptance/ui-2026-12-15b/*-app.png` (390x844, Expo web). Ảnh Figma: `docs/ai/acceptance/ui-2026-12-14/<MÃ>-figma.png`. Thang điểm, cột và ngưỡng giữ nguyên báo cáo vòng 1 (`report-2026-12-15-ui.md`): mỗi mục 0-5 (BC bố cục, MÀU, CHỮ, TP thành phần, KC khoảng cách, CC câu chữ và trạng thái, IC icon và minh họa). **ĐẠT** khi mọi mục từ 4 trở lên. **LỆCH NẶNG** khi BC hoặc TP từ 2 trở xuống. Còn lại **CẦN SỬA**.

Không trừ điểm theo quyết định Manager 15/12: tên gia sư và tên tệp minh chứng không có trong API, bài tập tuần ngoài P0, màu nút chính `#B04D0A` (FK-16), tiền tố `[DEMO]` trong dữ liệu seed.

## Tóm tắt
- Màn có frame Figma so được: **14** (PH01, PH02, PH03, PH04, PH05, PH06, CL01, CL02, COM01, GS01, GS02, GS04, GS05 chi tiết, GS06). PH08 không so được (ảnh là danh sách "Đề nghị đã gửi", frame là màn "Gửi đề nghị").
- **ĐẠT: 6/14** (PH01, CL01, COM01, GS01, GS02, GS06). Vòng 1: 0/11. Số màn so được tăng vì ảnh vòng này chụp đúng màn chi tiết GS05 và thêm PH05, PH06.
- LỆCH NẶNG: 1/14 (PH06). CẦN SỬA: 7/14. Vòng 1 có 3 LỆCH NẶNG trên 11 màn: PH02, PH04, CL01 đều thoát khỏi mức này.
- Tiến bộ rõ: toast lỗi dev biến mất; dock có mặt ở mọi màn cấp cao (PH01-03, PH10, CL02, GS01-04, GS06, COM01-02); lề ngang ở PH10 và COM đã đúng; tab Tiến độ CL01 có padding, có nhận xét gia sư và dòng thỏa thuận; PH04 có chip phạm vi, chip gợi ý mục tiêu, chip học sinh, thanh bước; GS01 có thẻ cam vòng 39h; COM01 có tiêu đề cụ thể; seed có nhu cầu đang hoạt động (PH03) và đề nghị chờ (PH01, GS01, GS05).

## Bảng điểm

| Mã | BC | MÀU | CHỮ | TP | KC | CC | IC | Kết luận | So vòng 1 | Ghi chú chính |
|---|---|---|---|---|---|---|---|---|---|---|
| PH01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Có chip "1 đề nghị chờ", phiếu buổi học rỗng đã có trạng thái rõ, bento và dock đúng. Còn thêm khối "Việc đang chờ" ngoài Figma, không nghiêm trọng |
| PH02 | 4 | 4 | 4 | 3 | 4 | 4 | 3 | CẦN SỬA | Cải thiện (LỆCH NẶNG -> CẦN SỬA) | Đã bỏ nút "Quay lại", có dock, avatar chữ cái đúng (C, S). Thiếu vòng tiến độ ở avatar, dòng phụ "Toán 8..." thành "Mục tiêu: ..."; thẻ nét đứt "Thêm hồ sơ con" và nhóm "Cài đặt tài khoản" không thấy (nằm dưới cuộn, danh sách 4 con quá dài) |
| PH03 | 4 | 4 | 4 | 3 | 4 | 3 | 4 | CẦN SỬA | Cải thiện | Đã có thẻ "Đang hoạt động" xanh với 3 ô Nhịp học/Thời lượng/Ngân sách, nút Tìm gia sư và Xem đề nghị. Thiếu nút "Tạo mới" ở header và chip "1 đề nghị chờ"; thiếu chip T2-CN và giờ rảnh; đoạn mô tả dài lặp lại 3 ô trên; dòng lịch sử là thẻ lớn thay vì hàng gọn |
| PH04 | 3 | 4 | 4 | 3 | 3 | 3 | 3 | CẦN SỬA | Cải thiện (LỆCH NẶNG -> CẦN SỬA) | Có chip phạm vi, chip gợi ý, chip học sinh, thanh bước, nút lùi. Còn: bộ tăng giảm không hiện số buổi (chữ "Chọn số buổi mỗi tuần"), chưa chọn sẵn 90 phút, ô ngày là input trơn với icon lệch ngoài ô, dòng tóm tắt thanh dưới là "0 buổi · ... phút" (giữ chỗ lộ ra), thanh dưới che tiêu đề mục 03, chưa thấy mục 03 và 04 |
| PH05 | 3 | 4 | 4 | 3 | 3 | 4 | 3 | CẦN SỬA | Mới (không có ở vòng 1) | Thiếu chip "Bản đang lưu", chip chu kỳ ngày; dòng T2-CN không chọn (dữ liệu không có); thanh dưới chỉ có "Tìm gia sư", thiếu "Sửa lại" và dòng tổng tối đa; đoạn dẫn "Kiểm tra lại..." thừa; tiêu đề vẫn là "Nhu cầu đã xác nhận" |
| PH06 | 2 | 4 | 3 | 2 | 3 | 3 | 2 | LỆCH NẶNG | Mới | Ảnh là màn giới thiệu chữ ("Tìm gia sư phù hợp" lặp 2 tiêu đề, 2 đoạn dài, khoảng trống lớn, nút "Xem danh sách lọc theo điều kiện") thay vì danh sách thẻ gia sư (chip lọc, thẻ có avatar, giá, T2-CN, "Khớp đủ 8 buổi"). Header cũng khác (nền be rời, không có tiêu đề cỡ lớn) |
| CL01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (LỆCH NẶNG -> ĐẠT) | Thân tab có lề, vòng 2/8 không bị cắt, thẻ "Nhận xét của gia sư" có washi, dòng thỏa thuận đúng khuôn, dock nút giữa cam, không còn toast dev. Thiếu nút "Xem nhật ký buổi học" và bài tập tuần (ngoài P0) |
| CL02 | 4 | 4 | 4 | 4 | 3 | 4 | 4 | CẦN SỬA | Cải thiện nhẹ | Đã bỏ mô tả và link thừa, có dock, có chip học sinh, dải tuần đúng. Còn hàng "Buổi tiếp theo": ô ngày T6 18 dính đáy trái còn giờ ở trên cùng (lệch căn dọc, lỗi cũ chưa sửa); hàng này bị che bởi dock nên không thấy hết; thiếu link "Thỏa thuận lớp" ở tiêu đề nhóm và dấu ">" cuối hàng |
| COM01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Tiêu đề cụ thể ("Có đề xuất đổi lịch, cần bạn trả lời"), dòng phụ hướng dẫn hành động, không còn lặp giờ. Nhỏ: chỉ có nhóm "Hôm nay" (không có "Trước đó"), icon đồng hồ cho "bài soạn" hơi lạc nghĩa |
| GS01 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Thẻ cam vòng 39h, nút "Xem & Trả lời đề nghị", bento "Hồ sơ xác thực / Lịch dạy", buổi dạy sắp tới, dock gia sư đúng, hết toast. "Ẩn tên HS (OP-25)" giống hệt Figma nên không trừ. Nhỏ: khối "Thông báo mới" ngoài Figma có hai dòng trùng tiêu đề, dòng phụ "Chưa đọc, 02:52 15/12/2026" lặp giờ |
| GS02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Có dock, bỏ "Quay lại", chip "Đã xác thực", thẻ Học phí và thẻ minh chứng đúng, nút "Sửa" đúng. Khối avatar + tên + mã và tên tệp là giới hạn dữ liệu (không trừ). Nhỏ: icon tài liệu nằm riêng một dòng trong thẻ minh chứng, nên đặt cạnh dòng chữ |
| GS04 | 4 | 4 | 4 | 3 | 3 | 3 | 3 | CẦN SỬA | Cải thiện | Bỏ "Quay lại", có dock, nút "Lưu lịch" đúng. Hàng chip T2-CN dính sát mép trên thẻ (thiếu padding, chip chạm viền); chip đều chưa chọn, "0 ngày / tuần", "0 khung" ở cả 4 tuần; Notice cam "có ngày khác mẫu tuần" mâu thuẫn với dữ liệu rỗng; thiếu khối giờ theo nhóm ngày; Notice ngoài Figma |
| GS05 (chi tiết) | 3 | 4 | 4 | 3 | 3 | 4 | 3 | CẦN SỬA | Mới (vòng 1 không so được) | Đã có đúng chi tiết: nút lùi, thẻ trạng thái, thẻ 8 buổi (Tuần 1-4), Notice ẩn tên học sinh, thanh Từ chối / Chấp nhận. Lệch: thẻ đầu là xanh nhạt thay vì cam có vòng 42h; thiếu hàng 3 ô Chu kỳ/Học phí/Tổng dự kiến và chip T2-CN; thiếu chip "Còn Nh"; lề trong 32px dày gấp đôi (nội dung thụt so với tiêu đề); mục tiêu từ phụ huynh bị thanh dưới che |
| GS06 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Cải thiện (CẦN SỬA -> ĐẠT) | Có chip hồ sơ ở header, chip "Tổng quan lớp / Học liệu", dock, nút "Tải tệp", hàng có nhãn "Sẵn sàng" màu, Notice đúng. Seed chỉ có 2 hàng cùng tên và cùng trạng thái, không so được các trạng thái Xem lại / Đang xử lý / Lỗi (giới hạn seed) |

## Màn không có frame hoặc không so được (nhận xét chất lượng)

| Màn | Nhận xét |
|---|---|
| PH08 (Đề nghị đã gửi) | Frame Figma là màn "Gửi đề nghị", không so được. Danh sách đủ dùng: chip lọc có đếm, thẻ cam. Lỗi: lề lệch (chip học sinh ở 16px, tiêu đề và thẻ ở 32px), thiếu nút lùi, không có dock, khoảng trống đáy |
| GS05list | Có nút lùi, dock "Đề nghị" đúng. Lề 32px giống GS05. Thẻ "Đã chốt lớp" dùng tên seed có chuỗi `a6176f26` (nhãn seed, chấp nhận nhưng nên ẩn khỏi demo); mỗi thẻ có 2 đoạn chữ dài lặp ngày giờ |
| GS03 (Minh chứng và xác minh) | Lề 32px, khác thẻ ở GS02. Khối "Trạng thái / Đã duyệt", chip, 2 đoạn chú giải rời khối thẻ, nhìn như bản nháp; chip "Minh chứng đã kiểm duyệt · Không công khai" vỡ 2 dòng |
| PH10 (Tiến trình học) | Lề ngang đã đúng, chip học sinh, tab thời gian, Notice, 2 ô chỉ số, danh sách trạng thái có nhãn màu. Sạch, không còn tràn lề. Nhỏ: dòng "Kỳ từ ... Cập nhật đến 02:53 15/12/2026" dài, vỡ 2 dòng |
| COM02 (Tài khoản) | Dock đúng. Hàng menu cao không đều (khoảng trắng dưới chữ), icon đặc to hơn chữ, thiếu chữ chào hay ảnh; khoảng trống lớn ở dưới |
| COM03 (Hỗ trợ) | Thẻ vụ việc đọc được, nhãn "Đang xử lý". Hai hàng chip lọc xếp chồng; dòng chứa `a6176f26` (mã seed) trong thân thẻ; nút đáy "Tạo yêu cầu hỗ trợ" rộng gần sát mép, không có dock |
| COM04 (Quyền dữ liệu) | Notice rõ, nội dung pháp lý giữ đúng. Năm thẻ lặp nút "Yêu cầu xóa hồ sơ con" giống nhau; nên là danh sách gọn có nút nhỏ |
| CLt-list, CL01t, CL02t, COM01t, PH10t | Chế độ gia sư, Figma không vẽ. CLt-list sạch, dock gia sư đúng, nhưng 2 thẻ "Đã kết thúc" có nút "Xem lớp" lặp. CL01t: có "Học liệu >" như một liên kết lẻ trên tab; thẻ thỏa thuận bị dock che. CL02t: tên môn bị rút thành "lớp Toán 8 đại số" (chữ "lớp" viết thường đầu dòng), cùng lỗi căn hàng như CL02. COM01t: sạch, 8 thông báo; hai dòng "Lịch học đã được đổi" trùng tiêu đề, icon đồng hồ cho "Lớp học đã kết thúc" lạc nghĩa. PH10t: bản gia sư tương đương PH10 |

## Mã thô, lỗi dev, cắt nội dung (cần lưu ý)
- Mã thô: **không còn** mã nghiệp vụ kiểu enum hay id trên màn chính. "OP-25" xuất hiện ở GS01 nhưng Figma cũng vẽ vậy (không trừ). Còn chuỗi `a6176f26` do seed đặt trong tên (GS05list, COM03, CL01 phần nhận xét, CL01t): chấp nhận theo quyết định nhưng nên bỏ khỏi seed demo vì xuất hiện ở 4 ảnh.
- Giờ buổi học hiển thị **02:00-03:30** ở CL02, CL02t, GS01, CLt-list ("Buổi tới: Thứ 3, 15/12/2026, 02:00-03:30"). Buổi học lúc 2 giờ sáng giờ VN là bất thường cho demo; cần kiểm tra seed dùng UTC hay hiển thị sai múi giờ (so Figma 18:00-19:30). Đây có thể là lỗi dữ liệu hoặc lỗi hiển thị, chuyển Manager xác định.
- Toast lỗi dev: không còn thấy ở bất kỳ ảnh nào.
- Cắt nội dung: các ảnh cuộn bị cắt bởi dock là bình thường. Cắt do thanh dưới đè lên nội dung quan trọng còn ở PH04 (mục 03), GS05 (mục tiêu của phụ huynh), CL02 (hàng "Buổi tiếp theo").
- Dock: có ở mọi màn Figma có dock. Màn con (PH04, PH05, PH06, GS05, GS05list, COM03, COM04, PH10) dùng thanh dưới riêng hoặc không có, đúng với Figma ở PH04, PH05, GS05.

## Danh sách sửa (màn dưới ngưỡng)

**PH06 (LỆCH NẶNG)**
1. Thay màn giới thiệu bằng danh sách thẻ gia sư theo Figma: chip lọc (Tất cả (N), Giá thấp -> cao, Có kinh nghiệm), thanh "Học phí khớp", thẻ có avatar, giá, "Khớp đủ N buổi", T2-CN. Nếu danh sách đã có ở bước sau nút "Xem danh sách lọc theo điều kiện", gộp hai bước và bỏ tiêu đề lặp.
2. Dùng header chuẩn (tiêu đề cỡ lớn, chip học sinh) và gộp 2 đoạn mô tả thành một Notice ngắn.

**PH02**
1. Thêm `ProgressRing` vào avatar và dòng phụ "Toán 8 · ..." theo Figma.
2. Đảm bảo `DashedAddCard` "+ Thêm hồ sơ con khác" và nhóm "Cài đặt tài khoản" có mặt (kiểm tra danh sách 4 con làm chúng nằm quá thấp; có thể gấp bớt hoặc dùng seed 1-2 con khi chụp).

**PH03**
1. Thêm nút "Tạo mới" ở header, chip "1 đề nghị chờ" ở cuối tiêu đề nhóm, dòng T2-CN và giờ rảnh trong thẻ hoạt động.
2. Bỏ đoạn mô tả lặp 3 ô; đưa dòng lịch sử về hàng gọn (tiêu đề, gia sư/ngày, nhãn "Đã chốt").

**PH04**
1. Bộ tăng giảm hiện "N buổi/tuần" và "M buổi / chu kỳ"; mặc định chọn 90 phút; ô ngày bắt đầu là khối có icon trong ô.
2. Thanh dưới hiện dòng tóm tắt thật, không hiện "0 buổi · ... phút" (ẩn dòng khi chưa đủ dữ liệu); thêm padding đáy để mục 03, 04 cuộn qua thanh.

**PH05**
1. Thêm chip "Bản đang lưu", chip chu kỳ ngày, dòng giờ rảnh dạng chip xanh, thanh dưới 2 nút "Sửa lại" + "Xác nhận & Tìm gia sư" và dòng "Tổng tối đa chu kỳ".
2. Bỏ đoạn dẫn thừa hoặc đưa vào Notice; đổi tiêu đề thành "Xem lại nhu cầu".

**CL02**
1. Căn lại hàng "Buổi tiếp theo": ô ngày căn giữa dọc với khối giờ, thêm dấu ">" cuối hàng.
2. Thêm link "Thỏa thuận lớp >" ở tiêu đề nhóm; thêm padding đáy cho cuộn để hàng không bị dock che.

**GS04**
1. Thêm padding trong thẻ chip ngày (chip chạm mép trên). Seed cần có lịch rảnh mẫu để thấy chip xanh và khung giờ nhóm theo ngày.
2. Notice "có ngày khác mẫu tuần" chỉ hiện khi dữ liệu thật khác mẫu; hiện đang mâu thuẫn với "0 khung".

**GS05 chi tiết**
1. Thẻ đầu theo Figma: nền cam khi sắp hết hạn, vòng đếm giờ, hàng 3 ô Chu kỳ / Học phí / Tổng dự kiến, chip T2-CN, chip "Còn Nh".
2. Sửa lề (nội dung thụt 32px so với tiêu đề); thêm padding đáy để mục tiêu của phụ huynh hiển thị đủ phía trên thanh Từ chối/Chấp nhận.

## Vấn đề chung
1. **Lề không nhất quán**: PH08, GS03, GS05, GS05list dùng lề trong 32px (dày gấp đôi), còn màn khác 16px. Dùng `ScreenContainer` một lề duy nhất.
2. **Thanh dưới che nội dung cuối** ở PH04, GS05, CL02: thiếu padding đáy cho vùng cuộn.
3. **Căn dọc hàng có ô ngày/avatar** lệch (CL02, CL02t); cần chuẩn hóa `SessionRow`.
4. **Giờ buổi học 02:00-03:30** xuất hiện ở nhiều màn (xem trên): kiểm tra múi giờ seed và hiển thị.
5. **Dữ liệu seed chứa chuỗi `a6176f26`** ở 4 ảnh; nên làm sạch trong seed demo.
6. **Seed vẫn chưa phủ**: lịch rảnh gia sư rỗng (GS04), học liệu chỉ trạng thái "Sẵn sàng" (GS06), hồ sơ gia sư không có giờ T2-CN ở PH03/PH05. Nên bổ sung ca seed cho vòng 3 (lịch rảnh mẫu, 1 học liệu "Xem lại").
7. **Trạng thái đã tốt, giữ nguyên**: header thương hiệu, chip học sinh, dock, Notice vạch trái, nhóm theo ngày, tiêu đề thông báo cụ thể, avatar chữ cái đầu sau khi bỏ tiền tố ngoặc, không còn toast dev.
