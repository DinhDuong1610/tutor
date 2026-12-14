# Màn hình mobile v2 (Figma trang `87:2`)

Đặc tả từng màn cho agent không mở được Figma. Nguồn: file `uuEo9SH3LxWcFbbHHFFBgl`, trang `87:2` "Xưởng hình giấy / Final Unified System". Component dùng ở đây định nghĩa trong [components.md](components.md). Số đo (px = dp) lấy từ `get_design_context` của Figma; chỗ ghi "ước lượng từ ảnh" là không có số đo.

**Ràng buộc FK-16:** bố cục, component, cỡ chữ, khoảng cách, câu chữ theo Figma. Màu nút chính giữ `colors.primary #B04D0A` (chữ trắng); chữ cam đậm `#B54F11` của Figma map sang `colors.primary`. `#DF6E1D`/`#DF6A1F` (`colors.accent`) chỉ cho trang trí không mang chữ (vòng FAB, chấm chưa đọc, đầu lịch giấy, vạch trái). Font Be Vietnam Pro; chỗ Figma dùng Nunito dùng Be Vietnam Pro cùng cỡ, ExtraBold → `fonts.extraBold`, Bold → `fonts.bold`.

**Khung chung:** frame 360 × 800 (Android), nền `colors.background #FAF4EA`. Lề ngang nội dung 16. Màn có dock: dock nổi ở đáy, bọc trong `DockWrap` padding `4 12 10`. Ảnh Figma của màn: `docs/ai/acceptance/ui-2026-12-14/<MÃ>-figma.png`; ảnh component: `img/`.

Quy ước câu chữ: chép nguyên văn trong ngoặc kép. Dữ liệu mẫu (tên, giờ, số) chỉ là ví dụ, app lấy từ API.

---

## PH01 Tổng quan phụ huynh
- Node `88:28` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH01-figma.png`
- Không có `TopAppBar`; đầu màn là `BrandHeader` biên tập.

Từ trên xuống:
1. **EditorialHeader** (`139:1067`): padding `14 16 4 16`, gap 10.
   - Hàng `BrandHeader`: trái logo vòm 30×20 + "TutorBridge" (Heading 18/25 Bold, tracking −0.1); phải `StudentChip` "Minh Anh" / "Lớp 8".
   - Khối chào (gap 4): eyebrow "Thứ 5, 19 Tháng 11 · Chào phụ huynh Minh Anh" (11 SemiBold, `primary`); tiêu đề "Tổng quan học tập" (24 ExtraBold, `text`); hàng tag tóm tắt gap 6: tag xanh lá "Hôm nay 18:00" (nền `#E8F5EC`, chữ `#2B7A4B`), tag cam "1 đề nghị chờ" (nền `#FCECE0`, chữ `primary`); tag: padding 3×8, bo 7, chữ 10.5 Bold.
2. **Body** (`139:1091`): padding `10 16 8`, gap 13, cuộn.
   - `SectionHeader` "BUỔI HỌC SẮP TỚI" + liên kết phải "Lịch tuần ›".
   - `TicketCard` (buổi sắp tới): lịch giấy "THỨ 5"/"19", giờ "18:00 – 19:30", trạng thái "Đã chốt", chip "Buổi 1/8", "90 phút · Giờ VN"; thân: avatar 38, "Toán 8 · Hằng đẳng thức", "Gia sư Nguyễn Thu Hà · Học trực tuyến", nút phụ xanh "Xem chi tiết buổi học ›".
   - `MetricStrip` (2 cột, ngăn bởi vạch 1×52 `#EAE0D2`): trái `ProgressRing` 42 "3/8" + "Tiến độ chu kỳ" / "3 buổi học" / "Toán 8 · Minh Anh"; phải vòng 42 "01" + "Đề nghị chờ" / "Còn 42 giờ" (cam) / "Chưa giữ chỗ →".
   - `SectionHeader` "CẬP NHẬT MỚI NHẤT" + badge "2 mới".
   - `InboxSheet` (thẻ trắng bo 18, padding 6×13, các dòng ngăn bởi vạch 1px `#EAE0D2`) gồm 3 `InboxRow`:
     - icon cam "Gia sư đã trả lời đề nghị của bạn" / "Nguyễn Thu Hà đã phản hồi lịch học Toán 8" / "09:15", chấm chưa đọc.
     - icon xanh lá "Lớp Toán 8 đã được chốt" / "Chu kỳ 8 buổi bắt đầu từ Thứ 5, 19/11" / "Hôm qua", chấm chưa đọc.
     - icon xám (đã đọc, tiêu đề Medium màu `textMuted`) "Một đề nghị của bạn đã hết hạn" / "Quá 48 giờ chờ phản hồi · Đã đóng tự động" / "15/11".
3. `NavigationBar` phụ huynh, mục chọn "Tổng quan".
- Trạng thái rỗng/lỗi: frame không vẽ; dùng mẫu của `04-trang-thai-cau-chu.md`.

## PH02 Hồ sơ các con
- Node `90:1062` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH02-figma.png`
1. **Header** (`166:3057`, padding `14 16 4`, gap 10): `BrandHeader` + `StudentChip` "Minh Anh"/"Lớp 8"; hàng tiêu đề justify-between: trái eyebrow "Tài khoản Phụ huynh" (11 SemiBold `primary`) + tiêu đề "Hồ sơ các con" (23 ExtraBold, gap 1); phải `Button` chính cỡ `sm` "+ Thêm con" (padding 8×11, bo 12, 11.5 ExtraBold trắng, bóng tactilePrimary; nền dùng `primary` theo FK-16, Figma vẽ `#DF6A1F`).
2. **Body** (`166:3079`, padding 10×16, gap 13):
   - `SectionHeader` "ĐANG THEO HỌC" (10.5) + phải "1 học sinh" (10 Bold `textMuted`).
   - **ChildCard** (`166:3084`): thẻ trắng viền `#E5D8C5` bo 20, padding 14×15, gap 11, bóng paper. Hàng trên gap 11: `ProgressRing` 44 "3/8" (xanh lá); cột: "Minh Anh · Lớp 8" (16 ExtraBold) + badge "Đang học" (nền `#E8F5EC`, chữ `#2B7A4B`, 9.5 Bold, padding 2×7, bo 99), dưới "Toán 8, đại số · Cô Nguyễn Thu Hà" (11 Medium `textMuted`). Vạch 1px `#EAE0D2`. Hàng nút gap 8, mỗi nút flex 1, padding dọc 8, bo 10: "Chỉnh sửa hồ sơ" (nền `#FBF7F0`, viền `#EAE0D2`, 11.5 Bold `text`) và "Xem nhu cầu ›" (nền `secondarySurface`, 11.5 ExtraBold `#214B7A`).
   - `DashedAddCard` "+ Thêm hồ sơ con khác".
   - `SectionHeader` "CÀI ĐẶT TÀI KHOẢN".
   - **SettingsSheet** (`166:3108`): thẻ trắng viền `#E5D8C5` bo 16, padding 4×14; dòng `ListRow` padding dọc 11, nhãn 12 SemiBold `text`, chevron "›" 14 Bold `#8C95A6`; vạch 1px `#EAE0D2` giữa dòng: "Bảo mật & phiên đăng nhập", "Điều khoản sử dụng (phiên bản 1)".
3. `NavigationBar` phụ huynh, mục chọn "Tài khoản".
- Rỗng/lỗi: frame không vẽ; câu chữ theo `04-trang-thai-cau-chu.md`, thiếu thì hỏi Manager.

