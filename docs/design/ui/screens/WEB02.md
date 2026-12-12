# WEB02 Hướng dẫn và chính sách

- **Trạng thái thiết kế:** Đề xuất đặc tả W0-9 (chờ Manager duyệt; thay thế `<ComingSoon>` hiện có ở `web/src/app/(public)/huong-dan/page.tsx`)
- **Version Figma:** Không có (trang web công khai giữ hệ token web v1 trong `web/src/app/globals.css`)
- **Kênh:** Web công khai (không cần đăng nhập)
- **Route (đã khai báo placeholder):** `/huong-dan` (`web/src/app/(public)/huong-dan/page.tsx`)
- **Luồng việc:** S7 (theo `PLAN-R0.md` mục 10.6)
- **Căn cứ:** UC01, UC02, UC14, UC16; FR-01, FR-40, FR-42; BR02, BR04–BR08; INV-04, INV-60–64; [01-tong-quan-pham-vi.md](../../../baseline/01-tong-quan-pham-vi.md); [03-man-hinh.md](../../03-man-hinh.md) WEB02; `web/AGENTS.md`
- **API:** Không gọi API (trang tĩnh công khai; không truy cập dữ liệu riêng tư)

## Mục đích, ai dùng và quyền
- **Mục đích:** Cung cấp hướng dẫn từng bước cách tham gia cho Phụ huynh và Gia sư trên ứng dụng Android, nêu rõ điều kiện thí điểm, chính sách quyền dữ liệu, quy trình thu hồi/xóa dữ liệu, giới hạn lưu trữ và kênh gửi yêu cầu hỗ trợ chính thức.
- **Ai dùng và quyền:**
  - Mọi khách truy cập công khai (phụ huynh, gia sư, người đánh giá). Không yêu cầu đăng nhập.
  - **Ràng buộc nội dung (`03-man-hinh.md` WEB02, `BR08`, `UC14`, `UC16`):**
    - Ghi rõ đây là **chính sách cơ sở của bản thí điểm / đồ án** cần được rà soát pháp lý trước khi áp dụng cho dữ liệu người dùng thật (`BR08`, `03-man-hinh.md` WEB02).
    - Không hứa hẹn thời gian phản hồi hỗ trợ thương mại (SLA) chưa có nguồn lực.
    - Không nhận thanh toán trực tuyến và không có mục tự đăng ký tài khoản quản trị.
    - Không chứa dữ liệu trẻ thật, hồ sơ gia sư cụ thể hay học liệu riêng.

## Dữ liệu hiển thị
Không sử dụng API. Mọi quy định trích xuất chính xác từ tài liệu baseline đã chốt:
1. **Hướng dẫn tham gia cho Phụ huynh (`UC01`, `UC02`, `UC04`–`UC09`):**
   - Đăng ký tài khoản trên ứng dụng Android (`PARENT`), xác minh email trong hạn 30 phút (mật khẩu 15–128 ký tự).
   - Tạo hồ sơ con (tối đa 10 hồ sơ theo `CR-015`, chỉ cần tên hiển thị, lớp 8 và mục tiêu ngắn; **không bắt buộc ảnh, ngày sinh, trường hoặc địa chỉ**). *(Bản thí điểm hiện tại phụ huynh thao tác thay con trên tài khoản phụ huynh; tài khoản đăng nhập riêng cho học sinh thuộc giai đoạn P1 tiếp theo).*
   - Tạo nhu cầu học kèm (60/90/120 phút, 1–3 buổi/tuần, chu kỳ 28 ngày), chọn gia sư từ danh sách gợi ý và gửi đề nghị (hạn gia sư phản hồi tối đa 48 giờ hoặc trước giờ buổi đầu; đề nghị chờ chưa giữ chỗ).
   - Theo dõi lịch, đề nghị đổi/hủy buổi tương lai miễn phí, đọc bài soạn đã công bố (không gồm đáp án dự kiến riêng của gia sư) và **xác nhận tham gia từng buổi** (im lặng không tự tính là đồng ý).
