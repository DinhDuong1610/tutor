# Nghiệm thu giao diện lượt đầu, các màn P0 còn lại, 15/12/2026

Người rà: PM nghiệm thu (agent). Ảnh: `docs/ai/acceptance/ui-2026-12-15-rest/*.png` (390px, Expo web), đã mở đủ 21 ảnh cho 18 mã. Thang điểm và ngưỡng như `report-2026-12-15e-ui.md`: BC, MÀU, CHỮ, TP, KC, CC, IC từ 0-5; ĐẠT khi mọi mục từ 4; LỆCH NẶNG khi BC hoặc TP từ 2 trở xuống; còn lại CẦN SỬA. Chưa đối chiếu frame Figma v2 từng màn (không có ảnh Figma kèm); chấm theo spec, quy ước chung và chất lượng nhìn. Không trừ điểm: "[DEMO]", "[DEMO SMOKE]", tiền tố/mã smoke tiếng Anh trong nội dung tự nhập.

## Tóm tắt
- **ĐẠT: 11/18** (AUTH02, AUTH03, AUTH06, PH09, PH10, CL04, CL06, COM02, COM03, GS03, GS07).
- CẦN SỬA: 6 (AUTH01, AUTH04, AUTH05, CL03, CL05, COM04). LỆCH NẶNG: 1 (PH07).
- Mã thô / enum / mã lỗi tiếng Anh trong chữ giao diện: không thấy, ngoại trừ "embedding" (COM04-detail). Quyền: COM04 phụ huynh không có nút xóa STUDENT, có hướng dẫn gửi yêu cầu hỗ trợ (đúng FK-17); GS03/GS07 đúng vai gia sư.

## Bảng điểm

| Mã | BC | MÀU | CHỮ | TP | KC | CC | IC | Kết luận | Ghi chú |
|---|---|---|---|---|---|---|---|---|---|
| AUTH01 | 4 | 4 | 4 | 3 | 4 | 4 | 3 | CẦN SỬA | Hai thẻ vai trò dùng cùng icon, chưa có trạng thái chọn nào nên không biết đang chọn vai nào; ô nhập và checkbox ổn, nút 48px+ |
| AUTH02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Chưa có token nên hiện form gửi lại liên kết "có hạn 30 phút", icon thư rõ, có lối về đăng nhập. Chưa chụp được trạng thái liên kết hết hạn/không hợp lệ riêng |
| AUTH03 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Đủ trường, nút mắt, "Quên mật khẩu?" và "Tạo tài khoản". Nhỏ: nửa dưới trống |
| AUTH04 | 4 | 4 | 4 | 3 | 3 | 3 | 4 | CẦN SỬA | Nút "Quay lại" tràn sát hai mép màn, dính vào đáy header, thừa vì đã có "Quay lại đăng nhập"; mô tả header 2 dòng sát mép bo |
| AUTH05 | 4 | 4 | 4 | 3 | 3 | 3 | 4 | CẦN SỬA | Trạng thái liên kết không hợp lệ rõ (thẻ lỗi + "Yêu cầu liên kết mới"), nhưng cùng lỗi nút "Quay lại" tràn mép và lặp với "Quay lại đăng nhập" |
| AUTH06 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Hai mục 01/02, chip "Thiết bị này", ngày giờ đủ, cảnh báo đổi mật khẩu. Nhỏ: nút "Đăng xuất tài khoản" sát dòng "Hết hạn" |
| PH07 | 1 | 4 | 4 | 1 | 4 | 3 | 3 | **LỆCH NẶNG** | Chỉ chụp được trạng thái lỗi "Không tải được dữ liệu"; không có hồ sơ gia sư nào để nghiệm thu. Header thanh be nền khác các màn khác |
| PH09 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Chip lọc có đếm, vòng 47h, "Rút đề nghị", dock. Nhỏ: "[DEMO] GS-1" là tên giả; header có back + logo + chip con hơi chật |
| PH10 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Thông báo không suy ra học lực, nhãn trạng thái có màu và icon, tiếng Việt đủ. Nhỏ: "Tỷ lệ cập nhật đủ xác nhận" xuống nhiều dòng trong ô hẹp |
| CL03 | 4 | 4 | 4 | 4 | 4 | 3 | 4 | CẦN SỬA | Form đổi lịch ĐẠT (chip Đổi lịch/Hủy buổi, 2 notice, thanh gửi dính không che chữ khi cuộn). Nhưng danh sách (CL03-list): tab "Chờ phản hồi" báo "Lớp chưa có đề nghị đổi lịch hoặc học bù nào" trong khi smoke đã có 2 đề nghị APPLIED; chưa có ảnh tab "Tất cả" để chứng minh hiển thị |
| CL04 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Chip "Đã công bố", "Phụ huynh đã xác nhận", bản 1, lịch sử bản, nút "Tạo bản sửa mới" dính đáy không che nội dung cuối (cuộn được). Chữ tiếng Anh là dữ liệu smoke |
| CL05 | 4 | 4 | 3 | 4 | 4 | 4 | 3 | CẦN SỬA | Tiêu đề bị cắt "Xác nhận th..." và dòng phụ "Thứ 6, 11/12/2..." do chip trạng thái chiếm chỗ; dải sọc cam trang trí đè mép thẻ "Nhật ký chuyên môn" trông như lỗi hiển thị. Nội dung, trạng thái xác nhận, phản hồi 1 lần đúng |
| CL06 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Mục tiêu, hoạt động 90 phút, bài tập về nhà "Chưa có" có giải thích, nguồn học liệu. Nhỏ: tiêu đề tên lớp dài sát mép phải |
| COM02 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Hai tab, lọc Tất cả/Đang mở/Đã xong, thẻ có trạng thái "Đang xử lý", nút tạo dính đáy. Nhỏ: nút tạo có dấu ">" không cần |
| COM03 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Phân loại, thời gian, trạng thái rỗng rõ, có đếm ký tự và cảnh báo thông tin nhạy cảm. COM03-new: chip nhóm vấn đề, danh sách lớp kèm trạng thái "(Đã kết thúc)/(Đang học)", thanh gửi dính; nhỏ: "Khác" chiếm cả hàng, tick trong chip chọn rất nhỏ |
| COM04 | 4 | 4 | 3 | 4 | 4 | 3 | 4 | CẦN SỬA | Màn phụ huynh: STUDENT hướng dẫn sang hỗ trợ đúng FK-17, nhưng 3 thẻ lặp cùng câu; nút "Yêu cầu xóa tài khoản của tôi" vẫn hiện khi vừa ghi "đang có 1 lớp học hoạt động" (cần nói rõ bị chặn hay không, hoặc ẩn/disable). COM04-detail (gia sư): tiêu đề bị cắt "Theo dõi yêu ...", còn chữ "embedding" lẫn tiếng Anh; phạm vi "Phiên bản học liệu" đúng |
| GS03 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | "Đã duyệt", "Đã xác minh: Toán 8, đại số", câu giải thích quyền riêng tư, "Nộp phiên bản minh chứng mới", dock gia sư. Nhỏ: số "02" lẻ loi không có mục 01; chip + giải thích vẫn khá dày, trống lớn bên dưới |
| GS07 | 4 | 4 | 4 | 4 | 4 | 4 | 4 | ĐẠT | Ai được dùng (gia sư + phụ huynh, "Không tải về"), "Dùng cho AI", cảnh báo thu hồi cả phiên bản, 2 nút đáy 48px+ không che nội dung. Nhỏ: tên tài liệu bị cắt bằng "..." |

