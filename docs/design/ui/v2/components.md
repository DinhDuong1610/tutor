# Component mobile v2 (Figma trang `87:2`)

Đặc tả component cho agent không mở được Figma, để dựng lại `mobile/src/shared/ui/` đúng frame v2. Màn hình dùng chúng ở [screens.md](screens.md). Nguồn: file `uuEo9SH3LxWcFbbHHFFBgl`, trang `87:2` "Xưởng hình giấy / Final Unified System".

## Quy ước
- **Đơn vị:** px trong Figma = dp trong React Native (frame 360 × 800). Số lẻ như 10.5, 16.5 giữ nguyên (`fontSize: 10.5` hợp lệ).
- **Nguồn số đo:** lấy từ `get_design_context` của từng node (ghi node). Chỗ ghi *ước lượng từ ảnh* là không có số đo trong Figma.
- **FK-16 (`docs/ai/DECISIONS.md`):**
  - Bố cục, component, cỡ chữ, khoảng cách theo Figma.
  - **Nút chính và mọi nền đặc có chữ trắng** dùng `colors.primary #B04D0A` (nhấn `primaryPressed #8F3F08`), thay cho `#DF6A1F`/`#DF6E1D` của Figma.
  - **Chữ cam** của Figma (`#B54F11`, `#C1570D`, cả chữ `#DF6A1F`) dùng `colors.primary`.
  - `colors.accent #DF6E1D` chỉ cho trang trí không mang chữ: chấm chưa đọc, vạch trái `Notice` warn, thanh bước, viền nét đứt, viền thẻ vai trò đang chọn, cung `ProgressRing`, phần đã kéo của `BudgetSlider`. Đầu lịch giấy ("THỨ 5" chữ trắng) và huy hiệu "!" có chữ nên dùng `primary`.
  - Font: Be Vietnam Pro (`fonts.*`). Figma ghi Nunito ExtraBold → `fonts.extraBold`; Nunito Bold → `fonts.bold`. Cỡ giữ nguyên.
- **Line-height:** Figma để "normal" ở nhiều chữ. App đặt lineHeight rõ, ≥ 1.4 × cỡ (quy tắc `theme.ts`), trừ chỗ Figma có style riêng (bảng typography). Không cố định chiều cao quanh chữ.
- **Vùng chạm:** phần tử bấm được nhỏ hơn 48 (nút back 34, nút ‹ › 24, chip 23) giữ kích thước nhìn theo Figma và mở rộng vùng chạm bằng `hitSlop` tới `minTouchSize 48`.
- **Bóng:** dùng `shadows.*` trong theme (giá trị đã khớp Figma): `paper` = PC / Paper Card, `stackedPaper` = PC / Stacked Paper Card, `float` = PC / Paper Float, `tactilePrimary` = PC / Tactile Button Orange, `tactileSecondary` = PC / Tactile Button Blue.
- **Icon:** Material Symbols Outlined trong `Icon.tsx`; thêm path khi cần, không thêm bộ icon khác.