## PH03 Nhu cầu học tập (danh sách)
- Node `88:136` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH03-figma.png`
1. **Header** (`142:1087`, padding `14 16 4`, gap 12): `BrandHeader` + `StudentChip`; hàng tiêu đề: eyebrow "Hồ sơ học tập · Minh Anh", tiêu đề "Nhu cầu học tập" (23 ExtraBold, gap 2); phải `Button` chính `sm` "+ Tạo mới".
2. **Body** (padding `10 16 8`, gap 14):
   - `SectionHeader` "ĐANG HOẠT ĐỘNG" + badge cam "1 đề nghị chờ".
   - **RequestTicket** (`142:1115`, biến thể `TicketCard` có cuống xanh): thẻ trắng viền `#E5D8C5` bo 20, bóng paper.
     - Cuống `#ECF3FB` padding `13 15 12`, gap 8: hàng trên justify-between: `StatusPill` xanh lá "Đã xác nhận" (nền trắng, viền `#CBE3D2`, chấm 6, 10.5 Bold `#2B7A4B`, padding 2.5×8) và "18/11 – 15/12" (11 Bold `#214B7A`); tiêu đề "Toán 8: hằng đẳng thức & phân thức" (15.5 ExtraBold); **SpecRow 3 cột** (trắng, viền `#D5E3F2`, bo 10, padding dọc 7, vạch 1×24 `#EAE0D2`): "Nhịp học"/"2 buổi/tuần", "Thời lượng"/"90 phút", "Ngân sách"/"≤ 400k" (nhãn 9.5 Medium `#8C95A6`, giá trị 11.5 ExtraBold, ngân sách màu `#2B7A4B`); hàng lịch: trái "18:00–19:30" (11 Bold) + "Lịch rảnh con" (9.5 SemiBold `#2B7A4B`), phải `DayChipRow` cỡ `xs` (tròn 23, gap 4) T2, T4, T6 chọn.
     - Đường đục lỗ cao 14 (khía tròn 14).
     - Thân padding `6 15 14`: hai nút ngang nhau gap 10, padding 10×12, bo 12, 12.5 Bold: chính "Tìm gia sư" và phụ xanh "Xem đề nghị (1)".
   - `SectionHeader` "BẢN NHÁP & LỊCH SỬ" + "2 mục".
   - **Sheet danh sách** (trắng, viền `#E5D8C5`, bo 18, padding 4×14):
     - Dòng nháp (padding dọc 12, gap 10): ô icon 34 bo 10 nền `#FCECE0` (icon 16); "Toán 8: ôn thi học kỳ 2" (13 Bold) + "Nhập tiếp ›" (11 Bold `primary`); "Bản nháp · Thiếu ngân sách & giờ rảnh" (10.5 Regular `textMuted`); thanh tiến độ 4 đoạn 26×3.5 bo 2 gap 4 (đã xong `accent`, chưa `#ECE3D5`) + "2/4 bước" (9.5 Bold `primary`).
     - Vạch 1px.
     - Dòng lịch sử: avatar 34; "Toán 8: nhân chia đa thức" (13 Bold `textMuted`) + tag "Đã chốt" (nền `#ECF3FB`, 9.5 Bold `#214B7A`, padding 2×6, bo 6); "Cô Nguyễn Thu Hà · 02/10/2026" (10.5 `#8C95A6`).
3. `NavigationBar` phụ huynh, mục chọn "Tìm gia sư".
- Rỗng/lỗi: frame không vẽ.

## PH04 Nhập nhu cầu học (bước 1/2)
- Node `88:205` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH04-figma.png`
- Màn con: không dock; đáy là `StickyActionBar`.
1. **SubTopBar** (`146:1083`, padding `14 16 8`, gap 8) = `StepProgressHeader`: hàng justify-between: trái nút back 34 + cột "Nhập nhu cầu học" (16.5 ExtraBold) / "Bước 1/2 · Điền thông tin" (10.5 Medium `textMuted`); phải pill học sinh (trắng, viền `#E5D8C5`, bo 99, padding 4×9, chấm 6 + "Minh Anh" 10.5 Bold). Dưới: thanh bước 2 đoạn flex 1 cao 3.5 bo 2 gap 6 (xong `accent`, chưa `#E6DAC8`).
2. **Body** (padding `8 16 12`, gap 13, cuộn). Mỗi nhóm = `NumberedSectionHeader` (số trong ô nền `#FCECE0` padding 1.5×5 bo 5, 9.5 ExtraBold `primary`; nhãn 10.5 Bold hoa; vạch; ghi chú phải 10 SemiBold `textMuted`) + thẻ trắng viền `#E5D8C5` bo 16 bóng paper.
   - "01" "MỤC TIÊU HỌC KÈM" · "Toán 8 · Đại số". Thẻ padding 11×13 gap 8: nhãn khóa "Phạm vi cố định: Toán 8 · Đại số · Trực tuyến" (nền `#ECF3FB`, bo 7, padding 3.5×8, icon khóa 11, 10 Bold `#214B7A`); `TextField` multiline (nền `#FBF7F0`, viền `#EAE0D2`, bo 10, padding 9×11, 12 Regular) "Củng cố hằng đẳng thức và phân thức đại số trước kỳ thi học kỳ 1."; chip gợi ý gap 5 (padding 3×8, bo 99, 9.5 SemiBold): "+ Hằng đẳng thức", "+ Phân thức" (đã chọn: nền `#FCECE0` viền `#F2C6A2` chữ `primary`), "+ Ôn HK1" (chưa: nền `#FBF7F0` viền `#EAE0D2` chữ `textMuted`).
   - "02" "THỜI LƯỢNG & NHỊP HỌC" · "Chu kỳ 28 ngày". Thẻ padding 12×13 gap 10: `Segment` 3 ô gap 7 (flex 1, padding dọc 8, bo 10, 12 ExtraBold) "60 phút" / **"90 phút"** (chọn: nền `primary`, chữ trắng, bóng tactilePrimary) / "120 phút"; hàng gap 8: `Stepper` (flex 1) "2 buổi/tuần" + "8 buổi / chu kỳ" và ô ngày bắt đầu (icon lịch 14, "Bắt đầu" 9 Medium `#8C95A6` / "18/11/2026" 11.5 ExtraBold; nền `#FBF7F0` viền `#EAE0D2` bo 10 padding 7×10).
   - "03" "NGÂN SÁCH TRẦN / BUỔI". Thẻ padding 11×13 gap 8: `BudgetSlider` "400.000 ₫" "/ buổi 90p", phải "≈ 267k / 60p"; nhãn mốc "200k" · "400k (Phổ biến)" · "600k".
   - "04" "GIỜ CON RẢNH (GIỜ VN)" · "4 ngày đã chọn". Thẻ padding 12×13 gap 10: `DayChipRow` cỡ `md` (tròn 34, justify-between) T2, T4, T6, T7 chọn; vạch 1px; các dòng: nhãn ngày (11.5 Bold) + `TimeSlotChip` có nút xóa: "Thứ 2, Thứ 4, Thứ 6" → "18:00 – 21:00 ×", "Thứ 7" → "08:00 – 11:00 ×"; `DashedAddCard` cỡ nhỏ "+ Thêm khung giờ khác" (nền `#FBF7F0`, viền nét đứt `#E5D8C5`, bo 9, padding dọc 6, 11 Bold `primary`).
3. **StickyFooter** (`146:1204`) = `StickyActionBar`: tóm tắt "8 buổi · 90 phút · Trần 400k/buổi" (trái) và "≤ 3,2 tr / 28 ngày" (phải, `#2B7A4B`); nút phụ "Lưu nháp", nút chính "Xem lại nhu cầu ›".
- Lỗi/validate: frame không vẽ; dùng `TextField` trạng thái lỗi (components.md) và `04-trang-thai-cau-chu.md`.

## PH05 Xem lại nhu cầu (bước 2/2)
- Node `88:268` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH05-figma.png`
1. `StepProgressHeader`: "Xem lại nhu cầu" / "Bước 2/2 · Kiểm tra & xác nhận", pill "Minh Anh"; thanh bước: đoạn 1 đã xong màu xanh lá `#3D9A5F`, đoạn 2 đang làm `accent`.
2. **Body** (padding `8 16 10`, gap 12):
   - **ConfirmationTicket** (`151:1099`, `TicketCard` biến thể cuống): thẻ trắng viền `#E5D8C5` bo 20.
     - Cuống `#ECF3FB` padding `14 15 13`, gap 10: hàng đầu: `StatusPill` xanh lá "Bản đang lưu · Minh Anh" (10 Bold) và "Lớp 8" (10.5 Bold `#214B7A`); tiêu đề "Toán 8, đại số · Học trực tuyến" (16.5 ExtraBold); hộp mục tiêu (trắng, viền `#D8E5F2`, bo 10, padding 8×11, gap 2): "Mục tiêu học kèm" (9.5 Bold `#214B7A`) + "Củng cố hằng đẳng thức và phân thức đại số trước kỳ thi học kỳ 1." (11.5 Regular); SpecRow 3 cột (viền `#D8E5F2`, padding dọc 8): "Nhịp học"/"2 buổi/tuần", "Thời lượng"/"90 phút", "Trần / buổi"/"400.000 ₫" (giá trị cuối màu `primary`); khối lịch rảnh gap 6: "Lịch rảnh (VN)" (10.5 Bold) + `DayChipRow` `xs` (T2, T4, T6, T7 chọn; chưa chọn: trắng viền `#D8CEBE` chữ `#8C95A6`), dưới là tag xanh lá (nền `#E8F5EC`, padding 3×7, bo 6, 9.5 Bold `#2B7A4B`): "T2, T4, T6 · 18:00–21:00", "T7 · 08:00–11:00".
     - Đục lỗ cao 16.
     - **CycleZone** (padding `6 15 14`, gap 9): "Chu kỳ 8 buổi dự kiến" (13 ExtraBold) + "18/11 – 15/12" (11 Bold `primary`); 4 ô tuần gap 6 (flex 1, nền `#FBF7F0`, viền `#EAE0D2`, bo 11, padding 7×5, gap 5): "Tuần 1".."Tuần 4" (9.5 SemiBold `textMuted`), mỗi ô 2 vòng số nét đứt 23 (nền trắng, viền 1.2 nét đứt `accent`, số 10 ExtraBold `primary`) 1–8; chú thích "Vòng nét đứt là số buổi cần mỗi tuần; giờ cụ thể sẽ chọn khi gửi đề nghị." (10.5 Regular `textMuted`).
   - **TrustNote** (padding ngang 4, gap 7): icon khiên 14 + "Chưa phát sinh chi phí · Chỉ chốt lớp khi hai bên đồng ý." (10.5 Medium `textMuted`).
