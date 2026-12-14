# Nền thiết kế (token)

Token là nguồn chung của Figma, mobile và web. Figma lưu bằng **Variables**, mobile trong `mobile/src/shared/ui/theme.ts`, web trong `web/src/app/globals.css`. Ba nơi cùng tên vai trò, cùng giá trị. Đổi một token: sửa Figma, tạo version, sửa bảng này và hai file code trong **cùng một PR** ([09](09-quy-trinh.md#đổi-sau-khi-duyệt)).

Đính duyệt trang `01 Foundations` v1 ([07](07-figma.md)); mọi giá trị v1 đã có trong code từ #95.

**Hai bộ trong lúc chuyển (từ 30/11/2026).** Mobile dùng bộ **v2 "Xưởng hình giấy"** (Đính duyệt ngày 29/11/2026, #278, Figma `87:2`), ở mục [Mobile v2](#mobile-v2-xưởng-hình-giấy) ngay dưới. Web quản trị vẫn dùng bộ **v1** ở các mục từ "Màu (web quản trị, v1)" trở đi, đến khi có Issue web riêng (quyết định 2 của #278). Khoảng cách, icon, kích thước, chuyển động và trợ năng ở cuối file dùng chung cho cả hai.

## Mobile v2 "Xưởng hình giấy"
Nguồn: biến `pc-*` và style `PC / …` của Figma (`87:7`, các frame màn `88:26`, `89:345`, `90:580`, `90:899`), đọc ngày 30/11/2026. Mobile `colors.` giữ tên vai trò của v1 để màn hình không phải đổi; vai trò mới là `card`, `accent`, `accentSurface`, `secondarySurface`.

### Màu
| Figma biến | Mobile `colors.` | Giá trị | Dùng cho |
|---|---|---|---|
| `pc-bg-canvas` | `background` | `#FAF4EA` | Nền màn hình (giấy kem) |
| `pc-bg-subtle` | `surface` | `#F3ECE1` | Nền khối, ô nhập, thẻ chưa chốt |
| `pc-bg-surface` | `card` | `#FFFFFF` | Thẻ giấy, dock, nút phụ dạng viền |
| `pc-text-primary` | `text` | `#1D2B44` | Chữ chính |
| `pc-text-secondary` | `textMuted` | `#526075` | Chữ phụ, chú thích |
| (thêm, xem dưới) | `border` | `#8B7A66` | Viền ô nhập, icon mang nghĩa |
| `pc-border-paper` | `divider` | `#E7DBCC` | Mép giấy, đường kẻ trang trí; không làm viền ô nhập |
| (thêm, xem dưới) | `primary` | `#B04D0A` | Nút chính, liên kết, focus, chữ cam |
| (thêm, xem dưới) | `primaryPressed` | `#8F3F08` | Nút chính khi nhấn, mép dày của nút chính |
| `pc-text-on-brand` | `onPrimary` | `#FFFFFF` | Chữ trên `primary` |
| `pc-brand-primary` | `accent` | `#DF6E1D` | Chỉ trang trí không mang chữ: băng phiếu, nút giữa dock, chấm |
| `pc-bg-orange-soft` | `accentSurface` | `#FDECD8` | Nền chip đếm, nền lựa chọn đang chọn |
| `pc-bg-blue-soft` | `secondarySurface` | `#DCE8F4` | Nền nút phụ (Tactile Button Blue) |
| `pc-status-info` | `info` | `#1D4E89` | Thông tin, đang gửi |
| (đầu phiếu buổi học) | `infoSurface` | `#ECF3FB` | Nền thông báo thông tin, đầu phiếu buổi học |
| `pc-status-success` | `success` | `#266838` | Đã xác nhận, dấu buổi đã chốt |
| `pc-status-success-bg` | `successSurface` | `#E2F2E6` | |
| (giữ v1) | `warning` | `#8A5A00` | Chưa rõ kết quả, bản cũ, sắp hết hạn |
| (giữ v1) | `warningSurface` | `#FFF4DB` | |
| (giữ v1) | `danger` | `#B42318` | Lỗi, mất quyền, thao tác không hoàn tác |
| (giữ v1) | `dangerSurface` | `#FDECEA` | |
| (v2, FK-16) | `accentSoft` | `#FCECE0` | Nền tab chọn trên dock, ô icon, badge cam |
| (v2, FK-16) | `accentBorder` | `#F2C6A2` | Viền thẻ ưu tiên, chip chọn, Notice cảnh báo |
| (v2, FK-16) | `secondaryText` | `#214B7A` | Chữ trên nền xanh (nút phụ, FAB) |
| (v2, FK-16) | `successStrong` | `#2B7A4B` | Chữ và nền xanh lá: đã chốt, ngày chọn |
| (v2, FK-16) | `successSoft` | `#E8F5EC` | Nền xanh lá nhạt |
| (v2, FK-16) | `successBorder` | `#9AD0AC` | Viền xanh lá |
| (v2, FK-16) | `successAccent` | `#3D9A5F` | Bước đã xong, gạch ngày chọn; trang trí |
| (v2, FK-16) | `dangerBorder` | `#E6B5A8` | Viền nút nguy hiểm dạng viền |
| (v2, FK-16) | `cardBorder` | `#E5D8C5` | Viền thẻ giấy và dock |
| (v2, FK-16) | `rule` | `#EAE0D2` | Vạch ngăn trong thẻ, viền ô trung tính |
| (v2, FK-16) | `ruleStrong` | `#DFD3C2` | Vạch của tiêu đề mục |
| (v2, FK-16) | `field` | `#FBF7F0` | Nền ô nhập, nút trung tính, ô tuần |
| (v2, FK-16) | `paperNote` | `#FFFBF2` | Thẻ ghi chú giấy |
| (v2, FK-16) | `paperNoteBorder` | `#E6D9C3` | Viền thẻ ghi chú giấy |
| (v2, FK-16) | `brandBar` | `#F3E8D6` | Thanh thương hiệu, hero, đầu màn đăng nhập |
| (v2, FK-16) | `warnSoft` | `#FFF9F2` | Nền Notice cảnh báo |
| (v2, FK-16) | `infoSoft` | `#E3EEF9` | Nền Notice thông tin |
| (v2, FK-16) | `infoBorder` | `#C4D8EE` | Viền Notice thông tin |
| (v2, FK-16) | `textFaint` | `#8C95A6` | Chữ mờ lặp lại (giờ, mốc); 3,0:1, không mang nghĩa một mình |
| (SVG, FK-16) | `illusBlueBase` | `#BFD5E8` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusBlueEdge` | `#9BB8D2` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusLeaf` | `#7CA854` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusLeafLight` | `#92BC68` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusClockEdge` | `#C45C14` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusClock` | `#EA812C` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusClockLight` | `#F5A158` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusClockFace` | `#FBF5EB` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusClockRule` | `#E7D8C4` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusTick` | `#536885` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusHand` | `#2D4C73` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusInk` | `#4B80B3` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusShadow` | `#DFD2C0` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusBookBlue` | `#86B1D6` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusBookOrange` | `#E87D29` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusPage` | `#FCF6EC` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusPageEdge` | `#E5D7C5` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusRuleBlue` | `#7FAAD0` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |
| (SVG, FK-16) | `illusRuleLight` | `#A7C4DE` | Chỉ trang trí minh họa; không mang chữ hay nghĩa |

**Độ tương phản**, đo ngày 30/11/2026 theo công thức WCAG 2.1. Đạt AA nếu chữ ≥ 4,5:1, viền ô nhập và icon mang nghĩa ≥ 3:1.

| Cặp | Tỉ lệ | Cặp | Tỉ lệ |
|---|---|---|---|
| text / background | 12,96 | text / surface | 12,08 |
| textMuted / background | 5,84 | textMuted / surface | 5,44 |
| textMuted / secondarySurface | 5,14 | text / secondarySurface | 11,40 |
| primary / background | 4,91 | primary / card | 5,37 |
| primary / surface | 4,57 | primary / infoSurface | 4,80 |
| primary / accentSurface | 4,64 | onPrimary / primary | 5,37 |
| onPrimary / primaryPressed | 7,29 | info / infoSurface | 7,50 |
| success / successSurface | 5,79 | onPrimary / success | 6,73 |
| danger / dangerSurface | 5,75 | warning / warningSurface | 5,42 |
| border / background | 3,78 | border / surface | 3,53 |
| accent / background | 3,01 | Chỉ trang trí, không mang chữ | |
| divider / background | 1,25 | Chỉ trang trí, không mang nghĩa | |

### Khác so với Figma v2
Huy giao agent chọn ngày 30/11/2026, không chờ Đính; Đính rà trong PR nền của #278. Lý do chung: tiêu chí AA ở trên và ADR-0009 thắng phần nhìn (thứ tự ưu tiên trong `AGENTS.md`).
- **Nút chính và chữ cam dùng `#B04D0A`, không dùng `#DF6E1D`.** Chữ trắng trên `#DF6E1D` chỉ 3,29:1, chữ `#DF6E1D` trên nền kem 3,01:1. `#B04D0A` là màu mép nút cam có sẵn trong Figma, đạt 5,37 và 4,91. `#C1570D` (`pc-brand-primary-deep`) đạt 4,53 với chữ trắng nhưng chỉ 4,14 khi làm chữ trên nền kem, nên không dùng làm `primary`. `#DF6E1D` giữ làm `accent` cho chi tiết không mang chữ.
- **Viền ô nhập `#8B7A66`.** `pc-border-strong` `#C8B8A4` chỉ 1,94:1 trên nền trắng; cần ≥ 3:1. Chọn màu nâu ấm cùng tông giấy.
- **`infoSurface` `#ECF3FB`** (nền đầu phiếu buổi học trong `87:18`) thay `#DCE8F4`, vì `primary` trên `#DCE8F4` chỉ 4,32:1. `#DCE8F4` vẫn là nền nút phụ, chữ trên đó là `text`.
- **Lỗi và cảnh báo giữ màu v1**, vì v2 không có; cả hai đạt trên nền kem.
- **Dấu buổi đã chốt dùng `success`, không dùng `pc-brand-leaf` `#689F52`**, vì đây là trạng thái, và icon trắng trên `#689F52` chỉ 3,15:1.
- **Không thêm Nunito.** Tiêu đề và số dùng Be Vietnam Pro 800 và 700 trong gói đã duyệt, không thêm gói font (ADR-0009, quyết định 4 của #278), và giữ một bộ dấu tiếng Việt thống nhất.

### Chữ
Be Vietnam Pro, 5 độ đậm: 400, 500, 600, 700, 800 (cùng gói `@expo-google-fonts/be-vietnam-pro` 0.4.1 đã duyệt).

| Figma text style | Mobile `typography.` | Cỡ / dòng | Đậm | Dùng cho |
|---|---|---|---|---|
| `PC / Display` | `title` | 28 / 36 | 800 | Tiêu đề màn hình |
| `PC / Heading` | `heading` | 18 / 26 | 700 | Tiêu đề khối, giờ trên phiếu buổi học |
| `PC / Body` | `body` | 14 / 21 | 400 | Nội dung, ô nhập |
| `PC / Body Strong` | `bodyStrong` | 14 / 20 | 600 | Giá, tên người, chữ nút |
| `PC / Label` | `label` | 13 / 19 | 600 | Nhãn ô nhập, nhãn trạng thái, liên kết |
| `PC / Caption` | `caption` | 12 / 17 | 500 | Chú thích, thời điểm |
| `PC / Micro` | `badge` | 11 / 16 | 600 | Chip đếm, số trong badge; phóng tối đa 1,3 lần (OP-22) |
| `PC / Numeral` | `dateNumeral` | 20 / 26 | 800 | Chỉ số ngày trên phiếu buổi học |
| `v2 Screen title` | `screenTitle` | 23 / 31 | 800 | Tiêu đề màn cấp cao |
| `v2 Auth title` | `authTitle` | 22 / 30 | 800 | Đầu màn đăng nhập, đăng ký |
| `v2 Profile name` | `profileName` | 20 / 27 | 800 | Tên trên hồ sơ |
| `v2 App bar` | `appBarTitle` | 16.5 / 23 | 800 | Tiêu đề TopAppBar, StepProgressHeader |
| `v2 Card title` | `cardTitle` | 15 / 21 | 800 | Tên gia sư, tiêu đề phiếu |
| `v2 Button` | `buttonLg` | 13.5 / 19 | 800 | Nút chính, thanh hành động |
| `v2 Body small` | `bodySm` | 13 / 19 | 400 | Thân chữ trong thẻ |
| `v2 Row title` | `rowTitle` | 12.5 / 17.5 | 700 | Dòng danh sách, thông báo |
| `v2 Field` | `field` | 12.5 / 17.5 | 400 | Giá trị ô nhập |
| `v2 Button small` | `buttonSm` | 11.5 / 16 | 800 | Nút nhỏ trong thẻ |
| `PC / Micro` | `micro` | 11 / 15.5 | 600 | Chip con, eyebrow, StatusPill |
| `v2 Section label` | `sectionLabel` | 10.5 / 15 | 700 | Tiêu đề mục chữ HOA |
| `v2 Meta` | `meta` | 10.5 / 15 | 400 | Dòng phụ trong thẻ |
| `v2 Dock label` | `dockLabel` | 9.5 / 13.5 | 500 | Nhãn dock (chọn: 700 qua `fonts.bold`) |

Figma ghi Heading 18/25, Label 13/18, Micro 11/15; mobile cao hơn 1 điểm để giữ quy tắc dòng ≥ 1,4 lần cỡ chữ. Bảng v2 (FK-16) lấy đúng cỡ Figma nên `screenTitle`, `authTitle`, `profileName` dưới 1,4 lần như `title`; chữ nhỏ hơn 12 chỉ dùng cho nhãn ngắn. Ngoại lệ còn lại: `title` 28/36 (1,29) như Figma, vì tiêu đề một dòng có khoảng trống trên dưới; `dateNumeral` chỉ chứa số.

### Bo góc
| Mobile `radius.` | Giá trị | Dùng cho |
|---|---|---|
| `sm` | 8 | Ô nhập, chip, nhãn trạng thái |
| `md` | 12 | Nút (Figma 13), ô tuần, khối ngày |
| `lg` | 18 | Thẻ giấy, phiếu buổi học (Figma 18–20), dock |
| `full` | 999 | Nhãn dạng viên thuốc, dấu buổi |
| `xs` | 6 | Huy hiệu, tag nhỏ (v2) |
| `field` | 11 | Ô nhập (v2) |
| `button` | 13 | Nút (v2) |
| `card` | 20 | Thẻ giấy lớn (v2) |
| `sheet` | 22 | Sheet (v2) |
| `dock` | 24 | Dock nổi (v2) |
| `hero` | 26 | Khối hero, header minh họa (v2) |

### Độ nổi
v2 dùng đổ bóng giấy, thay quy tắc "không bóng" của v1 cho mobile. Mobile `shadows.` là chuỗi `boxShadow` của React Native (New Architecture).

| Figma effect | Mobile `shadows.` | Dùng cho |
|---|---|---|
| `PC / Paper Card` | `paper` | Thẻ giấy thường |
| `PC / Stacked Paper Card` | `stackedPaper` | Phiếu buổi học, sổ chu kỳ |
| `PC / Paper Float` | `float` | Dock nổi, bảng chọn |
| `PC / Sticky Bar` | `sticky` | Thanh tác vụ cố định dưới đáy (`StickyActionBar`, FK-16) |
| `PC / Tactile Button Orange` | `tactilePrimary` | Nút chính; mép dày dùng `primaryPressed` thay `#B04D0A` để mép vẫn đậm hơn nền nút |
| `PC / Tactile Button Blue` | `tactileSecondary` | Nút phụ |

Không đổ bóng màn hình, ô nhập, nhãn hay khối thông báo.

## Màu (web quản trị, v1)
Giữ bảng màu hiện tại (Đính chọn giữ xanh dương đậm, 07/11/2026). Chỉ nền sáng.

| Figma `color/…` | Mobile `colors.` | Web biến CSS | Giá trị | Dùng cho |
|---|---|---|---|---|
| `bg/default` | `background` | `--background` | `#FFFFFF` | Nền màn hình |
| `bg/subtle` | `surface` | `--muted`, `--secondary` | `#F4F6F8` | Nền khối, ô nhập, thẻ chưa chốt |
| `text/default` | `text` | `--foreground` | `#14181F` | Chữ chính |
| `text/muted` | `textMuted` | `--muted-foreground` | `#4A5361` | Chữ phụ, chú thích |
| `border/default` | `border` | `--border`, `--input` | `#7A8494` | Viền ô nhập, viền thẻ chưa chốt |
| `border/subtle` | `divider` | `--divider` | `#D5DAE1` | Đường phân cách trang trí, không dùng cho viền ô nhập |
| `brand/primary` | `primary` | `--primary`, `--ring` | `#0B5CAD` | Nút chính, liên kết, focus, khối ngày của thẻ lịch |
| `brand/primary-pressed` | `primaryPressed` | `--primary-pressed` | `#08467F` | Trạng thái nhấn của nút chính |
| `brand/on-primary` | `onPrimary` | `--primary-foreground` | `#FFFFFF` | Chữ trên nền primary |
| `status/info` | `info` | `--primary` | `#0B5CAD` | Thông tin, đang gửi |
| `status/info-bg` | `infoSurface` | `--accent` | `#E8F1FB` | Nền thông báo thông tin, nền nút phụ khi nhấn (Đính chốt 21/11/2026, #188) |
| `status/success` | `success` | `--success` | `#1E6B34` | Đã xác nhận |
| `status/success-bg` | `successSurface` | `--success-surface` | `#E7F5EC` | |
| `status/warning` | `warning` | `--warning` | `#8A5A00` | Chưa rõ kết quả, bản cũ, sắp hết hạn |
| `status/warning-bg` | `warningSurface` | `--warning-surface` | `#FFF4DB` | |
| `status/danger` | `danger` | `--destructive` | `#B42318` | Lỗi, mất quyền, thao tác không hoàn tác |
| `status/danger-bg` | `dangerSurface` | `--destructive-surface` | `#FDECEA` | |

**Độ tương phản**, đo ngày 07/11/2026 theo công thức WCAG 2.1. Đạt AA nếu chữ ≥ 4,5:1, viền ô nhập và icon mang nghĩa ≥ 3:1.

| Cặp | Tỉ lệ | Cặp | Tỉ lệ |
|---|---|---|---|
| text / background | 17,79 | primary / background | 6,67 |
| text / surface | 16,42 | primary / surface | 6,16 |
| textMuted / background | 7,77 | onPrimary / primary | 6,67 |
| textMuted / surface | 7,18 | onPrimary / primaryPressed | 9,58 |
| textMuted / infoSurface | 6,81 | primary / infoSurface | 5,85 |
| danger / dangerSurface | 5,75 | danger / background | 6,57 |
| warning / warningSurface | 5,42 | success / successSurface | 5,82 |
| border / background | 3,78 | border / surface | 3,49 |
| divider / background | 1,41 | Chỉ trang trí, không mang nghĩa | |

Quy tắc màu:
- Màn hình không viết mã màu. Figma không dùng màu rời, chỉ dùng variable.
- Primary chỉ cho **một** nút chính mỗi màn hình, liên kết, focus và khối ngày của thẻ lịch. Không tô nền lớn bằng primary.
- Màu trạng thái chỉ cho trạng thái. Không dùng `success` làm màu trang trí.
- Không gradient, không bóng xám đổ đều mọi thẻ ([08](08-chong-ai-slop.md)).

## Chữ (web quản trị, v1)
Font **Be Vietnam Pro** (Đính chọn, 07/11/2026). Mã nguồn mở, có đủ dấu tiếng Việt. Dùng 3 độ đậm: 400, 500, 600.

| Figma text style | Mobile `typography.` | Cỡ / dòng | Đậm | Dùng cho |
|---|---|---|---|---|
| `title` | `title` | 24 / 32 | 600 | Tiêu đề màn hình |
| `heading` | `heading` | 18 / 26 | 600 | Tiêu đề khối, giờ trên thẻ lịch |
| `body` | `body` | 16 / 24 | 400 | Nội dung, ô nhập |
| `body-strong` | `bodyStrong` | 16 / 24 | 500 | Giá, tên người trong thẻ |
| `label` | `label` | 14 / 20 | 500 | Nhãn ô nhập, nhãn trạng thái, nút |
| `caption` | `caption` | 13 / 18 | 400 | Chú thích, thời điểm |
| `date-numeral` | `dateNumeral` | 28 / 32 | 600 | Chỉ số ngày trong khối ngày của thẻ lịch |
| `badge` (chữ số badge, Figma 8:232) | `badge` | 11 / 16 | 400 | Chỉ số đếm trong badge của `NavigationBar` (Đính, 22/11/2026, #95); phóng tối đa 1,3 lần (OP-22) |

- **Chiều cao dòng bắt buộc.** Dấu tiếng Việt chồng (ệ, ẫ, ặ) bị cắt khi dòng sát cỡ chữ. Mọi style đều có line height, ít nhất 1,4 lần cỡ chữ với chữ thường. Ngoại lệ theo bảng trên: `title` 24/32 (1,33) và `caption` 13/18 (1,38), Đính chốt giữ bảng ngày 21/11/2026 (#188); `date-numeral` chỉ chứa số, không có dấu.
- Không viết hoa toàn bộ. Viết hoa chữ đầu câu cho tiêu đề, nút và nhãn.
- Số tiền, giờ và ngày dùng chữ số cùng độ rộng (`tabular-nums` trên web, `fontVariant: ["tabular-nums"]` trên mobile) để cột thẳng hàng.
- Mobile tải font bằng `@expo-google-fonts/be-vietnam-pro` 0.4.1 với `expo-font` (v1 dùng 3 độ đậm, v2 thêm 700 và 800, xem mục Mobile v2), nạp lúc chạy bằng `useFonts` (vẫn chạy trên Expo Go); Đính duyệt gói ngày 14/11/2026 theo ADR-0009 (#95). Mỗi độ đậm là một `fontFamily` riêng trong `theme.ts`, không đặt `fontWeight`. Web tải qua `next/font/google` với tập con `vietnamese`.
- Web quản trị dùng cùng thang chữ. Bảng dữ liệu dùng `label` cho tiêu đề cột và `body` cho ô, không thu nhỏ dưới 14.

## Khoảng cách
Lưới 4. Giữ thang hiện có, thêm `xxl`.

| Figma `space/…` | Mobile `spacing.` | Giá trị | Dùng cho |
|---|---|---|---|
| `xs` | `xs` | 4 | Giữa icon và chữ |
| `sm` | `sm` | 8 | Trong một nhóm (nhãn với ô) |
| `md` | `md` | 16 | Lề trái phải màn hình mobile, giữa các ô |
| `lg` | `lg` | 24 | Giữa các khối |
| `xl` | `xl` | 32 | Trước nút chính, trên dưới trạng thái rỗng |
| `xxl` | `xxl` | 48 | Lề trang web quản trị |

"Thoáng" nghĩa là giữa các khối dùng `lg`, không dồn nhiều khối vào một màn hình, chứ không phải tăng cỡ mọi thứ.

## Bo góc (web quản trị, v1)
Đính chọn "bo tròn vừa".

| Figma `radius/…` | Mobile `radius.` | Giá trị | Dùng cho |
|---|---|---|---|
| `sm` | `sm` | 8 | Ô nhập, nút, nhãn trạng thái |
| `md` | `md` | 12 | Thẻ, khung thông báo, thẻ lịch |
| `full` | `full` | 999 | Nhãn dạng viên thuốc (đếm chưa đọc) |

Web: `--radius` đổi từ `0.625rem` sang `0.75rem` để shadcn/ui ra 8 và 12.

## Độ nổi (web quản trị, v1)
Không dùng bóng làm mặc định. Phân lớp bằng nền `surface` và viền `divider`. Chỉ thanh tác vụ cố định ở cuối màn hình mobile có viền trên `divider`. Hộp thoại và bảng chọn dùng nền tối mờ phía sau, không thêm bóng.

## Icon
- Một bộ icon dạng nét cho mỗi kênh, không trộn bộ. Đề xuất: Android dùng Material Symbols (Outlined), vì luật Android của Impeccable coi icon ngoài bộ của nền tảng là dấu hiệu app bê từ web sang; web quản trị dùng Lucide (đã có qua shadcn/ui). Gói mobile đã duyệt: `react-native-svg` bản Expo SDK 58 (15.16.0) cùng đường vẽ SVG Material Symbols Outlined trong `mobile/src/shared/ui/Icon.tsx` (Đính, 21/11/2026, comment rà #188; #95). Gói web đã duyệt: `lucide-react` 1.72.0, khóa đúng phiên bản theo quy tắc hai tuần (Đính, 22/11/2026, #95); web `Notice` dùng icon theo tone như mobile. Trong Figma dùng bản SVG của đúng bộ.
- Icon mang nghĩa luôn đi kèm chữ, hoặc có nhãn trợ năng nếu đứng một mình.
- Không đặt icon trang trí trên mỗi tiêu đề.

## Kích thước và lưới
| Kênh | Khung Figma | Ghi chú |
|---|---|---|
| Android | 360 × 800, kiểm thêm 412 × 915 | Lề `md`. Vùng chạm tối thiểu 48 × 48 (`minTouchSize`) |
| Web quản trị | 1280 × 800, kiểm thêm 1440 | Cột nội dung tối đa 1200, lề `xxl` |

## Chuyển động
- Chỉ dùng khi cho thấy điều vừa đổi: mở bảng chọn, thêm một dòng, chuyển trạng thái lệnh. 150–200 ms, giảm dần đều, không nảy.
- Không hiệu ứng khi tải trang, không trượt hiện từng khối.
- Tôn trọng cài đặt giảm chuyển động của hệ điều hành và trình duyệt.
- Tác vụ lâu (chạy gợi ý) dùng chỉ báo không xác định, không thanh phần trăm giả (baseline mục 9).

## Trợ năng (NFR12)
- Tương phản theo bảng trên. Đổi màu thì đo lại và ghi số ở đây.
- Chữ phóng 200%: mỗi màn hình có một khung Figma ở cỡ chữ 200% cho trạng thái nhiều chữ nhất, nút chính vẫn thấy và bấm được.
- Web: thứ tự Tab theo thứ tự đọc; focus thấy rõ, viền 2 màu `primary` đặc cách 2 (tương phản 6,67:1). Không dùng vòng focus mờ: `ring-ring/50` của shadcn chỉ đạt 2,33:1 ([10](10-ra-soat-nen-08-11.md)). Mọi tác vụ dùng được bằng bàn phím.
- Web: tạo kiểu cho vùng chọn chữ, thanh cuộn, `theme-color` theo token, không để mặc định của trình duyệt.
- Mobile: mỗi nút, icon, ô nhập có nhãn trợ năng; thông báo trạng thái dùng vùng đọc tự động (`accessibilityLiveRegion`), như `QueryScreen` đang làm.