## Token
### Màu: map Figma → theme
| Figma | Dùng ở | Token theme |
|---|---|---|
| `#FAF4EA` | nền màn | `background` |
| `#FFFFFF` | thẻ, sheet, dock | `card` |
| `#1F2A44`, `#1D2B44` | chữ chính | `text` |
| `#5B667A`, `#526075` | chữ phụ | `textMuted` |
| `#B54F11`, `#C1570D` (chữ) | chữ cam, liên kết | `primary` |
| `#DF6A1F`, `#DF6E1D` (nền có chữ) | nút chính, tab chọn, checkbox | `primary` (FK-16) |
| `#DF6A1F` (trang trí) | chấm, vạch, vòng, fill slider | `accent` |
| `#FCECE0` | nền cam nhạt (tab chọn dock, badge, ô icon) | `accentSurface` (#FDECD8, lệch nhẹ) → đề xuất token mới `accentSoft #FCECE0` |
| `#DCE8F6` | nút phụ xanh, FAB thường | `secondarySurface` (#DCE8F4, lệch nhẹ; dùng token) |
| `#214B7A` | chữ trên nền xanh | đề xuất `secondaryText #214B7A` |
| `#ECF3FB` | cuống phiếu, ô thông tin | `infoSurface` |
| `#1D4E89` | vạch/tiêu đề Notice info | `info` |
| `#2B7A4B`, `#2E7D47` | chữ/nền xanh lá (đã chốt, ngày chọn) | đề xuất `successStrong #2B7A4B` (gần `success #266838`; dùng `success` nếu muốn bớt token) |
| `#E8F5EC` | nền xanh lá nhạt | đề xuất `successSoft #E8F5EC` (`successSurface #E2F2E6` dùng cho StatusPill CL02) |
| `#9AD0AC`, `#94CAA6` | viền xanh lá | đề xuất `successBorder #9AD0AC` |
| `#3D9A5F` | bước đã xong, gạch ngày chọn | đề xuất `successAccent #3D9A5F` (trang trí) |
| `#B42318` | lỗi | `danger` |
| `#E6B5A8` | viền nút danger-outline | đề xuất `dangerBorder #E6B5A8` |
| `#E5D8C5`, `#E6DAC8`, `#E2D5C2` | viền thẻ/dock | đề xuất `cardBorder #E5D8C5` |
| `#E7DBCC` | viền ô nhập form, chip | `divider` |
| `#EAE0D2` | vạch ngăn trong thẻ, viền ô trung tính | đề xuất `rule #EAE0D2` |
| `#DFD3C2` | vạch của SectionHeader | đề xuất `ruleStrong #DFD3C2` |
| `#FBF7F0` | nền ô nhập, nút trung tính, ô tuần | đề xuất `field #FBF7F0` |
| `#FFFBF2` | thẻ ghi chú giấy | đề xuất `paperNote #FFFBF2` |
| `#E6D9C3` | viền thẻ ghi chú giấy | đề xuất `paperNoteBorder #E6D9C3` |
| `#F3E7D5`, `#F3E8D6` | thanh thương hiệu, hero, AuthHeader | đề xuất `brandBar #F3E8D6` |
| `#F2C6A2` | viền cam (thẻ ưu tiên, chip chọn, Notice warn) | đề xuất `accentBorder #F2C6A2` |
| `#FFF9F2` | nền trong Notice warn | đề xuất `warnSoft #FFF9F2` |
| `#E3EEF9` | nền trong Notice info | đề xuất `infoSoft #E3EEF9` |
| `#C4D8EE` | viền Notice info | đề xuất `infoBorder #C4D8EE` |
| `#8C95A6`, `#8D96A8` | chữ mờ (giờ, nhãn mốc) | đề xuất `textFaint #8C95A6` — **kiểm tra tương phản**: trên nền trắng ≈ 3.0:1, chỉ dùng cho chữ ≥ 14 đậm hoặc thông tin lặp lại; chữ nhỏ mang nghĩa dùng `textMuted` |

Các token đề xuất cần thêm vào `theme.ts` và bảng tương phản `02-nen-thiet-ke.md`; agent ghi vào mục "Câu hỏi cho Manager" nếu muốn gộp bớt.

### Bo góc (Figma)
Dùng nhiều: 5, 6, 7, 9, 10, 11, 12, 13, 14, 16, 18, 20, 22, 24, 26, 99. Theme hiện có `sm 8, md 12, lg 18, full 999`. Đề xuất thêm: `xs 6`, `field 11`, `button 13`, `card 20`, `sheet 22`, `dock 24`, `hero 26`; còn lại làm tròn về token gần nhất ±1.

### Khoảng cách
Lề ngang màn 16. Gap thân màn 12–13 (đề xuất `spacing.section 13`). Gap trong thẻ 9–12. Các số lẻ (5, 7, 9, 11, 13, 15) lấy đúng Figma, không ép về thang 4/8.

## Typography v2
Style có tên trong Figma (`PC / ...`) và các cỡ dùng lặp lại trong frame. Cột "App" là style đề xuất cho `theme.typography` (Be Vietnam Pro).

| Vai trò | Figma | App (cỡ / line-height / font) | Dùng ở |
|---|---|---|---|
| display | PC / Display: Nunito ExtraBold 28/36, tracking −0.4 | 28 / 36 / extraBold, letterSpacing −0.4 | Tiêu đề `IllustratedHeader` ("Lớp học") |
| screenTitle | Nunito ExtraBold 22–24 ("normal") | 23 / 31 / extraBold (22 và 24 cũng dùng: GS04/GS06/PH06 22, PH01 24) | Tiêu đề màn cấp cao |
| authTitle | Nunito ExtraBold 22 | 22 / 30 / extraBold | AuthHeader |
| profileName | Nunito ExtraBold 20 / 18.5 | 20 / 27 / extraBold | PH07, GS02 |
| heading | PC / Heading: Nunito Bold 18/25, tracking −0.1 | 18 / 25 / bold, −0.1 | "TutorBridge", giờ trong phiếu |
| appBarTitle | Nunito ExtraBold 16.5 | 16.5 / 23 / extraBold | `TopAppBar`, `StepProgressHeader` |
| cardTitle | Nunito ExtraBold 14.5–16 | 15 / 21 / extraBold | tên gia sư, tiêu đề phiếu |
| bodyStrong | PC / Body Strong: SemiBold 14/20 | 14 / 20 / semiBold | CL01/CL02 |
| buttonLg | Nunito ExtraBold 13–14 | 13.5 / 19 / extraBold | nút chính, sticky |
| label | PC / Label: SemiBold 13/18 | 13 / 18 / semiBold | tab thường của FolderTabs |
| rowTitle | Bold 12.5 | 12.5 / 17.5 / bold | dòng danh sách, InboxRow |
| field | SemiBold/Regular 12.5 | 12.5 / 17.5 | giá trị ô nhập |
| caption | PC / Caption: Medium 12/17 | 12 / 17 / medium | phụ đề IllustratedHeader |
| buttonSm | Nunito ExtraBold 11.5–12 | 11.5 / 16 / extraBold | nút `sm`, nút trong thẻ |
| micro | PC / Micro: SemiBold 11/15 | 11 / 15 / semiBold | StudentChip, eyebrow, StatusPill |
| sectionLabel | Bold 10.5 (chữ HOA) | 10.5 / 15 / bold | `SectionHeader` |
| meta | Regular/Medium 10.5 | 10.5 / 15 | dòng phụ trong thẻ |
| badge | Bold 9.5–10 | 9.5 / 13.5 / bold | badge, tag, nhãn SpecRow |
| dockLabel | Medium/Bold 9.5 | 9.5 / 13 / medium (chọn: bold) | nhãn dock |
| numeral | PC / Numeral: Nunito ExtraBold 20/26, tracking −0.2 | 20 / 26 / extraBold, tabular-nums | số giữa ProgressRing lớn, số lịch giấy |

Ghi chú: theme hiện có `title 28/36`, `heading 18/26`, `body 14/21`, `label 13/19`, `caption 12/17`, `badge 11/16`. Báo cáo lệch nói chữ app to hơn Figma 15–20%: dùng bảng trên, không phóng to.

---

## Khung và điều hướng

### NavigationBar (dock giấy nổi)
- **Nguồn:** component `SIG / FloatingPaperDock` `87:222`; bản dùng trong màn: PH01 `139:1143`, GS01 `166:2576`, CL02 `166:1950`. Ảnh: `img/NavigationBar-phu-huynh.png`, `img/NavigationBar-gia-su.png`.
- **File:** sửa `mobile/src/shared/ui/NavigationBar.tsx`.
- **Props:** `role: "parent" | "tutor"`, `active: "home" | "search" | "offers" | "classes" | "inbox" | "account"`, `onNavigate(key)`, `unread?: { inbox?: number }`.
- **Mục theo vai (thứ tự trái → phải):**
  - Phụ huynh: "Tổng quan" (home), "Tìm gia sư" (search), **"Lớp học"** (classes, nút tròn giữa), "Thông báo" (inbox), "Tài khoản" (account).
  - Gia sư: "Tổng quan", "Đề nghị" (offers), **"Lớp học"**, "Thông báo", "Tài khoản".
- **Bọc ngoài (DockWrap):** cột căn giữa, padding `4 12 10`, nền trong suốt trên `background`; cộng thêm `insets.bottom` của safe area.
- **Khung dock:** 336 × 74 (gồm 14 phía trên cho nút giữa nhô lên). Thanh: cao 60 (component gốc 62), top 14, nền `card`, viền 1 `#E2D5C2` (`cardBorder`), bo 24, padding 6×8, gap 2, bóng `shadows.float`. Thanh co giãn theo màn: `width: "100%"`, tối đa 336 trên 360; màn rộng hơn thì giữ 336 căn giữa (*đề xuất*).
- **Tab thường** (4 tab cạnh): flex 1, cột căn giữa, gap 2, padding `4 2`, bo 14; icon 21; nhãn 9.5 Medium `textMuted`, một dòng (`numberOfLines={1}`).
- **Tab chọn:** nền viên thuốc `#FCECE0` (`accentSoft`) bo 14 phủ cả tab; icon bản `_fill` màu `primary`; nhãn 9.5 **Bold** `primary`.
- **Ô giữa "Lớp học":** flex 1, cao 48. Vòng nền giấy 54 (svg tròn màu `background` + viền `#E2D5C2`, *ước lượng từ ảnh*) tại left 4, top −23; nút tròn 44 tại left 9, top −18, bo 99, icon 21; nhãn ở top 32, 9.5.
  - Chưa chọn: nút nền `secondarySurface`, bóng `tactileSecondary`, icon `#214B7A`; nhãn SemiBold `#214B7A`.
  - Chọn (đang ở nhánh Lớp học): nút nền **`primary`** (Figma `#DF6A1F`; nút có icon trắng nên theo FK-16 dùng `primary`), bóng `tactilePrimary`, icon trắng; nhãn Bold `primary`. Component gốc vẽ nút 46 top −19, vòng 56 top −24; dùng số của màn (44/54).
- **Chấm chưa đọc:** chấm 7 `accent` góc trên phải icon Thông báo (mô tả component: "có chấm cam báo chưa đọc"), kèm `accessibilityLabel` "Thông báo, N chưa đọc".
- **Trạng thái:** nhấn: tab giảm opacity 0.7 hoặc nền `#FCECE0` 60%; nút giữa nhấn dịch xuống 2 và bóng thu (`primaryPressed` khi chọn). Focus (bàn phím/web): viền 2 `primary` quanh tab, bo 14. `accessibilityRole="tab"`, `accessibilityState={{ selected }}`.
- **Không** hiện dock ở màn con (có `TopAppBar` + `StickyActionBar`), AUTH, CL06.

### BrandHeader
- **Nguồn:** PH01 `139:1067` (biên tập), PH06/CL02 `PC / TopBar / Brand` `77:170` (thanh), GS01 `166:2480` (gia sư), AUTH01 `166:2903` (khối auth). Ảnh `img/BrandHeader.png`.
- **Props:** `variant: "editorial" | "bar" | "auth"`, `right?: ReactNode` (StudentChip hoặc TutorChip), `eyebrow?`, `title?`, `subtitle?`, `tags?: {label, tone}[]`, `action?: ReactNode` (nút `sm`).
- **Hàng logo:** logo vòm 30×20 (`BrandMark`; gia sư 28×19) + gap 8 + "TutorBridge" Heading 18/25 Bold, tracking −0.1, `text`. Justify-between với `right`.
- **editorial** (màn cấp cao có dock): nền `background`, padding `14 16 4`, gap 10. Dưới hàng logo:
  - Khối chào (PH01/GS01): eyebrow 11 SemiBold `primary` (vd "Thứ 5, 19 Tháng 11 · Chào phụ huynh Minh Anh"), tiêu đề 24 (GS01 23) ExtraBold, hàng `Tag` gap 6.
  - Hoặc hàng tiêu đề (PH02/PH03/GS04/GS06): trái eyebrow (10.5–11 SemiBold `primary`) + tiêu đề 22–23 ExtraBold (gap 1–2); phải `action` (Button `sm`).
  - Hoặc tiêu đề + `FilterChips` (PH09, COM01), liên kết phải "Đánh dấu đã đọc" (11 Bold `primary`).
- **bar** (PH06, CL01, CL02): nền `brandBar #F3E7D5`, padding `12 16 10`, chỉ hàng logo + chip. Nối liền xuống `IllustratedHeader` cùng màu.
- **auth** (AUTH01–03): nền `#F3E8D6`, bo dưới 26, padding 18, gap 10; "TutorBridge" 17 ExtraBold; tiêu đề 22 ExtraBold + mô tả 11.5 Regular `textMuted` (gap 2).
- **Tag** (trong khối chào): padding 3×8, bo 7, 10.5 Bold; tone `success` (nền `#E8F5EC`, chữ `#2B7A4B`), `accent` (nền `#FCECE0`, chữ `primary`).
- Gia sư thay `StudentChip` bằng **TutorChip** (GS01 `166:2485`): nền `card`, viền `divider`, bo 999, padding `4 10 4 6`, gap 6, không bóng, không chevron; avatar 24 + tên/phụ 11/15 SemiBold (`text`/`textMuted`). Không bấm được (*theo frame*; nếu cần bấm thì hỏi Manager).

### StudentChip + sheet chọn con
- **Nguồn:** `StudentSwitcher` trong `PC / TopBar / Brand` (`I155:1329;77:177`), PH01 `139:1075`. Ảnh `img/StudentChip.png`. Thay `StudentSwitcher.tsx` dạng dải rộng.
- **Props:** `name`, `grade` (vd "Lớp 8"), `onPress`, `disabled?`.
- **Kích thước:** cao theo nội dung (≈ 42: 5 + 2×15 + 5 + viền), nền `card`, viền 1 `divider #E7DBCC`, bo 999, padding 5×10, gap 7, bóng `shadows.paper`. Icon người 16 (`person`, `textMuted`), cột tên 11/15 SemiBold `text` + lớp 11/15 SemiBold `textMuted`, chevron 14 (`expand_more`). `hitSlop` tới 48.
- **Chỉ đặt ở `BrandHeader`** của màn cấp cao phụ huynh (PH01, PH02, PH03, PH06, PH09, CL01, CL02, COM01). Màn đã gắn với một nhu cầu/lớp/buổi (PH04, PH05, PH07, PH08) dùng **pill học sinh chỉ đọc**: nền `card`, viền `#E5D8C5`, bo 99, padding 4×9, gap 5, chấm 6 xanh lá + tên 10–10.5 Bold (`166:1658`).
- **Trạng thái:** nhấn: nền `#F3ECE1`; focus: viền 2 `primary`; disabled (một con): ẩn chevron, không bấm.
- **Sheet chọn con:** *Figma v2 không có frame sheet.* Dùng bottom sheet hiện có (`ConfirmSheet.tsx`/modal) với token v2: nền `card`, bo trên 22, padding 16, tiêu đề "Chọn con" (*câu chữ chưa có trong Figma — hỏi Manager*), mỗi con một dòng `ListRow` (avatar/icon 34, tên 12.5 Bold, "Lớp N" 10.5 `textMuted`, dấu ✓ `primary` ở con đang chọn), cuối là `DashedAddCard` "+ Thêm hồ sơ con khác" (câu chữ của PH02). Đây là đề xuất, cần Manager duyệt trước khi dựng.

### TopAppBar
- **Nguồn:** `SubTopBar` PH08 `166:1650`, GS05 `166:2827`, AUTH06 `166:3004`, PH07 `158:1336`. Ảnh `img/TopAppBar.png`.
- **Props:** `title`, `subtitle?`, `onBack`, `right?: ReactNode` (badge/pill), `tone?: "default" | "hero"` (hero: nền `brandBar`).
- **Bố cục:** hàng justify-between, padding `14 16 10`, nền `background`. Trái gap 10: nút back 34×34 (nền `card`, viền `#E5D8C5`, bo 11, icon `chevron_left` 16 `text`, `hitSlop` 7) + cột tiêu đề (gap 1).
- **Tiêu đề:** 16.5 ExtraBold `text`; phụ đề 10.5 Medium `textMuted`. **Không vỡ dòng:** cột tiêu đề `flex: 1, minWidth: 0`, mỗi dòng `numberOfLines={1}` + `ellipsizeMode="tail"`; phần `right` `flexShrink: 0`. Báo cáo lệch: tiêu đề từng vỡ 3 dòng (CL05) — đây là sửa bắt buộc.
- **right:** badge (nền `#FCECE0`, padding 4×8, bo 99, 10 Bold `primary`, vd "Còn 42h", "Nháp", "Đã duyệt") hoặc pill học sinh.
- **Trạng thái nút back:** nhấn: nền `#F3ECE1`; focus: viền 2 `primary`. `accessibilityLabel="Quay lại"`.

### StepProgressHeader
- **Nguồn:** PH04 `146:1083`, PH05 `151:1083`. Ảnh `img/StepProgressHeader.png`.
- **Props:** `title`, `stepLabel` (vd "Bước 1/2 · Điền thông tin"), `current: number`, `total: number`, `onBack`, `right?`.
- **Bố cục:** `TopAppBar` (padding `14 16 8`, gap 8 với thanh bước) + thanh bước: hàng gap 6, mỗi đoạn flex 1, cao 3.5, bo 2. Màu: đoạn đã xong `#3D9A5F` (`successAccent`), đoạn hiện tại `accent`, đoạn sau `#E6DAC8`.
- Thanh bước là trang trí; chữ "Bước 1/2" mang nghĩa. `accessibilityRole="progressbar"` với `accessibilityValue={{ min: 1, max: total, now: current }}`.

### IllustratedHeader
- **Nguồn:** CL02 `166:1860` (PaperClock `77:47`), CL01 `166:2073` (MathStack `77:64`). Ảnh `img/IllustratedHeader.png`; svg `img/svg/IllustratedHeader-PaperClock.svg`, `img/svg/IllustratedHeader-MathStack.svg`, `img/svg/IllustratedHeader-wave.svg`.
- **Props:** `title`, `subtitle?`, `illustration: "paperClock" | "mathStack"`.
- **Kích thước:** cao 140, rộng 100%, nền `brandBar #F3E7D5`, `overflow: hidden`. Đặt ngay dưới `BrandHeader variant="bar"`.
- **Bên trong (tọa độ tuyệt đối theo frame 360):** tiêu đề Display 28/36 ExtraBold tracking −0.4 tại (16, 12); phụ đề Caption 12/17 Medium `textMuted` tại (16, 48), rộng 136 (xuống dòng được); minh họa 206×112 tại (148, 10); sóng giấy 360×26 tại y 115 (màu `background`, tạo mép giấy nối với thân).
- Trên màn rộng hơn 360: minh họa neo phải 6, sóng kéo giãn ngang (*đề xuất*). Minh họa `accessible={false}`.

### FolderTabs
- **Nguồn:** `PC / FolderTabHeader` `105:854` (CL02, chọn "Lịch học"), CL01 `166:2081` (chọn "Tiến độ"). Ảnh `img/FolderTabs.png`, `img/FolderTabs-tien-do.png`; svg hình tai `img/svg/FolderTabs-shape.svg`, `img/svg/FolderTabs-shape-right.svg`, icon `img/svg/FolderTabs-icon-lich.svg`, `img/svg/FolderTabs-icon-tien-do.svg`.
- **Mô tả Figma:** "Tai bìa hồ sơ tối giản nối liền xuống trang nội dung bên dưới (chỉ dùng cho chuyển đổi Lịch học / Tiến độ…)".
- **Props:** `tabs: [{key, label, icon}]` (đúng 2), `value`, `onChange`, `children` (nội dung sheet).
- **Tai:** cao 48 (CL01: 46), rộng 100% (328). Hình tai là svg: tai chọn nổi trắng nối liền sheet, tai còn lại chìm nền `#F3ECE1` (*màu tai chìm ước lượng từ ảnh*). Nhãn: tab chọn icon 15 + gap 6 + 14/20 SemiBold `primary` (Figma `#C1570D`); tab thường 13/18 SemiBold `textMuted` (CL01 không icon). Vị trí nhãn: tab trái x 36 (có icon) hoặc 50, tab phải x 212–220, y 12–13.
- **Sheet nội dung:** nền `card`, viền trái/phải 1–1.2 và đáy 1.2–1.4 `divider #E7DBCC`, không viền trên (liền tai), bo dưới 20–22, bóng `stackedPaper` (CL02) hoặc `paper` (CL01).
- **Trạng thái:** `accessibilityRole="tablist"`/`"tab"`; tab thường nhấn: chữ `text`; focus: viền 2 `primary` quanh nhãn.

## Lịch và chọn giờ

### DayChipRow
- **Nguồn:** PH03 `142:1217` (xs), PH04 `146:1176` (md chọn), PH08 `166:1698` (md + khả dụng), PH06 `155:1382` (xs chỉ đọc). Ảnh `img/DayChipRow.png`.
- **Props:** `days: { key: "T2".."CN", state: "selected" | "available" | "idle" | "disabled" }[]`, `size: "xs" | "md"`, `onToggle?` (không có → chỉ đọc), `readOnlyTone?: "card" | "muted"`.
- **Kích thước:**
  - `md`: tròn 34, hàng `justify-between` (7 chip trên 296–300), chữ 10.5–11 Bold.
  - `xs`: tròn 23, gap 4, chữ 9 Bold.
- **Màu theo trạng thái:**
  - selected: nền + viền `#2B7A4B`, chữ trắng.
  - available (PH08: ngày gia sư rảnh, chưa chọn): nền `#E8F5EC`, viền 1.3 `#9AD0AC`, chữ `#2B7A4B`.
  - idle (chọn được): nền `#FBF7F0`, viền 1 `#EAE0D2` (PH07 `#DDD2C2`), chữ `#8C95A6`.
  - idle trên cuống xanh (xs, PH03): nền `card`, viền `#D6E2EE`, chữ `#7F8A9E`; trên cuống phiếu PH05: viền `#D8CEBE`.
  - chỉ đọc kiểu muted (PH06): nền `#F2ECE1`, không viền, chữ `#8C95A6`.
  - disabled: như idle, opacity 0.5 (*đề xuất*).
- **Nhấn/focus:** nhấn scale 0.96; focus viền 2 `primary` ngoài vòng. Chữ ngày không phải là cách duy nhất báo trạng thái: `accessibilityLabel` "Thứ 2, đã chọn".

### WeekStrip (lịch tuần CL02)
- **Nguồn:** `166:1880`. 7 cột flex 1 gap 4; nhãn thứ 10 SemiBold (có buổi `#2B7A4B`, thường `#8D96A8`) trên số ngày.
- Ngày có buổi: vòng 28, nền `#E8F5EC`, viền 1.2 `#94CAA6`, số 13 ExtraBold `#2B7A4B`. Ngày thường: số 13 Bold `text`, không nền. Ngày chọn: "tờ lịch xé" cao 54, bo 11, viền 1.5 `accent`, bóng `paper`; dải đầu nền **`primary`** (có chữ) padding dọc 2.5, chữ thứ 9.5 Bold trắng; thân số 16 ExtraBold + gạch 14×2.5 bo 2 `#3D9A5F`.
- **WeekBar** trên dải: nút ‹ › 24 (nền `#F4EFE6`, bo 8, 13 Bold), giữa "16 – 22 Thg 11" 13 ExtraBold + badge xanh lá "3 buổi".

### TimeSlotChip
- **Nguồn:** PH04 `146:1194` (có ×), PH08 `166:1714` (đã chọn), GS04 `166:2753` (đã bật), PH05 `151:1141` và PH07 `158:1396` (tag chỉ đọc). Ảnh `img/TimeSlotChip.png`.
- **Props:** `label` (vd "18:00 – 21:00"), `variant: "removable" | "selected" | "tag"`, `onRemove?`, `onPress?`, `stretch?` (flex 1).
- **removable:** nền `#E8F5EC`, viền 1 `#9AD0AC`, bo 8, padding 4×9, gap 5, chữ 11 Bold `#2B7A4B` + "×" cùng màu (nút xóa `hitSlop` tới 48, `accessibilityLabel` "Xóa khung 18:00 – 21:00").
- **selected:** như trên, bo 8–9, padding dọc 5–6, căn giữa, `stretch` flex 1 (gap 6–7 giữa các chip), chữ 10–10.5 Bold, tiền tố "✓ " (PH08) hoặc hậu tố " ✓" (GS04) — chép đúng câu chữ màn.
- **tag:** nền `#E8F5EC`, không viền, bo 6–7, padding 3×7 (PH05) hoặc dọc 4 flex 1 (PH07), 9.5 Bold `#2B7A4B`.
- Chưa bật (GS04 nếu có): nền `#FBF7F0`, viền `#EAE0D2`, chữ `#8C95A6` (*đề xuất theo DayChip idle; frame chỉ vẽ trạng thái bật*).

### Stepper
- **Nguồn:** PH04 `146:1135`. Ảnh `img/Stepper.png`.
- **Props:** `value`, `min`, `max`, `onChange`, `label` (vd "2 buổi/tuần"), `hint?` (vd "8 buổi / chu kỳ").
- **Khung:** nền `#FBF7F0`, viền `#EAE0D2`, bo 10, padding 7×8, hàng justify-between, flex 1.
- **Nút −/+:** 24×24, nền `card`, viền `#EAE0D2`, bo 7; "−" 13 Bold `text`, "+" 13 Bold `primary`. `hitSlop` 12. Disabled khi chạm min/max: chữ `#8C95A6`, nền `#FBF7F0`.
- **Giữa:** giá trị 11.5 ExtraBold `text`, gợi ý 9 Medium `#2B7A4B`, căn giữa. `accessibilityRole="adjustable"` với `accessibilityActions` increment/decrement.

### BudgetSlider
- **Nguồn:** PH04 `146:1155`. Ảnh `img/BudgetSlider.png`.
- **Props:** `value`, `min`, `max`, `step`, `onChange`, `unitLabel` (vd "/ buổi 90p"), `aside?` (vd "≈ 267k / 60p"), `ticks: { label, emphasized? }[]`.
- **Hàng giá trị:** justify-between, căn đáy: "400.000 ₫" 18 ExtraBold `primary` + gap 4 + đơn vị 10.5 Medium `textMuted`; phải `aside` 10.5 Bold `#2B7A4B`.
- **Thanh:** cao 18; ray cao 5 bo 3 nền `#EDE5D8` ở y 6.5; phần đã kéo cùng kích thước nền `accent`; núm tròn 18 (svg: nền trắng, viền `accent` ≈ 2.5, bóng nhẹ — *chi tiết núm ước lượng từ ảnh*). Vùng chạm núm 48.
- **Nhãn mốc:** hàng justify-between 9.5: mốc thường Medium `#8C95A6`, mốc nhấn Bold `primary` (vd "400k (Phổ biến)").
- Gap thẻ 8. `accessibilityRole="adjustable"`, đọc giá trị bằng chữ "400 nghìn đồng mỗi buổi".

## Thẻ và khối nội dung

### TicketCard (phiếu đục lỗ)
- **Nguồn:** `SIG / SessionTicketCard` `87:18` (PH01); biến thể cuống: RequestTicket PH03 `142:1115`, ConfirmationTicket PH05 `151:1099`, OfferTicket PH08 `166:1662`, PendingOfferTicket PH09 `166:1769`, TutorOfferTicket GS01 `166:2504`, OfferDetailTicket GS05 `166:2838`. Ảnh `img/TicketCard.png`.
- **Mô tả Figma:** "Phiếu buổi học đục lỗ 2 phần: đầu phiếu xanh giấy ghi giờ & trạng thái, rãnh xé đục lỗ 2 bên, thân phiếu trắng ghi thông tin buổi & CTA."
- **Props:** `tone: "info" | "accent"` (cuống `#ECF3FB` hay `#FCECE0`), `stub: ReactNode`, `body: ReactNode`, `emphasized?` (viền cam).
- **Khung:** rộng 100% (328), nền `card`, viền 1 `#E6DAC8`/`#E5D8C5`, bo 20, `overflow: hidden`. Bóng: `stackedPaper` cho phiếu buổi học (PH01), `paper` cho các phiếu khác. `emphasized` (phiếu cam PH09/GS01/GS05): viền 1.2 `#F2C6A2`.
- **Cuống (stub):** nền theo tone, padding 13–14 × 14–16, gap 8–10.
- **Đường đục lỗ:** cao 16 (PH03: 14), nền `card`; nửa trên (8) màu cuống để liền khối; nét đứt ngang từ x 16 đến 312 ở y 8 (svg; nét ≈ 1.4, màu `#D8CBB8` *ước lượng từ ảnh*); hai khía tròn 16 (PH03: 14) màu `background` ở x −8 và x 320 (nửa khía lọt ra ngoài, cắt bởi `overflow`).
- **Thân:** nền `card`, padding `6–8 14–16 13–14`, gap 9–12.
- **Phiếu buổi học (PH01) — nội dung cuống:** hàng gap 13: lịch giấy mini 46×50 (nền `card`, viền `#DDD3C4`, bo 11; dải đầu nền `primary` padding dọc 2, "THỨ 5" 9 Bold trắng; số 20 ExtraBold) + cột gap 6: hàng giờ "18:00 – 19:30" 18 ExtraBold + `StatusPill` "Đã chốt"; hàng chip "Buổi 1/8" (nền `#DCE8F6`, bo 6, padding 2×7, 11 Bold `#214B7A`) + "90 phút · Giờ VN" 11 Medium `textMuted`. Thân: avatar 38 + tiêu đề 14 Bold + phụ 12 Regular; nút phụ xanh full "Xem chi tiết buổi học ›" (padding 10×14, bo 12, 13 Bold + "›" 15 `#214B7A`, bóng `tactileSecondary`).
- **Trạng thái:** cả phiếu bấm được (mở chi tiết) thì nhấn: opacity 0.92; focus: viền 2 `primary` bo 20.

### MiniPaperCal (lịch giấy mini)
- **Nguồn:** PH01 `118:741` (46×50), CL02 `166:1940` và GS01 `166:2551` (38×40).
- **Props:** `weekday` ("THỨ 5"), `day` ("19"), `size: "md" | "sm"`, `tone?: "accent" | "info"`.
- md: 46×50, bo 11, dải 9 Bold, số 20 ExtraBold. sm: 38×40, bo 9, dải padding 1.5 chữ 7.5 Bold, số 14 ExtraBold. Viền `#DDD3C4`, nền `card`. Dải: `primary` (Figma `#DF6A1F`) hoặc `#214B7A` (buổi sau GS01).

### BentoStat (dải chỉ số)
- **Nguồn:** `PC / UnifiedMetricStrip` `105:836` (PH01), GS01 `166:2523`. Ảnh `img/BentoStat.png`.
- **Mô tả Figma:** "Dải chỉ số liền mạch 2 cột chia bởi đường kẻ giấy mảnh — thay thế 2 hộp rời."
- **Props:** `items: [StatItem, StatItem]`, `StatItem = { ring: ProgressRingProps, label, value, caption, valueTone?, captionTone? }`, `onPressItem?`.
- **Khung:** cao 80 (tối thiểu; để co giãn theo chữ), nền `card`, viền `#E6DAC8`, bo 20, padding 13×14, gap 12, bóng `paper`. Vạch giữa 1×52 `#EAE0D2`.
- **Mỗi cột:** flex 1, hàng gap 10: `ProgressRing` 42 + cột gap 2: nhãn 10.5 SemiBold `textMuted`; giá trị 13.5 ExtraBold (`text` hoặc `primary`); chú thích 10 Regular `#8D96A8` hoặc 10 Bold `primary` (vd "Chưa giữ chỗ →").

### ProgressRing
- **Nguồn:** `PC / ProgressRing` `77:194` (84, dùng 76 ở CL01); vòng nhỏ 40–44 trong PH01, PH02, PH09, GS01, AUTH02. Ảnh `img/ProgressRing.png`.
- **Props:** `size: 40 | 42 | 44 | 76`, `progress: 0..1`, `label` (vd "3/8", "42h", "✓", "01"), `tone: "success" | "accent"`.
- **Vẽ:** `react-native-svg` hai vòng tròn: ray màu `#EDE5D8`, cung tiến độ `#3D9A5F`/`#2B7A4B` (success) hoặc `accent` (accent), đầu tròn, bắt đầu từ 12 giờ, chiều kim đồng hồ. Độ dày nét ≈ 4 ở cỡ 40–44 và ≈ 7 ở cỡ 76 (*ước lượng từ ảnh*).
- **Chữ giữa:** cỡ 40–44: 10.5–12 ExtraBold (`#2B7A4B` hoặc `primary`); cỡ 76: Numeral 20/26 ExtraBold `text`, tracking −0.2.
- Cung là trang trí; giá trị đọc bằng `accessibilityLabel` ("Đã học 3 trên 8 buổi").

### WashiNoteCard
- **Nguồn:** `SIG / WashiNoteCard` `87:149` (CL01), PH07 `158:1407`. Ảnh `img/WashiNoteCard.png`. Đã có `WashiNoteCard.tsx`: chỉnh theo số dưới.
- **Mô tả Figma:** "Tờ giấy ghi chú nhận xét của gia sư có băng dính washi tape bán trong suốt và dòng kẻ sổ tay mờ."
- **Props:** `title`, `meta?`, `quote`, `footer?` (chữ ký + tag) hoặc `tags?: string[]`.
- **Khung:** bọc ngoài có 8 phía trên cho băng dính (PH07: 7). Thẻ: nền `#FFFBF2`, viền `#E6D9C3`, bo 18, padding `18 16 13` (PH07 `17 15 13`), gap 9–10, bóng `paper`.
- **Băng washi:** 68×16 (PH07 64×14) căn giữa ngang, top 0 (svg bán trong suốt, màu cam nhạt *ước lượng từ ảnh*), `accessible={false}`.
- **Đầu:** icon 14 + tiêu đề 12–12.5 Bold `primary`; phải meta 10–11 Medium `textMuted`.
- **Trích dẫn dòng kẻ:** 12.5/21 (CL01) hoặc 12/20 (PH07) Regular `text`; kẻ ngang 1px `#EFE5D2` ở đáy mỗi dòng (cách nhau đúng line-height). Dựng bằng `View` nền có các vạch tuyệt đối theo số dòng (`onTextLayout`).
- **Chân:** chữ ký avatar 22 + "Cô Nguyễn Thu Hà" 11.5 SemiBold `textMuted`; tag xanh lá "Tiến bộ tốt" (padding 2.5×8, 10.5 Bold). Hoặc hàng tag nền `#F4EBDC`, bo 6, padding 2.5×7, 9.5 SemiBold.

### PaperNote (ghi chú giấy không băng dính)
- **Nguồn:** PH08 `166:1724`, GS05 `166:2895`, GS08 `209:630`, CL06 `210:1171`.
- Nền `#FFFBF2`, viền `#E6D9C3`, bo 16, padding 11–12 × 13–14, gap 5–6; nội dung 11.5 Regular `text`; dòng nguồn 10 Medium `textMuted` (hoặc gợi ý 9.5 Medium `#8C95A6`).

### DashedAddCard
- **Nguồn:** PH02 `166:3103` (lớn), PH04 `146:1202` và GS04 `166:2764` (nhỏ). Ảnh `img/DashedAddCard.png`.
- **Props:** `label` (vd "+ Thêm hồ sơ con khác"), `size: "lg" | "sm"`, `onPress`.
- **lg:** nền `#FFF9F1`, viền 1.2 **nét đứt** `accent`, bo 14, padding dọc 12, căn giữa, chữ 12.5 ExtraBold `primary`.
- **sm:** nền `#FBF7F0`, viền 1 nét đứt `#E5D8C5`, bo 9, padding dọc 6, chữ 11 Bold `primary`.
- **Trạng thái:** nhấn: nền `#FCECE0`; focus: viền liền 2 `primary`; disabled: chữ `#8C95A6`, viền `#EAE0D2`.
- RN: `borderStyle: "dashed"` chỉ hiện đúng khi `borderRadius` + `borderWidth` ≥ 1; kiểm trên Android.

### IconTileRow (dòng có ô icon) và các sheet danh sách
- **Nguồn:** InboxRow PH01 `139:1104`, COM01 `166:2269`; ListRow cài đặt PH02 `166:3109`; dòng thiết bị AUTH06 `166:3036`. Ảnh `img/IconTileRow.png`.
- **Props:** `icon`, `tileTone: "accent" | "success" | "info" | "neutral"`, `title`, `subtitle?`, `meta?` (giờ), `unread?`, `trailing?` (badge, liên kết, chevron), `onPress?`.
- **Sheet chứa:** nền `card`, viền `#E5D8C5`, bo 18 (cài đặt 16), padding 4–6 × 13–14, bóng `paper` (cài đặt: không bóng). Vạch 1px `#EAE0D2` giữa dòng.
- **Dòng:** hàng gap 10, padding dọc 10–11. Ô icon 34–36 bo 9–10, icon 16–19; nền ô: accent `#FCECE0`, success `#E8F5EC`, info `#ECF3FB`, neutral `#F0EAE0`/`#FBF7F0`.
- **Chữ:** tiêu đề 12.5 Bold `text` (đã đọc: Medium `textMuted`); dòng phụ 10–10.5 Regular `textMuted`; giờ 10 Medium `#8C95A6` căn phải; chấm chưa đọc 7 `accent` cạnh tiêu đề.
- **ListRow đơn giản (cài đặt):** không ô icon, padding dọc 11, nhãn 12 SemiBold `text`, chevron "›" 14 Bold `#8C95A6`.
- **Trạng thái:** nhấn: nền dòng `#FBF7F0`; focus: viền 2 `primary` trong dòng. Chưa đọc phải có chữ hoặc nhãn trợ năng, không chỉ chấm.

### MaterialRow (dòng có huy hiệu trạng thái tròn — Lát 2)
- **Nguồn:** GS06 `206:607`, GS07 `207:728`, GS08 `209:642`, GS09 `209:940`, GS10 `225:545`, CL06 `210:1179`.
- **Sheet:** như trên (bo 18, padding 4×14). Dòng gap 10, padding dọc 11.
- **Huy hiệu tròn 24:** ký hiệu 11 ExtraBold. Tông: success (nền `#2B7A4B`, "✓" trắng), attention (nền `primary`, "!" trắng), number (nền `#FCECE0`, số `primary`), neutral (nền `#FBF7F0`, viền `#EAE0D2`, chữ `#8C95A6`, "…"/"–"/trống), danger (nền `danger`, "×" trắng).
- **Chữ:** tên 12.5 Bold `text` (không chọn được: `textMuted`); mô tả 10.5 Regular `textMuted` (theo trạng thái: `primary`, `danger`, `#8C95A6`); nhãn phải 11 Bold cùng tông (vd "Xem lại ›", "Sẵn sàng", "Lỗi ›", "15′").

### SectionHeader
- **Nguồn:** PH01 `139:1092`, PH02 `166:3080`. Ảnh `img/SectionHeader.png`. Sửa `SectionHeader.tsx`.
- **Props:** `label` (chữ HOA), `number?` (vd "01"), `right?: { kind: "link" | "badge" | "note", text, tone? }`, `onPressRight?`.
- **Bố cục:** hàng gap 7–8: (số) + nhãn 10.5–11 Bold `text` + vạch flex 1 cao 1 `#DFD3C2` + phải.
- **Số (`NumberedSectionHeader`):** ô nền `#FCECE0`, bo 5, padding 1.5×5, 9.5 ExtraBold `primary`.
- **Phải:** link 10–11 Bold `primary` (hoặc `#214B7A`); badge nền `#FCECE0`/`#E8F5EC`, padding 2×7, bo 99, 9.5–10 Bold `primary`/`#2B7A4B`; note 10 Bold/SemiBold `textMuted`.
- `accessibilityRole="header"`.

### SpecRow (3 cột thông số)
- **Nguồn:** PH03 `142:1123`, PH05 `151:1110`, PH07 `158:1360`, PH08 `166:1676`, GS05 `166:2849`.
- Nền `card`, viền `#D5E3F2`/`#D8E5F2` (trên cuống xanh), `#F3D3B8` (cuống cam), `#E5D8C5` (trên hero); bo 10–12; padding dọc 7–8. Ba cột flex 1 căn giữa gap 1, vạch dọc 1 × 22–24 `#EAE0D2`. Nhãn 9–9.5 Medium `#8C95A6`; giá trị 11.5 ExtraBold (`text`, `primary` cho tiền, `#2B7A4B` cho giá tốt/khớp).

### StatusPill và Badge
- **StatusPill** (PH01 `118:749`, PH03 `142:1118`, CL02 `166:1922`): nền `card` (hoặc `successSurface`), viền 1 `#D4E5D9`/`#CBE3D2` (CL02 `#689F52`), bo 99, padding 2.5–4 × 8–9, gap 4–5, chấm 6 hoặc icon 12 + chữ 10–11 SemiBold/Bold `#2E7D47`/`#2B7A4B`/`success`.
- **Badge** (đếm/nhãn ngắn): padding 2×7–8, bo 99, 9.5–10 Bold. Tông: accent (`#FCECE0`/`primary`), success (`#E8F5EC`/`#2B7A4B`), info (`#ECF3FB`/`#214B7A`, bo 6), neutral (`#FBF7F0`/`textMuted`).

## Thông báo, nhập liệu, nút

### Notice (vạch trái)
- **Nguồn:** Notice info GS06 `206:667`, GS10 `225:572`; Notice warn GS07 `207:813`, GS09 `209:992`; biến thể chấm PH08 `166:1727`; biến thể gọn GS05 `166:2885`. Ảnh `img/Notice-info.png`, `img/Notice-warn.png`. Sửa `Notice.tsx`.
- **Props:** `tone: "info" | "warn" | "danger" | "success"`, `title?`, `body`, `variant: "stripe" | "inline"`.
- **stripe (mặc định):** hàng, nền `card`, viền 1.2, bo 18, `overflow: hidden`, bóng `paper`. Vạch trái rộng 5, cao theo khối (`alignSelf: stretch`). Phần trong: flex 1, padding 12×13, gap 7: hàng tiêu đề gap 6 (icon 16 + tiêu đề 12 ExtraBold), thân 11.5 Regular `text`.
  - info: viền `#C4D8EE`, vạch `info #1D4E89`, nền trong `#E3EEF9`, tiêu đề `info`, icon `info`.
  - warn: viền `#F2C6A2`, vạch `accent` (trang trí), nền trong `#FFF9F2`, tiêu đề `primary`, icon `warning` `primary`.
  - danger/success: *Figma không vẽ*; đề xuất cùng khuôn với `danger`/`dangerSurface`, `success`/`successSurface`.
- **inline (gọn, không tiêu đề):** hàng gap 8, padding 8–9 × 11, bo 12–13, viền 1.
  - info (GS05): nền `#ECF3FB`, viền `#CFDDEC`, icon 14, chữ 10.5 SemiBold `#214B7A`.
  - warn chấm (PH08): nền `#FCECE0`, viền `#F2C6A2`, chấm 8 `accent`, chữ 10.5 SemiBold `primary`.
- Tông phải có chữ/tiêu đề, không chỉ màu. `accessibilityRole="alert"` chỉ khi xuất hiện do hành động (lỗi gửi), còn lại `"text"`.

### TrustNote (ghi chú nhỏ có icon)
- **Nguồn:** PH05 `151:1184`, PH07 `158:1427`. Hàng gap 7–8, padding ngang 4, icon 13–14, chữ 10–10.5 Medium/Regular `textMuted`, xuống dòng được.

### TextField
- **Nguồn:** auth AUTH01 `166:2923`–`166:2935`, AUTH03 `166:2988`; form Lát 2 GS06 `206:939`, GS08 `209:633`, GS09 `209:931`; multiline PH04 `146:1111`, giấy PH08 `166:1724`. Ảnh `img/TextField.png`. Sửa `TextField.tsx`.
- **Props:** `label`, `value`, `onChangeText`, `hint?`, `error?`, `variant: "soft" | "form" | "paper"`, `multiline?`, `minHeight?`, `secureTextEntry?`, `maxLength?`.
- **soft** (Lát 1: auth, PH04): gap 4; nhãn 10.5 Bold `text`; ô nền `#FBF7F0`, viền 1 `#EAE0D2` (nhạt), bo 11 (PH04 textarea bo 10), padding 10×12 (textarea 9×11); giá trị 12.5 SemiBold `text` (textarea 12 Regular); gợi ý 9.5 Regular `textMuted`.
- **form** (Lát 2): gap 6; nhãn 11 SemiBold `textMuted`; ô nền `card`, viền 1 `divider #E7DBCC`, bo 12, padding 10×12; giá trị 12.5 Regular `text`; gợi ý 10.5 Regular (Figma `#6F7C8F` → `textMuted`); multiline `minHeight` 64–72.
- **paper** (lời nhắn PH08): xem PaperNote; gợi ý dưới chữ 9.5 Medium `#8C95A6`.
- **Trạng thái:**
  - nghỉ: viền nhạt như trên (báo cáo lệch: app đang để viền đậm — sửa).
  - focus: viền 1.3 cam (Figma `#DF6A1F`). Vì viền focus mang nghĩa, đề xuất dùng `primary` 1.3 thay `accent` (`accent` chỉ đạt 3.01:1). *Agent đề xuất — Manager xác nhận.*
  - lỗi: *Figma không vẽ*; đề xuất viền 1.3 `danger`, gợi ý đổi thành câu lỗi 10.5 SemiBold `danger` kèm icon `error` 12, `accessibilityLiveRegion="polite"`.
  - disabled: nền `#F3ECE1`, chữ `textMuted`, không viền focus.
  - placeholder: `#8C95A6`.
- Nhãn luôn hiện ở trên (không dùng placeholder thay nhãn). Ô mật khẩu có nút hiện/ẩn (icon 18) bên phải nếu màn hiện có đã có.

### Checkbox
- **Nguồn:** AUTH01 `166:2939` (16, bo 5), GS06 tải lên `206:950` (18, bo 5). Sửa `Checkbox.tsx`.
- Chọn: nền `#2B7A4B` (AUTH01) hoặc `primary` (GS06; Figma `#DF6A1F`), "✓" 10–11 Bold trắng. Chưa chọn: nền `card`, viền 1.3 `border #8B7A66` (*đề xuất, đạt 3:1*). Nhãn 10.5–11.5 Regular/Medium, gap 8–10, căn trên khi nhiều dòng. Vùng chạm cả hàng.

### Button
- **Nguồn:** nút chính PH04 `146:1211`, AUTH01 `166:2942`, CL01 `166:2111`; nút `sm` PH02 `166:3077`; nút phụ xanh PH01 `118:767`, AUTH02 `166:2976`; nút trung tính PH04 `146:1209`, GS05 `166:2899`; trắng viền CL02 `166:1931`; danger-outline AUTH06 `166:3055`. Ảnh `img/Button.png`. Sửa `Button.tsx`.
- **Props:** `variant: "primary" | "secondary" | "neutral" | "outline" | "dangerOutline"`, `size: "sm" | "md" | "lg"`, `label`, `trailingChevron?` ("›"), `icon?`, `fullWidth?`, `loading?`, `disabled?`.
- **Cỡ:**
  - `lg` (sticky, auth): padding 11–13 × 14–16, bo 13–14, chữ 13–14 ExtraBold, "›" 14–15 Bold.
  - `md` (trong thẻ): padding 9–10 × 12–14, bo 11–12, chữ 12–13 Bold/ExtraBold.
  - `sm` (đầu màn): padding 8×11, bo 11–12, chữ 11.5 ExtraBold.
  - Chiều cao chạm tối thiểu 48: nút `sm`/`md` thấp hơn thì thêm `hitSlop`.
- **Biến thể:**
  - primary: nền `primary`, chữ `onPrimary`, bóng `tactilePrimary`. Nhấn: nền `primaryPressed`, dịch xuống 2, bóng còn `0 1 0 #8F3F08`.
  - secondary: nền `secondarySurface #DCE8F6`, chữ `text` hoặc `#214B7A`, bóng `tactileSecondary`. Nhấn: nền `#C9DBEF` (*đề xuất*), dịch xuống 1.5.
  - neutral: nền `#FBF7F0`, viền 1.2 `#E5D8C5`, chữ `text` (hoặc `textMuted` cho hành động lùi: "Từ chối", "Hủy", "Rút đề nghị"), không bóng. Nhấn: nền `#F3ECE1`.
  - outline: nền `card`, viền 1 `#C8B8A4`, chữ 14/20 SemiBold `text`, bóng `tactileSecondary` (CL02).
  - dangerOutline: nền `card`, viền 1.2 `#E6B5A8`, chữ 12.5 Bold `danger` (Figma `#B8422B`).
- **disabled:** nền `#EAE0D2`, chữ `#8C95A6`, bỏ bóng (*đề xuất; Figma không vẽ*). **loading:** giữ kích thước, thay chữ bằng spinner `onPrimary` + `accessibilityState={{ busy: true }}`. **focus:** viền ngoài 2 `primary` cách 2.

### StickyActionBar
- **Nguồn:** PH04 `146:1204`, PH05 `151:1189`, PH07 `158:1432`, PH08 `166:1730`, GS05 `166:2898`, GS08 `209:584`. Ảnh `img/StickyActionBar.png`. Sửa `StickyActionBar.tsx`.
- **Props:** `summary?: { left: string, right?: string, rightTone?: "success" | "accent" }`, `price?: { value, unit, aside }` (PH07), `secondary?: ButtonProps`, `primary: ButtonProps`.
- **Khung:** nền `card`, viền 1 `#EAE0D2` (thực tế chỉ thấy viền trên), bo trên 22, padding `11 16 16` (+ `insets.bottom`), gap 9; bóng hướng lên `0 -4 14 rgba(31,41,69,0.06)` (Figma drop-shadow `#1F29450F`; *đề xuất thêm `shadows.sticky`*).
- **Dòng tóm tắt** (tùy chọn): hàng justify-between, 10.5: trái SemiBold/Medium `textMuted` (vd "8 buổi · 90 phút · Trần 400k/buổi"); phải Bold hoặc 11.5 ExtraBold `#2B7A4B` (tiền khớp) hoặc `primary`. Biến thể giá (PH07): trái "375.000 ₫" 18 ExtraBold `primary` + "/ buổi 90p" 10.5 Medium, phải 10.5 Bold `#2B7A4B`.
- **Hàng nút:** một hàng, gap 10. Nút phụ `neutral lg` **ôm nội dung** (padding ngang 14–16, Figma không đặt 1/3 cố định — trên frame 360 nút phụ rộng ≈ 85–150, nút chính `flex: 1` chiếm phần còn lại ≈ 2/3). Nút chính `primary lg` `flex: 1`. Không xếp chồng 2 hàng; nhãn mỗi nút `numberOfLines={1}`.
- Một nút: nút chính full width, padding dọc 12, bo 13, 13.5 ExtraBold.
- Không có dock khi có thanh này.

### FilterChips
- **Nguồn:** PH06 `155:1346`, PH09 `166:1756`, COM01 `166:2253`. Ảnh `img/FilterChips.png`.
- **Props:** `options: {key, label}[]`, `value`, `onChange`. Cuộn ngang nếu tràn (`ScrollView horizontal`, ẩn thanh cuộn).
- Chip: padding 4.5–5.5 × 10, bo 99, 10–10.5. Chọn: nền + viền `text #1F2A44`, chữ trắng Bold. Chưa chọn: nền `card`, viền `#E5D8C5`, chữ Medium `text` (PH06) hoặc `textMuted` (PH09, COM01). Gap 6. Chữ một dòng.
- Nhấn: nền `#F3ECE1` (chưa chọn); focus: viền 2 `primary`. `accessibilityRole="tab"` + `selected`.

### Segment (chọn một trong vài lựa chọn)
- **Nguồn:** thời lượng PH04 `146:1127`; tab lớp GS06 `212:511`. Ảnh `img/Segment.png`. Hợp nhất với `SegmentTabs.tsx`/`ChoiceGroup.tsx`.
- **Kiểu ô (PH04):** hàng gap 7, mỗi ô flex 1, padding dọc 8, bo 10, 12 ExtraBold. Chưa chọn: nền `#FBF7F0`, viền `#EAE0D2`, chữ `text`. Chọn: nền + viền `primary` (FK-16), chữ trắng, bóng `tactilePrimary`.
- **Kiểu viên thuốc (GS06 ClassTabs):** gap 8, ôm nội dung, padding 7×14, bo 99, 12 ExtraBold. Chưa chọn: nền `#FBF7F0`, viền `#EAE0D2`, chữ `textMuted`. Chọn: nền `primary`, chữ trắng.
- `accessibilityRole="radiogroup"`/`"radio"` (ô) hoặc `"tablist"` (viên thuốc).

### SuggestionChip (gợi ý chèn nhanh)
- **Nguồn:** PH04 `146:1113`. Padding 3×8, bo 99, 9.5 SemiBold, gap 5. Đã chọn: nền `#FCECE0`, viền `#F2C6A2`, chữ `primary`. Chưa: nền `#FBF7F0`, viền `#EAE0D2`, chữ `textMuted`. Nhãn có tiền tố "+ ".

### RolePicker (AUTH01)
- **Nguồn:** `166:2911`. Hai thẻ flex 1 gap 10, padding 10, bo 16, hàng gap 9, avatar 34. Chọn: nền `#FCECE0`, viền 1.5 `accent` (viền trang trí, có chữ "✓" và tên đổi màu), tên 12 ExtraBold `primary` + "✓", phụ 10 Medium `text`. Chưa: nền `card`, viền 1 `#E5D8C5`, tên `text`, phụ `textMuted`. `accessibilityRole="radio"`.

## Bảng tra node component
| Component | Node Figma chính | Ảnh |
|---|---|---|
| NavigationBar | `87:222`, `139:1143` (PH), `166:2576` (GS) | `img/NavigationBar-phu-huynh.png`, `img/NavigationBar-gia-su.png` |
| BrandHeader | `139:1067`, `77:170`, `166:2903` | `img/BrandHeader.png` |
| StudentChip | `139:1075` | `img/StudentChip.png` |
| TopAppBar | `166:1650` | `img/TopAppBar.png` |
| StepProgressHeader | `146:1083` | `img/StepProgressHeader.png` |
| IllustratedHeader | `166:1860`, `77:47`, `77:64` | `img/IllustratedHeader.png` |
| FolderTabs | `105:854`, `166:2081` | `img/FolderTabs.png`, `img/FolderTabs-tien-do.png` |
| DayChipRow | `146:1176`, `142:1217` | `img/DayChipRow.png` |
| TimeSlotChip | `146:1194`, `166:1714` | `img/TimeSlotChip.png` |
| Stepper | `146:1135` | `img/Stepper.png` |
| BudgetSlider | `146:1155` | `img/BudgetSlider.png` |
| TicketCard | `87:18` | `img/TicketCard.png` |
| BentoStat | `105:836` | `img/BentoStat.png` |
| ProgressRing | `77:194` | `img/ProgressRing.png` |
| WashiNoteCard | `87:149` | `img/WashiNoteCard.png` |
| DashedAddCard | `166:3103` | `img/DashedAddCard.png` |
| IconTileRow | `139:1103` | `img/IconTileRow.png` |
| SectionHeader | `139:1092` | `img/SectionHeader.png` |
| Notice | `206:667` (info), `207:813` (warn) | `img/Notice-info.png`, `img/Notice-warn.png` |
| TextField | `166:2923`, `206:939` | `img/TextField.png` |
| Button | `146:1211`, `118:767` | `img/Button.png` |
| StickyActionBar | `146:1204` | `img/StickyActionBar.png` |
| FilterChips | `155:1346` | `img/FilterChips.png` |
| Segment | `146:1127`, `212:511` | `img/Segment.png` |