3. `StickyActionBar`: tóm tắt "Tổng tối đa chu kỳ 8 buổi (≈ 267k/60p)" (10.5 Medium) và "≤ 3.200.000 ₫" (11.5 ExtraBold `#2B7A4B`); nút phụ "Sửa lại" (padding 11×16), nút chính "Xác nhận & Tìm gia sư ›" (12.5 ExtraBold).

## PH06 Tìm gia sư phù hợp (kết quả)
- Node `88:338` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH06-figma.png`
1. `BrandHeader` biến thể thanh (`PC / TopBar / Brand`, component `77:170`): nền `#F3E7D5` (đề xuất token `brandBar`), padding `12 16 10`, logo + "TutorBridge" trái, `StudentChip` phải.
2. **Body** (padding `12 16 10`, gap 11):
   - Tiêu đề "Tìm gia sư phù hợp" (22 ExtraBold).
   - `FilterChips` gap 6 (padding 5.5×10, bo 99, 10.5): "Tất cả (3)" (chọn: nền và viền `text #1F2A44`, chữ trắng Bold), "Giá thấp → cao", "Có kinh nghiệm" (chưa chọn: nền trắng, viền `#E5D8C5`, chữ `text` Medium).
   - Dải gợi ý (nền `#E8F5EC`, viền `#9AD0AC`, bo 11, padding 7×11, chữ `#2B7A4B`): "Học phí khớp: 300k – 375k / buổi" (10.5 Bold) · phải "Đều ≤ 400k" (10 SemiBold).
   - 3 **TutorResultCard** (`155:1356`): thẻ trắng bo 20, padding 14×15, gap 10, bóng paper; thẻ đầu (ưu tiên) viền 1.3 `#F2C6A2`, các thẻ khác viền 1 `#E5D8C5`.
     - Hàng trên gap 10: avatar 44 có huy hiệu xác minh 16 ở góc dưới phải (x30,y30); cột tên (15 ExtraBold) + dòng icon 12 + "Toán 8 · 24 thg (tự khai)" (10.5 SemiBold `#2B7A4B`); cột giá căn phải "375k" (17.5 ExtraBold `primary`) / "/ buổi 90p" (9.5 Medium `textMuted`).
     - Ghi chú phương pháp (nền `#FDF9F1`, viền `#EFE5D6`, bo 10, padding 7×10, gap 3): hàng nhãn "Phương pháp dạy" (9.5 Bold `primary`) + nhãn phải tùy thẻ ("★ Khớp ưu tiên" màu `primary` — Figma vẽ `#DF6A1F` nhưng là chữ nên dùng `primary`; "Tiết kiệm" màu `#2B7A4B`; thẻ 3 không có); trích dẫn 11 Regular, ví dụ "“Chữa lỗi ngay trong buổi, giao 3–5 bài luyện vừa sức.”".
     - Hàng lịch: "18:00–19:30" (11.5 Bold) / "Khớp đủ 8 buổi" (9.5 SemiBold `#2B7A4B`) + `DayChipRow` `xs` chỉ đọc (chưa chọn: nền `#F2ECE1`, không viền, chữ `#8C95A6`).
     - Chân: "250.000 ₫/60p · Trong trần 400k" (10.5 Medium `textMuted`) + nút phụ nhỏ "Xem hồ sơ →" (nền `secondarySurface`, padding 6×11, bo 9, 11.5 Bold `#214B7A`).
   - Dữ liệu mẫu 3 thẻ: Nguyễn Thu Hà 375k (24 thg); Trần Minh Khang 330k (12 thg, "19:30–21:00"); Phạm Lan Anh 300k (0 thg).
3. `NavigationBar` phụ huynh, mục chọn "Tìm gia sư".
- Rỗng/lỗi: frame không vẽ.

## PH07 Hồ sơ gia sư (chi tiết công khai)
- Node `88:589` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH07-figma.png`
1. **ProfileHero** (`158:1335`): nền `#F3E8D6`, bo dưới 26, padding `0 16 15`, gap 12.
   - `TopAppBar` (padding `14 0 10`): back 34 + "Hồ sơ gia sư" (16.5 ExtraBold); phải pill "Minh Anh · Lớp 8" (10 Bold, chấm 6).
   - Hàng định danh gap 13: avatar 62 trong khung trắng bo 16 viền 1.2 `#E2D5C2` (ảnh 56), huy hiệu xác minh 20 ở (46,46); cột gap 4: "Nguyễn Thu Hà" (20 ExtraBold); pill xác minh (nền `#E8F5EC`, viền `#9AD0AC`, bo 99, padding 2.5×8, icon 12) "Đã xác thực: Toán 8, đại số" (10.5 Bold `#2B7A4B`); "Học trực tuyến · Khớp nhu cầu Minh Anh" (10.5 Medium `textMuted`).
   - SpecRow 3 cột (trắng, viền `#E5D8C5`, bo 12, padding dọc 8): "Kinh nghiệm"/"24 thg (tự khai)", "Lịch khớp con"/"Đủ 8 buổi" (`#2B7A4B`), "So với trần"/"Dưới trần 25k" (`primary`).
2. **Body** (padding `12 16 10`, gap 13):
   - `NumberedSectionHeader` "01" "LỊCH RẢNH KHỚP MINH ANH" · "Giờ VN". Thẻ trắng bo 16 padding 12×13 gap 10: `DayChipRow` `md` chỉ đọc (34, chữ 10.5; T2/T4/T6 chọn; chưa: nền `#FBF7F0` viền `#DDD2C2`); hàng tag giờ gap 6 flex 1 (nền `#E8F5EC`, bo 7, padding dọc 4, 9.5 Bold `#2B7A4B`): "T2 · 18:00–19:30", "T4 · 18:00–19:30", "T6 · 18:00–19:30".
   - `NumberedSectionHeader` "02" "PHƯƠNG PHÁP GIẢNG DẠY". `WashiNoteCard`: tiêu đề "Cách dạy (gia sư tự giới thiệu)" (12 Bold `primary`) + "Tự khai" (10 Medium `#8C95A6`); đoạn trích dòng kẻ "“Tôi dạy Toán THCS 2 năm, tập trung vào đại số lớp 8. Mỗi buổi tôi cho học sinh tự làm trước, chữa lỗi ngay và giao 3–5 bài luyện thêm vừa sức.”"; tag (nền `#F4EBDC`, bo 6, padding 2.5×7, 9.5 SemiBold): "Chữa lỗi ngay", "3–5 bài / buổi", "Đại số lớp 8".
   - Ghi chú riêng tư (padding ngang 4, gap 8, icon 13): "Hồ sơ đã kiểm tra chứng chỉ theo phạm vi Toán 8, đại số. Minh chứng gốc & liên hệ riêng không công khai." (10 Regular `textMuted`).
3. `StickyActionBar` một nút: hàng giá "375.000 ₫" (18 ExtraBold `primary`) + "/ buổi 90p", phải "250k/60p · 8b = 3,0 tr" (10.5 Bold `#2B7A4B`); nút chính full width padding dọc 12 bo 13 "Gửi đề nghị cho Nguyễn Thu Hà ›" (13.5 ExtraBold).

## PH08 Gửi đề nghị học kèm
- Node `88:670` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH08-figma.png`
1. `TopAppBar` (padding `14 16 10`): back 34 + "Gửi đề nghị học kèm" (16.5 ExtraBold) / "Chu kỳ 8 buổi · Toán 8, đại số" (10.5 Medium); phải pill "Minh Anh".
2. **Body** (padding `4 16 12`, gap 13):
   - **OfferTicket** (`166:1662`, `TicketCard` cuống): cuống `#ECF3FB` padding 13×14 gap 9: hàng gia sư gap 10: avatar 42; "Nguyễn Thu Hà" (15 ExtraBold) + icon 12 "Đã xác thực · Toán 8, đại số" (10 Bold `#2B7A4B`); giá "375k" (17 ExtraBold `primary`) / "/ buổi 90p". SpecRow 3 cột (viền `#D5E3F2`, vạch cao 22): "Chu kỳ"/"18/11 – 15/12", "Tổng 8 buổi"/"3.000.000 ₫" (`primary`), "Giá cơ sở"/"250k / 60p" (`#2B7A4B`). Đục lỗ 16. Thân **SlotSelect** padding `6 14 13` gap 9: "Chọn 2 buổi cố định / tuần" (12.5 ExtraBold) + badge "Đã chọn 2/2" (nền `#E8F5EC`, 9.5 Bold `#2B7A4B`); `DayChipRow` `md` chọn được: T2, T4 đã chọn (đặc xanh lá); T6 trạng thái "khả dụng" (nền `#E8F5EC`, viền 1.3 `#9AD0AC`, chữ `#2B7A4B`); còn lại chưa (nền `#FBF7F0`, viền `#EAE0D2`); hàng `TimeSlotChip` đã chọn gap 6 flex 1 (nền `#E8F5EC`, viền `#9AD0AC`, bo 8, padding dọc 5, 10 Bold): "✓ Thứ 2 · 18:00–19:30", "✓ Thứ 4 · 18:00–19:30".
   - `NumberedSectionHeader` "02" "LỜI NHẮN CHO GIA SƯ" · "Tuỳ chọn".
   - Thẻ lời nhắn (`TextField` multiline kiểu giấy: nền `#FFFBF2`, viền `#E6D9C3`, bo 16, padding 11×13, gap 6): "“Minh Anh học khá chăm nhưng hay nhầm dấu ở bài phân tích đa thức. Nhờ cô rèn kỹ phần này giúp cháu nhé.”" (11.5 Regular); gợi ý "Không nhập số điện thoại hay liên hệ riêng tại đây." (9.5 Medium `#8C95A6`).
   - `Notice` cảnh báo cam (nền `#FCECE0`, viền `#F2C6A2`, bo 13, padding 9×11, chấm 8 `accent`): "Đề nghị chưa giữ chỗ trước · Gia sư có 48 giờ để chấp nhận hoặc từ chối." (10.5 SemiBold `primary`).