2. **Hướng dẫn tham gia cho Gia sư (`UC01`, `UC03`, `UC06`–`UC11`):**
   - Đăng ký (`TUTOR`), xác minh email, hoàn thiện hồ sơ chuyên môn (Toán 8, học phí VND/60 phút) và tải minh chứng PDF/JPEG/PNG (≤ 5 MiB, tối đa 10 tệp) để bộ phận xác minh thẩm định phạm vi cụ thể.
   - Thiết lập lịch rảnh theo tuần và ngoại lệ (giờ Việt Nam 24h), chấp nhận hoặc từ chối đề nghị nhận lớp.
   - Tải học liệu cho từng lớp (PDF có văn bản hoặc DOCX tối đa 10 MiB, 100 trang PDF hoặc 200.000 ký tự, tối đa 20 phiên bản hoạt động/lớp), kiểm tra đoạn nguồn trước khi dùng, soạn và tự tay duyệt/công bố bài học, ghi nhật ký chuyên môn sau mỗi buổi.
3. **Điều kiện tham gia & Phạm vi thí điểm (`01-tong-quan-pham-vi.md`):**
   - Môn học & đối tượng: Toán 8 (đại số), học 1–1 trực tuyến bằng tiếng Việt.
   - Tài chính & công cụ học: nền tảng miễn phí dịch vụ, **không thu hộ hoặc xử lý tiền học phí**, hai bên dùng công cụ gọi video riêng sau khi chốt lớp.
4. **Quyền dữ liệu, lưu trữ và xóa dữ liệu (`BR08`, `UC16`, `INV-04`, `INV-61`–`64`):**
   - *Nguyên tắc truy cập tối thiểu:* Quản trị không mặc định đọc học liệu riêng của lớp. Nhân sự hỗ trợ chỉ xem trực tiếp bản gốc khi có vụ việc và được chính chủ sở hữu nguồn cấp quyền tạm tối đa 24 giờ (`VIEW_ORIGINAL`), không tải hàng loạt, không AI, không xem đáp án.
   - *Thời hạn lưu trữ cơ sở (`BR08`):*
     - Bản nháp không hoạt động: nhắc sau 30 ngày và xóa sau 7 ngày tiếp theo nếu không giữ lại.
     - Nội dung và dữ liệu lớp sau khi kết thúc: quyền đọc bản công bố giữ tối đa 90 ngày, sau đó xóa hoặc ẩn danh.
     - Nhật ký kiểm toán: lưu tối thiểu 180 ngày (chỉ ghi định danh, thao tác, phiên bản, kết quả, mã truy vết; không chứa mật khẩu hay học liệu nguyên văn).
     - Bản sao lưu mã hóa: lưu 7 ngày; nếu phục hồi từ sao lưu, hệ thống áp lại danh sách xóa/thu hồi trước khi mở lại dịch vụ.
   - *Quy trình thu hồi và yêu cầu xóa:*
     - Yêu cầu xóa/thu hồi hợp lệ chặn truy cập ngay lập tức; các kho hoạt động được xóa trong tối đa 7 ngày.
     - Trường hợp đang có tranh chấp chỉ giữ phần tối thiểu có lý do, thông báo riêng và hẹn ngày rà lại tối đa 30 ngày.
     - **Giới hạn kỹ thuật bắt buộc nêu rõ:** các tệp/bản sao mà người dùng đã tải về thiết bị cá nhân trước thời điểm thu hồi/xóa không thể bị máy chủ xóa cưỡng chế.
5. **Kênh hỗ trợ (`UC14`):**
   - Phụ huynh và gia sư gửi yêu cầu hỗ trợ trực tiếp trong mục **Hỗ trợ** trên ứng dụng Android sau khi đăng nhập (để hệ thống gắn mã theo dõi và bảo vệ quyền dữ liệu đúng vụ việc). Không gửi mật khẩu hoặc học liệu nhạy cảm qua kênh ngoài hệ thống.

## Bố cục
Theo layout công khai `web/src/app/(public)/layout.tsx` và phong cách web v1:
1. **Thanh đầu trang công khai** (dùng chung với `WEB01`).
2. **Tiêu đề trang (`<h1>`):** `"Hướng dẫn và chính sách"` + mục lục neo nhanh (`Mục lục`: Phụ huynh · Gia sư · Phạm vi thí điểm · Quyền dữ liệu & lưu/xóa · Hỗ trợ).
3. **Thông báo thí điểm (`Notice` tone `info`):** *"Các quy định lưu trữ, xóa dữ liệu và phạm vi dịch vụ dưới đây là chính sách cơ sở của bản thí điểm, cần được rà soát trước khi vận hành dữ liệu người dùng thật."*
4. **Các mục nội dung (`<section>` phân cách rõ ràng, chữ `body` 16/24 dễ đọc, tối đa độ rộng ~72ch cho đoạn văn):**
   - Mục 1: Hướng dẫn dành cho Phụ huynh
   - Mục 2: Hướng dẫn dành cho Gia sư
   - Mục 3: Phạm vi thí điểm và điều kiện tham gia
   - Mục 4: Quyền dữ liệu, lưu trữ và xóa dữ liệu (có bảng thời hạn `BR08`: 30+7 ngày, 90 ngày, 180 ngày, 7 ngày xóa/sao lưu, ≤ 30 ngày giữ tối thiểu)
   - Mục 5: Hỗ trợ và giải quyết vụ việc
