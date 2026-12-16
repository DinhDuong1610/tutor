# M11-fix: sửa sau nghiệm thu CR-017

Báo cáo: `docs/ai/progress/cr017-acceptance.md`, ảnh `docs/ai/progress/cr017/`. Đối chiếu frame Figma và đặc tả CR-017 trong `docs/design/ui/v2/` (ảnh `img/cr017/`). Đạt khi mỗi màn ≥4/5 so với Figma.

Quyết định S0 (16/12):
- PH08 bỏ mục lời nhắn vì hợp đồng không có trường (hợp đồng đứng trên Figma). Phần còn lại làm theo Figma trong phạm vi dữ liệu hợp đồng có.
- `distanceKm` < 1 hiện "dưới 1 km (ước lượng)"; còn lại giữ "khoảng N km (ước lượng)".

## S6 (mobile)
- **PH04:** mục tiêu, phong cách dạy dùng chip chọn nhiều như Figma, không dùng thẻ checkbox lớn; địa điểm thành hai ô Tỉnh/Thành rồi Xã/Phường (`listAdminDivisions` với `provinceCode`); segment hình thức không xuống dòng.
- **PH07:** dòng dưới tên là hình thức của **nhu cầu** (K2); hero có SpecRow như Figma; mục 01 có chip ngày; nút "Gửi đề nghị cho <tên gia sư>".
- **PH08:** bố cục phiếu theo Figma (avatar, SpecRow, chọn ngày nếu hợp đồng có trường); không mục lời nhắn.
- **K3:** câu khoảng cách dưới 1 km (mọi màn dùng chung một hàm định dạng).
- **K4:** PH05 hiện giờ rảnh của con từ lịch thật, không ghi "Chưa có giờ rảnh" khi có.
Kiểm: Jest các màn liên quan, lint, typecheck; ghi vào `docs/ai/streams/S6.md`.

## S7 (web)
- **K5:** AD04 không điền sẵn mã thô (`MATH8_ALGEBRA`); hiện nhãn tiếng Việt hoặc để trống theo đặc tả AD04. Kiểm: Vitest, lint, typecheck; ghi `docs/ai/streams/S7.md`.

## S4 (script)
- **K1:** `scripts/demo/down.ps1 -Wipe` dọn cả kho đối tượng `backend/var/materials` và thư mục sổ xóa/evidence local (chỉ thư mục local của dự án, đọc đường dẫn từ cấu hình local), để seed trên DB sạch chạy được.
- **K6:** `seed.ps1` in đúng xã `00004`; không ghi đè biến môi trường người gọi đã đặt bằng `.env`; README M10 (`scripts/eval/cr017/README.md`) cập nhật: đã có danh mục `vn2025-v520` có tọa độ.
- **K7:** `shots.mjs` (và `admin-shots.mjs` nếu cùng lỗi) không cắt đường dẫn ở dấu `=`, giữ query.
Kiểm: chạy thử cú pháp và `-SelfTest` nếu có; ghi `docs/ai/streams/S4.md`.

## Vòng 3 (S6, sau khi Đính duyệt CR-017, FK-27)
Hai điểm không chặn còn lại trong `docs/ai/progress/cr017-acceptance.md`, so với frame Figma PH07, PH08 (`docs/design/ui/v2/`, ảnh `img/cr017/`):
- **PH08** (`SendOfferScreen.tsx`): nút gửi ở đáy ghi "Gửi đề nghị cho <tên gia sư>" như Figma; tóm tắt ở đáy có giá mỗi buổi (định dạng tiền dùng hàm có sẵn, không tự bịa giá khi hợp đồng không có).
- **PH07** (`TutorDetailScreen.tsx`): khối giá đặt **trên** nút "Gửi đề nghị cho <tên>" như Figma.
Không đổi hợp đồng, không đổi hành vi. Kiểm: Jest các màn liên quan, `npm run lint`, `npm run typecheck --workspace @tutorbridge/mobile`; commit trên `feature/S6-mobile`, ghi `docs/ai/streams/S6.md`.