3. `StickyActionBar` một nút: tóm tắt "8 buổi · T2 & T4 (18:00–19:30)" + "375k / buổi" (11.5 ExtraBold `primary`); nút "Gửi đề nghị cho Nguyễn Thu Hà ›".

## PH09 Đề nghị đã gửi
- Node `88:762` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/PH09-figma.png`
1. **Header** (padding `14 16 4`, gap 10): `BrandHeader` + `StudentChip`; eyebrow "Theo dõi lời mời · Minh Anh" + tiêu đề "Đề nghị đã gửi" (23 ExtraBold); `FilterChips` gap 6 (padding 5×10): "Tất cả (2)" (chọn), "Chờ trả lời (1)", "Đã chốt (1)" (chưa chọn: chữ `textMuted` Medium).
2. **Body** (padding 10×16, gap 13):
   - `SectionHeader` "ĐANG CHỜ GIA SƯ TRẢ LỜI" + badge "Chưa giữ chỗ".
   - **PendingOfferTicket** (`166:1769`, `TicketCard` tông cam): viền 1.2 `#F2C6A2`, bo 20. Cuống nền `#FCECE0` padding 12×14 gap 11: `ProgressRing` 40 cam "42h" (10.5 ExtraBold `primary`); cột: "Chờ phản hồi · Còn 42 giờ" (11 Bold `primary`), "Nguyễn Thu Hà · 375k/buổi" (14.5 ExtraBold), "T2 & T4 (18:00–19:30) · 8 buổi · 250k/60p" (10 Medium `textMuted`). Đục lỗ 16 (nửa trên `#FCECE0`). Thân padding `6 14 13` gap 9: nút trung tính "Rút đề nghị" (nền `#FBF7F0`, viền `#E5D8C5`, bo 11, padding 9×12, 12 Bold `textMuted`) + nút phụ xanh flex 1 "Xem chi tiết đề nghị ›" (12 ExtraBold `#214B7A`, bóng tactileSecondary).
   - `SectionHeader` "ĐÃ CHỐT LỚP" + "1 lớp".
   - **AcceptedCard** (trắng, viền `#E5D8C5`, bo 18, padding 13×14, gap 10): avatar 40; "Trần Minh Khang" (14.5 ExtraBold) + badge "✓ Đã chốt" (nền `#E8F5EC`, 9.5 Bold `#2B7A4B`); "Toán 8 · 330k/buổi (220k/60p) · T4 & T6" (10.5 Regular); vạch 1px; chân "Chu kỳ 02/11 – 29/11 · 8 buổi" (10.5 Medium) + liên kết "Vào lớp học ›" (11.5 ExtraBold `#2B7A4B`).
3. `NavigationBar` phụ huynh, mục chọn "Tìm gia sư".

## CL02 Lớp học · Lịch học
- Node `89:347` · Vai: phụ huynh (gia sư dùng cùng bố cục, dock gia sư) · Ảnh: `docs/ai/acceptance/ui-2026-12-14/CL02-figma.png`
1. `BrandHeader` biến thể thanh (nền `#F3E7D5`, padding `12 16 10`) + `StudentChip`.
2. `IllustratedHeader` (`166:1860`): nền `#F3E7D5`, cao 140; tiêu đề "Lớp học" (Display 28/36 ExtraBold, tracking −0.4) tại (16,12); phụ đề "Toán 8 · Nguyễn Thu Hà" (12/17 Medium `textMuted`, rộng 136) tại (16,48); minh họa đồng hồ giấy `PC / Illus / PaperClock` 206×112 tại (148,10) (`img/svg/IllustratedHeader-PaperClock.svg`); sóng giấy 360×26 ở y=115 (`img/svg/IllustratedHeader-wave.svg`).
3. **Body** (padding `6 16 10`, gap 10):
   - `FolderTabs` (`PC / FolderTabHeader` `105:854`, 328×48): tab chọn "Lịch học" (icon 15, 14/20 SemiBold, màu `#C1570D` → dùng `primary`), tab thường "Tiến độ" (13/18 SemiBold `textMuted`). Ngay dưới là **sheet lịch** liền tab: nền trắng, viền trái/phải 1.2, đáy 1.4 `divider #E7DBCC`, bo dưới 22, bóng stackedPaper.
     - Phần tuần (padding `10 14 14`, gap 12): **WeekBar** justify-between: nút ‹ / › 24 (nền `#F4EFE6`, bo 8, 13 Bold); giữa "16 – 22 Thg 11" (13 ExtraBold) + badge "3 buổi" (nền `#E8F5EC`, 10 Bold `#2B7A4B`). **WeekStrip** 7 cột gap 4 flex 1: mỗi cột nhãn thứ (10 SemiBold; ngày có buổi `#2B7A4B`, ngày thường `#8D96A8`) trên số ngày 28. Ngày có buổi: vòng 28 nền `#E8F5EC` viền 1.2 `#94CAA6`, số 13 ExtraBold `#2B7A4B`; ngày thường: số 13 Bold `text` không nền; ngày chọn (T5 19): "tờ lịch xé" cao 54 bo 11 viền 1.5 `accent`, đầu dải `accent` "T5" (9.5 Bold trắng), số "19" 16 ExtraBold + gạch 14×2.5 `#3D9A5F`.
     - Đường xé 328×20 (svg).
     - Phần buổi chọn (nền `#EFF5FB`, padding `10 16 16`, gap 12): "18:00 – 19:30" (Heading 18/25 Bold) + "T5, 19/11 · Buổi 1/8 · 90 phút" (11/15 SemiBold `info #1D4E89`); `StatusPill` "Đã chốt" (nền `successSurface #E2F2E6`, viền `#689F52`, icon 12, 11/15 SemiBold `success`); hàng avatar 42 + "Toán 8 · Hằng đẳng thức" (14/20 SemiBold) / "Nguyễn Thu Hà · Học trực tuyến" (12/17 Medium); nút phụ trắng full "Xem chi tiết buổi học" + icon 15 (viền `#C8B8A4`, bo 13, padding dọc 11, 14/20 SemiBold, bóng tactileSecondary).
   - `SectionHeader` "BUỔI TIẾP THEO TRONG TUẦN" + liên kết "Thỏa thuận lớp ›" (10 Bold `#214B7A`).
   - **NextSessionMini** (trắng, viền `#E5D8C5`, bo 16, padding 10×12, gap 10): lịch giấy mini 38×40 (dải "THỨ 7" 7.5 Bold, số "21" 14 ExtraBold); "18:00 – 19:30 · Buổi 2/8" (12.5 ExtraBold) / "Toán 8 · Phân tích đa thức · Trực tuyến" (10.5 Regular); chevron 15 `#8C95A6`.
4. `NavigationBar` phụ huynh, mục chọn "Lớp học" (FAB cam).