5. **Liên kết điều hướng cuối trang:** quay về `"Trang giới thiệu"` (`/`) và `"Đăng nhập quản trị"` (`/admin/sign-in`, kèm ghi chú chỉ dành cho tài khoản được cấp).

## Thao tác và hợp đồng API
- Không gọi API. Các liên kết neo nội bộ (`#phu-huynh`, `#gia-su`, `#chinh-sach-du-lieu`, `#ho-tro`) và liên kết sang `/` và `/admin/sign-in` dùng được bằng bàn phím (`Enter` / `Tab`).

## Trạng thái
| Trạng thái | Hiển thị & Câu chữ |
|---|---|
| Mặc định | Nội dung tĩnh đầy đủ theo 5 mục trên |
| Chờ / Rỗng / Lỗi / Mất quyền | Không áp dụng (trang công khai tĩnh) |
| Chữ 200% | Độ rộng văn bản linh hoạt, bảng thời hạn `overflow-x-auto`, không tràn ngang |

## Câu chữ
| Vị trí | Chuỗi |
|---|---|
| Tiêu đề | Hướng dẫn và chính sách |
| Lưu ý đầu trang | Tài liệu này mô tả cách tham gia và chính sách dữ liệu cơ sở cho giai đoạn thí điểm TutorBridge (Toán 8 trực tuyến 1–1). Nội dung dịch vụ và pháp lý sẽ được rà soát hoàn chỉnh trước khi mở rộng với người dùng thật. |
| Cảnh báo giới hạn xóa | Lưu ý: các tệp học liệu đã được người dùng tải về thiết bị trước thời điểm thu hồi hoặc yêu cầu xóa không thể bị máy chủ xóa cưỡng chế. |
| Lưu ý hỗ trợ | Yêu cầu hỗ trợ được tiếp nhận trực tiếp trong ứng dụng để bảo vệ quyền riêng tư theo đúng vụ việc. Không gửi mật khẩu hoặc học liệu nhạy cảm khi trao đổi hỗ trợ. |

## Ca dữ liệu xấu nhất
- Nhiều mục dài, bảng thời hạn 5 dòng trên màn hình hẹp 360 px và phóng chữ 200%: bảng cuộn ngang hoặc chuyển dạng thẻ gọn, mọi neo `#...` cuộn đúng tới tiêu đề mục không bị che.

## Ánh xạ sang code
- Route đã có placeholder: `web/src/app/(public)/huong-dan/page.tsx` (hiện có `metadata.title = "Hướng dẫn và chính sách | TutorBridge"`).
- Dùng `Notice` trong `web/src/shared/ui/notice.tsx` và token trong `web/src/app/globals.css`.

## Cần từ hợp đồng
Không có (trang tĩnh công khai).

## Test cần có
- Render `GuidePage` (`web/src/app/(public)/huong-dan/page.test.tsx`):
  - Có đủ 5 phần: Phụ huynh, Gia sư, Phạm vi thí điểm, Quyền & xóa dữ liệu (`BR08`: 7 ngày xóa kho, 90 ngày lớp, 180 ngày audit, ≤ 30 ngày giữ tranh chấp, giới hạn bản đã tải), và Kênh hỗ trợ.
  - Có `Notice` nêu rõ tính chất thí điểm / cần rà soát trước dữ liệu thật; không hứa SLA hỗ trợ thương mại, không có thanh toán, không có tự đăng ký quản trị.
  - Không gọi API dữ liệu người dùng/lớp học.
  - Có mục lục neo hợp lệ (`#...`), liên kết về `/` (`WEB01`), đúng 1 thẻ `<h1>` và đạt kiểm tra cấu trúc trợ năng (`NFR12`).