## Danh sách sửa (theo màn không đạt)

**PH07 (LỆCH NẶNG)**
1. Chụp lại với id gia sư hợp lệ (qua luồng từ PH06 "Xem hồ sơ", không mở trực tiếp); nếu lỗi do route/param thì sửa trong màn `tutor-profile` của mobile để gọi đúng API hồ sơ công khai.
2. Trạng thái lỗi: thẻ lỗi hiện đúng nhưng nên có tiêu đề header đồng bộ (không dải be khác màu) và "Thử lại" có chiều cao tối thiểu 44px; không dùng làm ảnh nghiệm thu.
3. Sau khi chụp được, kiểm tra đủ theo spec PH07: ảnh/chữ cái, nhãn "Đã xác minh" kèm phạm vi, học phí "tự khai", không có khả năng giữ chỗ/liên hệ ngoài.

**AUTH01**
1. Thẻ vai trò: dùng icon khác nhau (phụ huynh vs gia sư), mặc định chọn một vai hoặc hiển thị rõ "chưa chọn"; trạng thái chọn có viền/nền màu chính + dấu tick.
2. Nếu bắt buộc chọn vai, đánh dấu lỗi khi bấm "Tạo tài khoản" mà chưa chọn.

**AUTH04, AUTH05**
1. Nút "Quay lại" đang tràn sát hai mép: bỏ nút này (đã có "Quay lại đăng nhập") hoặc đổi thành nút lùi icon cạnh tiêu đề như AUTH06, có lề 16px.
2. Đảm bảo khoảng cách giữa dải header bo tròn và nội dung bên dưới (hiện dính liền).

**CL03**
1. Danh sách: tab "Chờ phản hồi" rỗng thì ghi "Không có đề nghị nào đang chờ" (không phải "Lớp chưa có đề nghị"), và chụp bổ sung tab "Tất cả" với 2 đề nghị đã áp dụng (chip "Đã áp dụng", ngày giờ cũ/mới).
2. Bỏ 1 trong 2 notice trùng ý ở đầu form nếu có thể gộp (không bắt buộc).

**CL05**
1. Header: cho tiêu đề tối đa 2 dòng hoặc chuyển chip "Phụ huynh đã xác nhận" xuống dưới tiêu đề; không để tiêu đề bị cắt.
2. Bỏ hoặc sửa dải sọc cam trang trí đè mép trên thẻ "Nhật ký chuyên môn".

**COM04**
1. Thẻ "Tài khoản phụ huynh": khi có lớp hoạt động thì disable nút xóa kèm giải thích, hoặc nói rõ hệ quả (lớp sẽ bị xử lý thế nào); đúng với quy tắc nghiệp vụ.
2. Gộp 3 thông báo lặp "Để xóa hồ sơ con, vui lòng gửi yêu cầu hỗ trợ" thành một notice chung, mỗi thẻ con chỉ còn nút "Gửi yêu cầu hỗ trợ" dẫn tới COM03-new.
3. COM04-detail: sửa tiêu đề cắt ("Theo dõi yêu cầu xóa" 2 dòng hoặc rút gọn "Yêu cầu xóa"); đổi "embedding" thành "Chỉ mục tìm kiếm AI" (hoặc tương đương tiếng Việt).

## Ghi chú chung
- Thanh gửi dính đáy (CL03, CL04, COM02, COM03, COM03-new, GS07) có nền riêng, không che nội dung cuối khi cuộn; đạt.
- Nút bấm chính cao 48px trở lên, chip lọc 44px; không phát hiện ô chạm quá nhỏ ngoại trừ "Thử lại" ở PH07 và nút "Yêu cầu xóa tài khoản của tôi" (cao khoảng 32px) ở COM04.