## CL01 Lớp học · Tiến độ
- Node `89:562` · Vai: phụ huynh · Ảnh: `docs/ai/acceptance/ui-2026-12-14/CL01-figma.png`
1. `BrandHeader` thanh + `StudentChip`.
2. `IllustratedHeader`: "Lớp học" / "Chu kỳ 02/11 – 15/11"; minh họa `PC / Illus / MathStack` (`img/svg/IllustratedHeader-MathStack.svg`).
3. **Body** (padding `6 16 10`, gap 12):
   - `FolderTabs` cao 46, tab chọn "Tiến độ" (14/20 SemiBold, x=220), tab thường "Lịch học" (13/18, x=50) — ảnh `img/FolderTabs-tien-do.png`. Sheet liền tab: trắng, viền trái/phải 1, đáy 1.2 `divider`, bo dưới 20, bóng paper, padding `10 16 16`, gap 12:
     - "Tiến độ học tập" (14/20 SemiBold) + chip chọn chu kỳ "02/11 – 15/11 ▾" (nền `surface #F3ECE1`, padding 3×8, bo 99, 11/15 SemiBold `textMuted`).
     - Hàng gap 16: `ProgressRing` 76 (component `77:194`, gốc 84) số "3/4" (Numeral 20/26 ExtraBold, tracking −0.2); cột gap 6: "✓ 3/4 buổi đã xác nhận" (14/20 SemiBold `success`), "○ 1 buổi chờ xác nhận" (12/17 Medium `textMuted`).
     - Vạch 1px `#EAE0D2`.
     - "Bài tập tuần này" (11/15 SemiBold `textMuted`) / "Phân tích đa thức thành nhân tử" (14/20 SemiBold) + badge "✓ Đã nộp" (nền `successSurface`, 11/15 SemiBold `success`).
   - `WashiNoteCard` (`SIG / WashiNoteCard` `87:149`, 328×143): icon 14 + "Nhận xét của gia sư" (12.5 Bold `primary`) · "15/11 · Buổi 3" (11 Medium `textMuted`); trích dẫn dòng kẻ (12.5/21 Regular) "“Minh Anh đã nắm chắc cách đặt nhân tử chung và làm nhanh hơn ở bài phân tích đa thức.”"; chữ ký avatar 22 + "Cô Nguyễn Thu Hà" (11.5 SemiBold `textMuted`) + tag "Tiến bộ tốt" (nền `#E8F5EC`, 10.5 Bold `#2B7A4B`).
   - **AgreementShortcut** (trắng, viền `#E5D8C5`, bo 14, padding 10×13): "Thỏa thuận lớp Toán 8 (8 buổi)" (12 Bold) / "375k/buổi · T2 & T4 · Quy định đổi lịch" (10 Regular) + "Xem ›" (11.5 Bold `#214B7A`).
   - `Button` chính full width "Xem nhật ký buổi học" + icon 14 (padding 11×14, bo 12, 14/20 SemiBold; nền `primary` theo FK-16).
4. `NavigationBar` phụ huynh, mục chọn "Lớp học".

## COM01 Thông báo
- Node `89:773` · Vai: chung (frame vẽ cho phụ huynh; gia sư dùng cùng bố cục với dock gia sư) · Ảnh: `docs/ai/acceptance/ui-2026-12-14/COM01-figma.png`
1. **Header** (padding `14 16 4`, gap 10): `BrandHeader` + `StudentChip`; hàng tiêu đề "Thông báo" (23 ExtraBold) + liên kết phải "Đánh dấu đã đọc" (11 Bold `primary`); `FilterChips` gap 6 (padding 4.5×10, chữ 10): "Tất cả" (chọn), "Chưa đọc (2)", "Đề nghị", "Lớp học".
2. **Body** (padding 10×16, gap 12):
   - `SectionHeader` "HÔM NAY" + badge "2 mới".
   - Sheet (trắng, viền `#E5D8C5`, bo 18, padding 4×13) gồm `InboxRow` (padding dọc 11, gap 10, ô icon 36 bo 10, icon 19), ngăn vạch 1px:
     - cam: "Gia sư đã trả lời đề nghị của bạn" / "Nguyễn Thu Hà đã phản hồi lịch Toán 8" / "09:15" · chấm chưa đọc.
     - xanh lá: "Lớp Toán 8 đã được chốt" / "Chu kỳ 8 buổi bắt đầu Thứ 5, 19/11" / "08:02" · chấm chưa đọc.
   - `SectionHeader` "TRƯỚC ĐÓ".
   - Sheet thứ hai (đã đọc: tiêu đề 12.5 Medium `textMuted`, không chấm):
     - xanh dương (nền `#ECF3FB`): "Nhắc lịch học ngày mai" / "Buổi 1/8 · 18:00–19:30 với Nguyễn Thu Hà" / "Hôm qua".
     - xám (nền `#F0EAE0`): "Một đề nghị của bạn đã hết hạn" / "Quá 48 giờ chờ phản hồi · Đã tự đóng" / "15/11".
3. `NavigationBar` phụ huynh, mục chọn "Thông báo".
- Rỗng: frame không vẽ; dùng câu chữ của `04-trang-thai-cau-chu.md`.

## GS01 Tổng quan giảng dạy (gia sư)
- Node `90:582` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS01-figma.png`
1. **Header** (padding `14 16 4`, gap 10): `BrandHeader` biến thể gia sư: logo `PC / Logo / Mark` 28×19 + "TutorBridge"; phải chip hồ sơ gia sư (trắng, viền `divider`, bo 999, padding `4 10 4 6`, gap 6, **không bóng, không chevron**): avatar 24 + "Nguyễn Thu Hà" / "Gia sư Toán 8" (11/15 SemiBold). Khối chào gap 4: "Thứ 5, 19 Tháng 11 · Gia sư Toán 8" (11 SemiBold `primary`), "Tổng quan giảng dạy" (23 ExtraBold), tag "Hôm nay 18:00" (xanh lá) và "1 đề nghị chờ" (cam).
2. **Body** (padding 10×16, gap 13):
   - `SectionHeader` "ĐỀ NGHỊ CHỜ TRẢ LỜI" + badge "Hạn 42h".
   - **TutorOfferTicket** (tông cam, viền 1.2 `#F2C6A2`, bo 20): cuống `#FCECE0` padding 12×14: vòng 40 "42h" + "Lớp mới Toán 8 đại số (8 buổi)" (14.5 ExtraBold) / "375.000 ₫ / buổi 90p · T2 & T4 (18:00–19:30)" (10.5 Medium); đục lỗ 16; thân padding `6 14 13`: nút chính full "Xem & Trả lời đề nghị ›" (padding dọc 10, bo 12, 13 ExtraBold).
   - `MetricStrip` (padding 13×14): trái vòng 42 xanh lá "✓" (15 ExtraBold) + "Hồ sơ xác thực" / "Toán 8" / "250k/60p · Mở" (9.5 `#8D96A8`); phải vòng 42 cam "02" + "Lịch dạy tuần" / "02 buổi" (cam) / "T5 & T7 tuần này" (9.5 Bold, chữ dùng `primary`).
   - `SectionHeader` "BUỔI DẠY SẮP TỚI" + ghi chú phải "Ẩn tên HS (OP-25)" (10 Bold `textMuted`).
   - **TeachSheet** (trắng, viền `#E5D8C5`, bo 18, padding 4×13): dòng buổi (padding dọc 11, gap 11): lịch giấy mini 38×40 (dải "THỨ 5" nền `accent`; buổi sau dải "THỨ 7" nền `#214B7A`), "18:00 – 19:30" (13 ExtraBold) + badge "Đã chốt" (xanh lá) / "Sắp tới" (nền `#FBF7F0`, chữ `textMuted`), dưới "Buổi 1/8 · Toán 8 đại số (trực tuyến)" / "Buổi 2/8 · Toán 8 đại số (trực tuyến)" (10.5 Regular).
3. `NavigationBar` **gia sư**, mục chọn "Tổng quan". 5 mục: "Tổng quan", "Đề nghị", "Lớp học" (FAB), "Thông báo", "Tài khoản".

## GS04 Lịch rảnh 28 ngày
- Node `90:742` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS04-figma.png`
1. **Header**: `BrandHeader` gia sư (như GS01); hàng tiêu đề: eyebrow "Chu kỳ 18/11 – 15/12/2026 (Giờ VN)" (10.5 SemiBold `primary`) + "Lịch rảnh 28 ngày" (22 ExtraBold); phải `Button` chính `sm` "Lưu lịch" (padding 8×11, bo 11).
2. **Body** (padding 10×16, gap 13):
   - `NumberedSectionHeader` "01" "CHỌN NGÀY MỞ LỚP" · "4 ngày / tuần" (10 Bold `#2B7A4B`).
   - Thẻ ngày (trắng, viền `#E5D8C5`, bo 18, padding 13×14, gap 11): `DayChipRow` `md` (34, chữ 10.5; T2, T4, T6, T7 chọn); vạch 1px; nhóm theo ngày (gap 6): nhãn "Thứ 2, Thứ 4, Thứ 6" (11.5 Bold) + hàng `TimeSlotChip` đã bật gap 7 flex 1 (nền `#E8F5EC`, viền `#9AD0AC`, bo 9, padding dọc 6, 10.5 Bold `#2B7A4B`) "18:00–19:30 ✓", "19:30–21:00 ✓"; "Thứ 7": "08:00–09:30 ✓", "09:30–11:00 ✓"; `DashedAddCard` nhỏ "+ Thêm khung giờ rảnh".
   - `NumberedSectionHeader` "02" "PHÂN BỔ 4 TUẦN TIẾP THEO" · "32 khung mở".
   - Thẻ 4 tuần (trắng, bo 16, padding 11×10, gap 6): 4 ô flex 1 (bo 11, padding 8×4, gap 2): ô hiện tại nền `#FCECE0` viền `#F2C6A2`: "Tuần 1" (10 ExtraBold `primary`), "8 khung" (10.5 Bold `#2B7A4B`), "2 đã chốt" (8.5 Medium `primary`); ô khác nền `#FBF7F0` viền `#EAE0D2`: "Tuần 2..4" (10 ExtraBold `text`), "8 khung", "Còn trống" (8.5 Medium `#8C95A6`).
3. `NavigationBar` gia sư, mục chọn "Lớp học" (FAB cam) theo frame.
- Ngoại lệ lịch: frame không vẽ.

