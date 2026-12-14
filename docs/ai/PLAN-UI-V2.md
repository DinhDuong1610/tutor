# Kế hoạch dựng lại giao diện mobile theo Figma v2 (FK-16)

Căn cứ:
- FK-16 trong [DECISIONS.md](DECISIONS.md).
- Báo cáo [report-2026-12-14-ui.md](acceptance/report-2026-12-14-ui.md).
- Đặc tả [docs/design/ui/v2/components.md](../design/ui/v2/components.md) và [screens.md](../design/ui/v2/screens.md).
- Ảnh Figma tham chiếu: `docs/ai/acceptance/ui-2026-12-14/<MÃ>-figma.png`.

**Điều kiện đạt:** PM chấm mọi tiêu chí ≥4/5 trên ảnh Expo web 390×844 đặt cạnh frame Figma. Test, lint và typecheck phải xanh.

**Giữ nguyên:** màu nút chính `#B04D0A` và font Be Vietnam Pro (#278, ADR-0009). Trong Figma, chỗ nào dùng Nunito thì dùng Be Vietnam Pro, cỡ và độ đậm theo `components.md`.

## Giai đoạn U1: component dùng chung (hai luồng song song)

| Luồng | Agent | Worktree, nhánh | Vùng file |
|---|---|---|---|
| U1a | Gemini (S6) | `tutor-wt/S6`, `feature/S6-mobile` | Sửa component **đã có** trong `mobile/src/shared/ui/`: `NavigationBar`, `TopAppBar`, `TextField`, `Notice`, `Button`, `StickyActionBar`, `StudentSwitcher` (thêm biến thể chip + sheet), `SegmentTabs`, `WashiNoteCard`, `VerificationLabel`, `theme.ts` (typography v2), `QueryScreen` (ẩn thanh cuộn trên web); `mobile/src/features/navigation/` (dock 5 mục có nút giữa "Lớp học", gia sư thêm tab Lớp học) |
| U1b | Codex (S6b) | `tutor-wt/S6b`, `feature/S6b-mobile-b` | **Chỉ tạo file mới** trong `mobile/src/shared/ui/`: `BrandHeader`, `ProgressRing`, `DayChipRow`, `TimeSlotChip`, `Stepper`, `BudgetSlider`, `StepProgressHeader`, `FolderTabs`, `IllustratedHeader`, `IconTileRow`, `BentoStat`, `DashedAddCard`, `TicketCard`. Mỗi file có test riêng `*.test.tsx`. Không sửa file đã có; cần token mới thì ghi câu hỏi (U1a giữ `theme.ts`) |

Mỗi component phải:
- có `accessibilityLabel`/role đúng;
- không truyền prop chỉ dành cho native lên DOM web (xem `svgAccessibility.ts`);
- có test cho các trạng thái.

S0 gộp cả hai luồng rồi chạy gate.

## Giai đoạn U2: dựng lại màn (hai luồng song song, chia theo thư mục feature)

| Luồng | Agent | Màn | Thư mục |
|---|---|---|---|
| U2a | Gemini (S6) | PH01, PH02, PH03, PH04, PH05, PH06, PH07, PH08, PH09, GS05, PH10, COM01–COM04, AUTH01–AUTH06 | `features/home`, `students`, `needs`, `matching`, `offers`, `progress`, `notifications`, `support`, `privacy`, `account` |
| U2b | Codex (S6b) | GS01, GS02, GS03, GS04, GS06, GS07, GS08, GS09, GS10, CL01, CL02, CL03, CL04, CL05, CL06 | `features/tutor-home`, `tutor-profile`, `tutor-evidence`, `tutor-calendar`, `materials`, `planning`, `classes`, `calendar`, `session-logs` |

Việc chung của cả hai luồng:
- Bỏ dải chọn con khỏi các màn đã gắn với một lớp, nhu cầu hoặc buổi; màn cấp cao dùng chip trong `BrandHeader`.
- Không lộ giá trị thô ra giao diện: mã môn, enum, id, chuỗi cấu hình. Mã thì đổi sang nhãn tiếng Việt, id thì ẩn.
- Lỗi nghiệp vụ như 409 phải có câu báo đúng nghĩa, không ghi "Kiểm tra kết nối".
- Mọi danh sách có trạng thái rỗng.

Việc riêng của U2b:
- Tìm nguyên nhân `GET /plan-versions/{id}` trả 409 cho GS-1 (GS09, GS10).
- Tìm vì sao lớp L1 không hiện ở GS01.

Nếu lỗi nằm ở backend thì ghi câu hỏi, S0 chuyển cho S2 hoặc S3.

## Giai đoạn U3: nghiệm thu
1. S0 gộp, chạy gate, seed dữ liệu demo đủ trạng thái: có nhu cầu đang mở để chụp PH06–PH08, có đề nghị đang chờ, có bản soạn đọc được.
2. PM chụp lại và chấm lại toàn bộ.
3. Màn còn dưới 4 điểm thì quay lại U2 với danh sách sai khác cụ thể.

## Web admin
Sửa môi trường chạy ở `:3001` (`TB_WEB_ORIGIN`), rồi PM chụp AD02–AD10. Đây là việc của S7, làm sau U2a vì Gemini chỉ chạy được một hội thoại mỗi lúc.