## GS05 Chi tiết đề nghị lớp (gia sư)
- Node `90:816` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS05-figma.png`
1. `TopAppBar` (padding `14 16 10`): back 34 + "Chi tiết đề nghị lớp" (16.5 ExtraBold) / "Phụ huynh gửi lúc 09:15 hôm nay" (10.5 Medium); phải badge "Còn 42h" (nền `#FCECE0`, padding 4×8, bo 99, 10 Bold `primary`).
2. **Body** (padding `4 16 12`, gap 13):
   - **OfferDetailTicket** (tông cam, viền 1.2 `#F2C6A2`, bo 20). Cuống `#FCECE0` padding 13×15 gap 10: vòng 42 "42h" + "Lớp Toán 8, đại số · Trực tuyến" (15 ExtraBold) / "Hạn phản hồi: 18:00 · 20/11/2026" (10.5 SemiBold `primary`); SpecRow 3 cột (trắng, viền `#F3D3B8`, padding dọc 8, vạch cao 22): "Chu kỳ"/"8 buổi · 90p", "Học phí"/"375.000 ₫" (`primary`), "Tổng dự kiến"/"3.000.000 ₫" (`#2B7A4B`). Đục lỗ 16. Thân padding `6 15 14` gap 9: "Lịch đề xuất (18/11 – 15/12)" (12 ExtraBold) + "18:00–19:30" (11 Bold `#2B7A4B`); `DayChipRow` `md` chỉ đọc (T2, T4 chọn).
   - `Notice` thông tin (nền `infoSurface #ECF3FB`, viền `#CFDDEC`, bo 12, padding 8×11, icon 14, gap 8): "Bảo mật OP-25: Tên học sinh được ẩn cho đến khi bạn chấp nhận chốt lớp." (10.5 SemiBold `#214B7A`).
   - `NumberedSectionHeader` "01" "MỤC TIÊU HỌC TẬP TỪ PHỤ HUYNH".
   - Ghi chú giấy (nền `#FFFBF2`, viền `#E6D9C3`, bo 16, padding 12×14, gap 5): "“Củng cố hằng đẳng thức và phân thức đại số trước kỳ thi học kỳ 1. Con học chăm nhưng hay nhầm dấu.”" (11.5 Regular) / "Học sinh Lớp 8 · Học trực tuyến (250k / 60 phút)" (10 Medium `textMuted`).
3. `StickyActionBar` không dòng tóm tắt (padding `11 16 16`, gap 10): nút trung tính "Từ chối" (padding 11×16, chữ `textMuted`) + nút chính flex 1 "Chấp nhận & Chốt lớp ›".

## AUTH01 Đăng ký
- Node `90:901` · Vai: chung (chưa đăng nhập) · Ảnh: `docs/ai/acceptance/ui-2026-12-14/AUTH01-figma.png`
- Không dock, không `TopAppBar`.
1. **AuthHeader** (`166:2903`, biến thể `BrandHeader` dạng khối): nền `#F3E8D6`, bo dưới 26, padding 18, gap 10: logo 30×20 + "TutorBridge" (17 ExtraBold); "Tạo tài khoản mới" (22 ExtraBold) / "Chọn vai trò phù hợp để bắt đầu cùng TutorBridge." (11.5 Regular `textMuted`), gap 2.
2. **Body** (padding 14×16, gap 13):
   - **RolePicker** (2 thẻ gap 10, flex 1, padding 10, bo 16, gap 9, avatar 34): chọn "Phụ huynh ✓" (nền `#FCECE0`, viền 1.5 `accent`→ xem ghi chú focus ở components.md; tên 12 ExtraBold `primary`, phụ "Tìm gia sư" 10 Medium `text`); chưa chọn "Gia sư" / "Nhận lớp dạy" (nền trắng, viền `#E5D8C5`, tên `text`, phụ `textMuted`).
   - **FormSheet** (trắng, viền `#E5D8C5`, bo 20, padding 15, gap 12, bóng paper) gồm 3 `TextField` (nhãn 10.5 Bold, ô padding 10×12 bo 11, giá trị 12.5 SemiBold, gợi ý 9.5 Regular `textMuted`, gap 4):
     - "Email đăng nhập" — trạng thái **focus** (viền 1.3 cam) — "an.nguyen@example.com" — "Nhận liên kết xác minh có hạn 30 phút."
     - "Tên hiển thị" — "Nguyễn Văn An" — "Gia sư và phụ huynh khác thấy tên này."
     - "Mật khẩu (15–128 ký tự)" — "••••••••••••••••" — "Độ mạnh tốt · Nên gồm cụm từ dễ nhớ."
     - `Checkbox` 16 bo 5 (chọn: nền `#2B7A4B`, "✓" 10 Bold trắng) + "Tôi đồng ý Điều khoản sử dụng (phiên bản 1)." (10.5 Medium `textMuted`), gap 8.
   - `Button` chính full "Tạo tài khoản ›" (padding dọc 13, bo 14, 14 ExtraBold).
   - Dòng chuyển: "Đã có tài khoản?" (11.5 Regular `textMuted`) + "Đăng nhập" (11.5 Bold `primary`), gap 4, căn giữa.
- Lỗi: frame không vẽ; dùng `TextField` trạng thái lỗi.

## AUTH02 Xác minh email
- Node `90:961` · Vai: chung · Ảnh: `docs/ai/acceptance/ui-2026-12-14/AUTH02-figma.png`
1. AuthHeader (như AUTH01): "Kiểm tra hộp thư email" / "Chỉ còn 1 bước nhỏ để kích hoạt tài khoản của bạn."
2. **Body** (padding `16 16 14`, gap 14):
   - **VerifyCard** (trắng, viền `#E5D8C5`, bo 22, padding 22×18, gap 14, căn giữa, bóng paper): minh họa phong bì 78×78 (svg); "Chúng tôi đã gửi liên kết xác minh tới" (12 Regular `textMuted`); pill email (nền `#ECF3FB`, viền `#CFDDEC`, bo 99, padding 5×12, 12.5 Bold `#214B7A`) "an.nguyen@example.com"; dải hẹn giờ (nền `#FBF7F0`, viền `#EAE0D2`, bo 14, padding 10×12, gap 11): vòng 42 cam "29p" + "Liên kết còn hiệu lực 29 phút" (12 ExtraBold) / "Mở email và nhấn xác nhận trên thiết bị này." (10.5 Regular); nút chính full "Mở ứng dụng Email ›" (padding dọc 12, bo 13, 13.5 ExtraBold); nút phụ xanh full "Gửi lại liên kết xác minh" (padding dọc 11, bo 13, 12.5 Bold `#214B7A`).
   - Chú thích "Không thấy email? Hãy kiểm tra thư mục Spam / Quảng cáo hoặc đổi địa chỉ email khác." (10.5 Regular `textMuted`).

## AUTH03 Đăng nhập
- Node `90:991` · Vai: chung · Ảnh: `docs/ai/acceptance/ui-2026-12-14/AUTH03-figma.png`
1. AuthHeader: "Chào mừng trở lại" / "Đăng nhập để theo dõi lịch học và trao đổi minh bạch."
2. **Body** (padding `18 16 14`, gap 14):
   - **LoginSheet** (trắng, viền `#E5D8C5`, bo 20, padding 18×16, gap 14): `TextField` "Email đăng nhập" (focus) "an.nguyen@example.com"; `TextField` "Mật khẩu" "••••••••••••••••"; hàng justify-between: "Phiên đăng nhập bảo mật 7 ngày" (10 Medium `textMuted`) + liên kết "Quên mật khẩu?" (11 Bold `primary`); nút chính full "Đăng nhập ›" (padding dọc 13, bo 13, 14 ExtraBold).
   - Dòng chuyển (12): "Chưa có tài khoản?" + "Đăng ký ngay" (Bold `primary`).

## AUTH06 Bảo mật & phiên
- Node `90:1016` · Vai: chung · Ảnh: `docs/ai/acceptance/ui-2026-12-14/AUTH06-figma.png`
1. `TopAppBar` một dòng: back 34 + "Bảo mật & phiên" (16.5 ExtraBold).
2. **Body** (padding `6 16 14`, gap 13):
   - `NumberedSectionHeader` "01" "TRẠNG THÁI TÀI KHOẢN".
   - Thẻ (trắng, bo 16, padding 12×14, gap 10): icon 18 + "an.nguyen@example.com" (12.5 Bold) / "Email đã xác minh · Hoạt động bình thường" (10 SemiBold `#2B7A4B`); vạch 1px; "Đổi mật khẩu tài khoản" (12.5 Bold) + "Cập nhật ›" (11 Bold `primary`).
   - `NumberedSectionHeader` "02" "THIẾT BỊ ĐANG ĐĂNG NHẬP" · "2 phiên".
   - Sheet thiết bị (trắng, bo 18, padding 4×14): dòng (padding dọc 11, gap 10, ô icon 34 bo 9 icon 16): "Android · Pixel 7" (12.5 Bold) / "Đà Nẵng · Đang hoạt động" (10 Regular) + badge "Thiết bị này" (xanh lá; ô icon nền `#E8F5EC`); "Chrome · Windows" / "Đăng nhập 14/11/2026 · 20:10" (ô icon nền `#FBF7F0`).
   - `Button` biến thể **danger-outline** full: nền trắng, viền 1.2 `#E6B5A8`, bo 13, padding dọc 11, "Đăng xuất tất cả thiết bị khác" (12.5 Bold `#B8422B` → dùng `danger #B42318`).

## GS02–GS03 Hồ sơ & minh chứng (gia sư)
- Node `90:1126` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS02-figma.png`
1. **Header** (padding `14 16 4`, gap 10): `BrandHeader` gia sư; hàng định danh gap 12: avatar 52 + huy hiệu xác minh 18 ở (36,36); "Nguyễn Thu Hà" (18.5 ExtraBold) + pill (nền `#E8F5EC`, padding 2×8, icon 11) "Đã xác thực: Toán 8, đại số · #7f3a9c21" (9.5 Bold `#2B7A4B`).
2. **Body** (padding 10×16, gap 12):
   - `NumberedSectionHeader` "01" "HỌC PHÍ & PHƯƠNG PHÁP" + liên kết "Sửa ›" (10 Bold `primary`).
   - Thẻ hồ sơ (trắng, bo 18, padding 13×14, gap 10): 2 cột ngăn vạch 1×30 + khoảng 12: "Giá cơ sở / 60 phút" (9.5 Medium `#8C95A6`) / "250.000 ₫" (16 ExtraBold `primary`); "Kinh nghiệm (tự khai)" / "24 tháng" (15 ExtraBold). Hộp trích dẫn (nền `#FFFBF2`, viền `#EFE5D2`, bo 10, padding 8×11): "“Tôi dạy Toán THCS 2 năm, tập trung vào đại số lớp 8. Mỗi buổi cho học sinh tự làm trước và chữa lỗi ngay.”" (11 Regular).
   - `NumberedSectionHeader` "02" "MINH CHỨNG CHUYÊN MÔN" · "Bảo mật nội bộ".
   - Thẻ minh chứng (trắng, bo 16, padding 12×14, gap 9): ô icon 36 bo 10 nền `#FCECE0` (icon 18) + "bang-su-pham-toan.pdf" (12.5 Bold) / "1,8 MB · Đã kiểm duyệt · Không công khai" (10 Medium `#2B7A4B`); nút trung tính full "Nộp phiên bản minh chứng mới" (nền `#FBF7F0`, viền `#E5D8C5`, bo 10, padding dọc 8, 11.5 Bold).
3. `NavigationBar` gia sư, mục chọn "Tài khoản".

## GS06 Học liệu của lớp (mặc định)
- Node `206:470` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS06-figma.png`
1. **Header**: `BrandHeader` gia sư; eyebrow "Lớp Toán 8 · đại số" + "Học liệu của lớp" (22 ExtraBold); phải `Button` chính `sm` "Tải tệp".
2. **Body** (padding 10×16, gap 13):
   - **ClassTabs** (`Segment` dạng viên thuốc, gap 8; padding 7×14, bo 99, 12 ExtraBold): "Tổng quan lớp" (chưa chọn: nền `#FBF7F0`, viền `#EAE0D2`, chữ `textMuted`), "Học liệu" (chọn: nền `primary` theo FK-16, chữ trắng).
   - `SectionHeader` "HỌC LIỆU CỦA LỚP" + badge xanh lá "4/20 đang dùng".
   - **MaterialList** (trắng, viền `#E5D8C5`, bo 18, padding 4×14) gồm `MaterialRow` (padding dọc 11, gap 10): huy hiệu trạng thái tròn 24 (ký hiệu 11 ExtraBold), tên (12.5 Bold), mô tả (10.5 Regular), nhãn phải (11 Bold):
     - Cần xem lại: huy hiệu "!" (nền `primary` — Figma `#DF6A1F` có chữ nên đổi), "Bài tập phân thức" / "DOCX · Cần bạn xem lại văn bản trích xuất" (`primary`) / "Xem lại ›" (`primary`).
     - Sẵn sàng: "✓" nền `#2B7A4B`, "Đề cương ôn tập chương 1" / "PDF · 12 trang · Bản 1 · Đã xác nhận" (`textMuted`) / "Sẵn sàng" (`#2B7A4B`).
     - Đang xử lý: "…" nền `#FBF7F0` viền `#EAE0D2` chữ `#8C95A6`, "Phiếu luyện tập tuần 3" / "PDF · Đang trích xuất văn bản" / "Đang xử lý" (`#8C95A6`).
     - Lỗi: "×" nền `danger #B42318`, "Ảnh chụp đề kiểm tra" / "Tệp không có văn bản (ảnh hoặc bản quét)" (`danger`) / "Lỗi ›" (`danger`).
   - `Notice` info vạch trái (`206:667`): "Tải xong chưa phải là dùng được" / "Sau khi tải, hệ thống trích xuất văn bản. Bạn xem lại đoạn nguồn rồi xác nhận thì học liệu mới dùng được để soạn bài." — ảnh `img/Notice-info.png`.
3. `NavigationBar` gia sư, mục chọn "Lớp học".

## GS06 Tải học liệu (nhập thông tin)
- Node `206:826` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS06b-figma.png`
1. `TopAppBar`: back + "Tải học liệu" / "Lớp Toán 8 · đại số".
2. **Body** (padding `4 16 12`, gap 13):
   - Thẻ tệp đã chọn (dạng `MaterialList` một dòng): "✓" xanh lá, "de-cuong-chuong-1.pdf" / "PDF · 2,1 MB · Đổi tệp" / "Đổi ›" (11 Bold `#2B7A4B`).
   - `TextField` biến thể **form** (gap 6): nhãn "Tên hiển thị" (11 SemiBold `textMuted`), ô trắng viền `divider #E7DBCC` bo 12 padding 10×12, giá trị "Đề cương ôn tập chương 1" (12.5 Regular `text`), gợi ý "Tối đa 200 ký tự. Phụ huynh thấy tên này khi được cấp quyền." (10.5 Regular `#6F7C8F` → dùng `textMuted`).
   - `TextField` multiline (min-height 72): "Căn cứ được dùng tệp" / "Tài liệu tôi tự soạn cho lớp này." / gợi ý "Ví dụ: tự soạn, sách giáo khoa của học sinh, phụ huynh gửi. Tối đa 500 ký tự."
   - `Checkbox` 18 bo 5 (chọn: Figma nền `#DF6A1F` + "✓" trắng → dùng `primary`) + "Tôi xác nhận được phép dùng tệp này cho lớp và không đưa thông tin liên hệ cá nhân vào tệp." (11.5 Regular), gap 10, căn trên.
3. `StickyActionBar` không tóm tắt: "Hủy" (trung tính) + "Tải lên ›" (chính).

## GS07 Nguồn và quyền (sẵn sàng)
- Node `207:646` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS07-figma.png`
1. `TopAppBar`: back + "Đề cương ôn tập chương 1" / "PDF · 12 trang · Bản 1"; phải badge "Sẵn sàng" (nền `#FCECE0`, 10 Bold `primary`). Tiêu đề dài phải cắt 1 dòng (`numberOfLines={1}`), không vỡ dòng.
2. **Body** (padding `4 16 12`, gap 13):
   - `SectionHeader` "AI ĐƯỢC DÙNG" + badge xanh lá "2 người".
   - Sheet quyền (dạng `MaterialList`): "✓" xanh lá "Bạn (gia sư)" / "Người tải · xem, tải về, dùng để soạn bài"; "✓" "Phụ huynh của lớp" / "Xem tệp gốc · Không tải về".
   - `SectionHeader` "DÙNG CHO AI".
   - Sheet một dòng trạng thái tắt: huy hiệu "–" (nền `#FBF7F0`, viền `#EAE0D2`, chữ `#8C95A6`), "AI đang tắt" (12.5 Bold `textMuted`) / "Lát này chưa dùng AI. Soạn bài thủ công vẫn dùng được nguồn này." (10.5 Regular `#8C95A6`).
   - `Notice` warn vạch trái (`207:813`): "Thu hồi là thu hồi cả phiên bản" / "Không ai mở, tải hay dùng phiên bản này để soạn bài được nữa, và bài soạn đã công bố có dùng nó sẽ bị ẩn. Bản đã tải về máy trước đó thì không xóa được." — ảnh `img/Notice-warn.png`.
3. `StickyActionBar` không tóm tắt: nút trung tính "Thu hồi phiên bản" + nút chính "Cấp quyền ›".

## GS08 Soạn bài cho buổi (bối cảnh, AI tắt)
- Node `209:512` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS08-figma.png`
1. `TopAppBar`: back + "Soạn bài cho buổi" / "Lớp Toán 8 · đại số".
2. **Body** (padding `4 16 12`, gap 13):
   - Sheet buổi một dòng: huy hiệu số "3" (nền `#FCECE0`, chữ `primary`), "Buổi 3 · Thứ 2, 21/12" / "18:00–19:30 · 90 phút" + "Đổi ›" (11 Bold `text`).
   - `SectionHeader` "MỤC TIÊU ĐANG HIỆU LỰC".
   - Ghi chú giấy (nền `#FFFBF2`, viền `#E6D9C3`, bo 16, padding 12×14, gap 5): "“Củng cố hằng đẳng thức và phân thức đại số trước kỳ thi học kỳ 1.”" / "Mục tiêu lớp · bản đang hiệu lực".
   - `TextField` form "Chủ đề buổi" — "Rút gọn phân thức".
   - `SectionHeader` "NGUỒN DÙNG CHO BÀI" + badge "2/5 đã chọn".
   - Sheet nguồn chọn nhiều: dòng chọn (huy hiệu "✓" xanh lá) "Đề cương ôn tập chương 1" / "PDF · Sẵn sàng", "Bài tập phân thức" / "DOCX · Sẵn sàng"; dòng không chọn được (huy hiệu trống nền `#FBF7F0` viền `#EAE0D2`, tên `textMuted`, mô tả `#8C95A6`): "Phiếu luyện tập tuần 3" / "Đang xử lý · chưa chọn được"; "Phiếu kiểm tra 15 phút" / "PDF · Chưa cấp quyền cho phụ huynh" + "Cấp quyền ›".
   - Sheet "AI đang tắt" / "Lát này soạn thủ công. Nguồn đã chọn vẫn gắn được vào từng hoạt động."
3. `StickyActionBar` một nút: "Soạn thủ công ›".

## GS09 Biên tập bản soạn
- Node `209:854` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS09-figma.png`
1. `TopAppBar`: back + "Rút gọn phân thức" / "Buổi 3 · 90 phút · Nháp, bản 1"; phải badge "Nháp" (cam).
2. **Body** (padding `4 16 12`, gap 13):
   - `TextField` form multiline (min-height 64) "Mục tiêu buổi" — "Học sinh rút gọn được phân thức có dùng hằng đẳng thức, nêu đúng điều kiện xác định."
   - `SectionHeader` "HOẠT ĐỘNG THEO PHÚT" + badge cam "80/90 phút".
   - Sheet hoạt động (dạng `MaterialList`, huy hiệu số nền `#FCECE0` chữ `primary`, nhãn phải 11 Bold `text` là số phút): "1" "Ôn tập hằng đẳng thức" / "Nguồn: Đề cương chương 1 · trang 3" / "15′"; "2" "Rút gọn phân thức có hướng dẫn" / "Nguồn: Bài tập phân thức · Bài 1" / "35′"; "3" "Tự luyện và chữa bài" / "Tự biên soạn" / "30′".
   - `Notice` warn vạch trái: "Tổng thời gian chưa bằng buổi học" / "Các hoạt động mới có 80 phút, buổi học 90 phút. Thêm hoặc sửa hoạt động trước khi duyệt."
   - Sheet một dòng: huy hiệu "2" xám, "Bài tập về nhà · Đáp án dự kiến" / "Đáp án chỉ bạn thấy, không công bố cho phụ huynh" + "Sửa ›" (11 Bold `#8C95A6`).
3. `StickyActionBar` không tóm tắt: "Lưu nháp" (trung tính) + "Xem lại để duyệt ›" (chính).

## GS10 Duyệt và công bố (đã duyệt, chưa công bố)
- Node `225:527` · Vai: gia sư · Ảnh: `docs/ai/acceptance/ui-2026-12-14/GS10-figma.png`
1. `TopAppBar`: back + "Duyệt bài: Rút gọn phân thức" / "Buổi 3 · Thứ 2, 21/12 · Bản 1"; phải badge "Đã duyệt" (cam). Tiêu đề cắt 1 dòng.
2. **Body** (padding `4 16 12`, gap 13):
   - `Notice` info vạch trái: "Đã duyệt, chưa công bố" / "Bản này đã duyệt nhưng phụ huynh chưa thấy. Bấm "Công bố ›" để gửi cho lớp."
   - `SectionHeader` "KIỂM TRA TRƯỚC KHI CÔNG BỐ" + badge xanh lá "Đạt 4/4".
   - Checklist (dạng `MaterialList`, cả 4 dòng huy hiệu "✓" xanh lá): "Tổng thời gian 90/90 phút" / "Khớp thời lượng buổi"; "2 nguồn còn quyền" / "Đề cương chương 1 · Bài tập phân thức"; "Không còn cảnh báo" / "Đã xử lý hết"; "Đáp án dự kiến để riêng" / "Phụ huynh không thấy phần này".
3. `StickyActionBar` không tóm tắt: "Quay lại sửa" + "Công bố ›".

## CL06 Bài soạn đã công bố
- Node `210:1094` · Vai: phụ huynh (xem bài gia sư đã công bố) · Ảnh: `docs/ai/acceptance/ui-2026-12-14/CL06-figma.png`
1. `TopAppBar`: back + "Rút gọn phân thức" / "Buổi 3 · Thứ 2, 21/12 · 90 phút". Không dock, không thanh đáy.
2. **Body** (padding `4 16 12`, gap 13):
   - Ghi chú giấy: "“Học sinh rút gọn được phân thức có dùng hằng đẳng thức, nêu đúng điều kiện xác định.”" / "Mục tiêu buổi · Gia sư tự biên soạn".
   - `SectionHeader` "HOẠT ĐỘNG" + badge xanh lá "90 phút".
   - Sheet hoạt động (huy hiệu số cam, phút bên phải): "1" "Ôn tập hằng đẳng thức" / "Nguồn: Đề cương ôn tập chương 1" / "15′"; "2" "Rút gọn phân thức có hướng dẫn" / "Nguồn: Bài tập phân thức" / "35′"; "3" "Tự luyện và chữa bài" / "Gia sư tự biên soạn" / "40′".
   - `SectionHeader` "BÀI TẬP VỀ NHÀ" + badge "1 bài".
   - Sheet một dòng: huy hiệu "✎" (cam), "Rút gọn 2 phân thức" / "Làm vào vở, nộp đầu buổi 4".

---

## Bảng tra nhanh
| Mã | Node | Vai | Đầu màn | Đáy màn |
|---|---|---|---|---|
| PH01 | `88:28` | Phụ huynh | BrandHeader + chào | Dock PH · Tổng quan |
| PH02 | `90:1062` | Phụ huynh | BrandHeader + tiêu đề + nút sm | Dock PH · Tài khoản |
| PH03 | `88:136` | Phụ huynh | BrandHeader + tiêu đề + nút sm | Dock PH · Tìm gia sư |
| PH04 | `88:205` | Phụ huynh | StepProgressHeader 1/2 | StickyActionBar 2 nút + tóm tắt |
| PH05 | `88:268` | Phụ huynh | StepProgressHeader 2/2 | StickyActionBar 2 nút + tóm tắt |
| PH06 | `88:338` | Phụ huynh | BrandHeader thanh | Dock PH · Tìm gia sư |
| PH07 | `88:589` | Phụ huynh | ProfileHero (TopAppBar trong) | StickyActionBar 1 nút + giá |
| PH08 | `88:670` | Phụ huynh | TopAppBar 2 dòng | StickyActionBar 1 nút + tóm tắt |
| PH09 | `88:762` | Phụ huynh | BrandHeader + tiêu đề + FilterChips | Dock PH · Tìm gia sư |
| CL02 | `89:347` | Phụ huynh | BrandHeader thanh + IllustratedHeader | Dock PH · Lớp học |
| CL01 | `89:562` | Phụ huynh | BrandHeader thanh + IllustratedHeader | Dock PH · Lớp học |
| COM01 | `89:773` | Chung | BrandHeader + tiêu đề + FilterChips | Dock · Thông báo |
| GS01 | `90:582` | Gia sư | BrandHeader GS + chào | Dock GS · Tổng quan |
| GS02–03 | `90:1126` | Gia sư | BrandHeader GS + định danh | Dock GS · Tài khoản |
| GS04 | `90:742` | Gia sư | BrandHeader GS + tiêu đề + nút sm | Dock GS · Lớp học |
| GS05 | `90:816` | Gia sư | TopAppBar + badge | StickyActionBar 2 nút |
| GS06 | `206:470` | Gia sư | BrandHeader GS + tiêu đề + nút sm | Dock GS · Lớp học |
| GS06 tải lên | `206:826` | Gia sư | TopAppBar | StickyActionBar 2 nút |
| GS07 | `207:646` | Gia sư | TopAppBar + badge | StickyActionBar 2 nút |
| GS08 | `209:512` | Gia sư | TopAppBar | StickyActionBar 1 nút |
| GS09 | `209:854` | Gia sư | TopAppBar + badge | StickyActionBar 2 nút |
| GS10 | `225:527` | Gia sư | TopAppBar + badge | StickyActionBar 2 nút |
| CL06 | `210:1094` | Phụ huynh | TopAppBar | — |
| AUTH01 | `90:901` | Chung | AuthHeader | — |
| AUTH02 | `90:961` | Chung | AuthHeader | — |
| AUTH03 | `90:991` | Chung | AuthHeader | — |
| AUTH06 | `90:1016` | Chung | TopAppBar 1 dòng | — |
