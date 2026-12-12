# WEB01 Giới thiệu TutorBridge

- **Trạng thái thiết kế:** Đề xuất đặc tả W0-9 (chờ Manager duyệt; thay thế `<ComingSoon>` hiện có ở `web/src/app/(public)/page.tsx`)
- **Version Figma:** Không có (trang web công khai giữ hệ token web v1 trong `web/src/app/globals.css`)
- **Kênh:** Web công khai (không cần đăng nhập)
- **Route (đã khai báo placeholder):** `/` (`web/src/app/(public)/page.tsx`, layout `web/src/app/(public)/layout.tsx`)
- **Luồng việc:** S7 (theo `PLAN-R0.md` mục 10.6)
- **Căn cứ:** PRD/SRS mục 1.1, 1.2, 2.1, 2.2 ([01-tong-quan-pham-vi.md](../../../baseline/01-tong-quan-pham-vi.md)); INV-73; NFR12; [03-man-hinh.md](../../03-man-hinh.md) WEB01; [04-trang-thai-cau-chu.md](../04-trang-thai-cau-chu.md); `web/AGENTS.md`
- **API:** Không gọi API (trang tĩnh công khai; không truy cập dữ liệu học tập/người dùng)

## Mục đích, ai dùng và quyền
- **Mục đích:** Giới thiệu rõ ràng giá trị cốt lõi của TutorBridge, phạm vi thí điểm hiện tại và cách tham gia cho từng đối tượng trên web công khai; dẫn người dùng sang trang Hướng dẫn và Chính sách (`WEB02`) hoặc cổng đăng nhập quản trị tách biệt (`/admin/sign-in`).
- **Ai dùng và quyền:**
  - Mọi khách truy cập công khai (phụ huynh, gia sư tìm hiểu nền tảng, người nghiệm thu/giảng viên hướng dẫn). Không yêu cầu đăng nhập.
  - **Ràng buộc an toàn và trung thực (`03-man-hinh.md` WEB01, `INV-73`, `01-tong-quan-pham-vi.md`):**
    - Tuyệt đối **không công khai danh sách học sinh, tên trẻ, hồ sơ gia sư cụ thể, lịch lớp, học liệu hay minh chứng**.
    - Nói đúng trạng thái **bản thí điểm P0 / đồ án** cho **Toán 8 (đại số), học 1–1 trực tuyến, tiếng Việt, chu kỳ 28 ngày, miễn phí nền tảng**; không tích hợp thanh toán, không có cuộc gọi video tích hợp.
    - **Không dùng từ hứa hẹn chưa có bằng chứng** như *"đảm bảo tiến bộ"*, *"tăng điểm nhanh"*, *"phù hợp nhất"* hoặc tuyên bố số liệu hiệu quả/SLA chưa đo (`04-trang-thai-cau-chu.md`, `INV-73`).
    - Không có nút "Đăng ký quản trị".

## Dữ liệu hiển thị
- Không sử dụng schema API nào (Server Component tĩnh).
- Chỉ hiển thị nội dung giới thiệu đã kiểm chứng phạm vi từ `docs/baseline/01-tong-quan-pham-vi.md`:
  - Phân khúc thí điểm: Toán 8 (đại số), trực tuyến 1–1, tiếng Việt, chu kỳ 4 tuần (28 ngày, 1–3 buổi/tuần, 60/90/120 phút/buổi).
  - Giá trị cho Phụ huynh: hồ sơ con tách biệt, đặt nhu cầu rõ điều kiện, xem danh sách gợi ý gia sư kèm căn cứ xác minh (không tự giữ chỗ), xác nhận từng buổi học và theo dõi tiến trình dữ kiện thực.
  - Giá trị cho Gia sư: hồ sơ chuyên môn & học phí minh bạch, tải học liệu riêng (PDF/DOCX), soạn bài có trích nguồn (hỗ trợ AI khi bật cấu hình hoặc soạn thủ công) và tự duyệt trước công bố.
  - Kênh sử dụng: Phụ huynh và Gia sư dùng **ứng dụng Android (Expo)**; Quản trị dùng cổng web riêng (`/admin/sign-in`).

## Bố cục
Theo token web v1 (`--background: #FFFFFF`, `--muted: #F4F6F8`, `--primary: #0B5CAD`, font Be Vietnam Pro, cột nội dung tối đa `max-w-6xl` / `1200px`, không đổ bóng mặc định):
1. **Thanh đầu trang công khai (`header`):** tên thương hiệu **TutorBridge**, liên kết `"Giới thiệu"` (`/`), `"Hướng dẫn và chính sách"` (`/huong-dan`), và liên kết tách biệt `"Đăng nhập quản trị"` (`/admin/sign-in`).
2. **Khối Mở đầu (Hero):**
   - Tiêu đề `<h1>`: *"Kết nối phụ huynh với gia sư Toán 8 và quản lý việc học kèm minh bạch"*
   - Đoạn dẫn nêu rõ trạng thái **thí điểm 1–1 trực tuyến bằng tiếng Việt, chu kỳ 28 ngày, miễn phí nền tảng**.
   - 2 nút điều hướng: nút chính (`Button`) `"Xem hướng dẫn tham gia"` (`/huong-dan`) và liên kết phụ `"Tìm hiểu quy trình hoạt động"` (`#quy-trinh`).
3. **Khối Giá trị cho Phụ huynh & Gia sư (2 cột ngang trên desktop, xếp 1 cột trên mobile):**
   - Thẻ nền trắng viền `--divider`: Dành cho Phụ huynh (hồ sơ con riêng, tiêu chí minh bạch, xác nhận buổi học hai chiều, không giữ chỗ ảo).
   - Thẻ nền trắng viền `--divider`: Dành cho Gia sư (hồ sơ & minh chứng xác minh rõ phạm vi, quản lý lịch rảnh, kho học liệu riêng & soạn bài có nguồn).
4. **Khối Nguyên tắc kiểm soát & Phạm vi thí điểm (nền `--muted`):**
   - 3 điểm nhấn trung thực: Con người quyết định cuối (không tự chốt lớp hay tự công bố bài AI) · Quyền riêng tư theo lớp và đối tượng · Miễn phí nền tảng trong giai đoạn thí điểm (không thu tiền học hộ).
   - Nhắc rõ kênh sử dụng hiện tại: ứng dụng Android dành cho Phụ huynh & Gia sư (chưa có web phụ huynh/gia sư ở giai đoạn này).
5. **Chân trang (`footer`):** liên kết `/huong-dan`, `/admin/sign-in`, ghi chú phiên bản thí điểm TutorBridge.

## Thao tác và hợp đồng API
- Không gọi API. Mọi điều hướng là liên kết `<Link>` chuẩn của Next.js:
  - `/` -> `/huong-dan` (`WEB02`)
  - `/` -> `/admin/sign-in` (`AD01`)
- Thứ tự Tab rõ ràng từ header -> hero CTA -> các thẻ -> footer; focus viền 2 px `--primary`.

## Trạng thái
| Trạng thái | Hiển thị & Câu chữ |
|---|---|
| Mặc định | Trang giới thiệu tĩnh hiển thị ngay (SSG/SSR công khai, không chờ API) |
| Chờ / Rỗng / Lỗi tải / Mất quyền | Không áp dụng (không gọi API riêng tư; lỗi đường dẫn sai xử lý qua `web/src/app/not-found.tsx` tiếng Việt) |
| Chữ 200% | Lưới 2 cột tự gập thành 1 cột trên màn hẹp, không cắt chữ, không tràn ngang |

## Câu chữ
| Vị trí | Chuỗi |
|---|---|
| Nhãn thí điểm | Thí điểm R0 (bản P0) · Toán 8 đại số · Học trực tuyến 1–1 · Tiếng Việt |
| Tiêu đề chính | Kết nối phụ huynh với gia sư Toán 8 và quản lý việc học kèm minh bạch |
| Đoạn dẫn | TutorBridge hỗ trợ phụ huynh chọn gia sư theo điều kiện rõ ràng, theo dõi lịch học và xác nhận từng buổi học; đồng thời giúp gia sư quản lý học liệu riêng và soạn giáo án có nguồn trích dẫn. |
| Nút chính | Xem hướng dẫn tham gia |
| Liên kết quản trị | Dành cho nhân sự quản trị được cấp tài khoản: Đăng nhập quản trị |
| Ghi chú trung thực | Nền tảng hiện miễn phí dịch vụ trong giai đoạn thí điểm, không xử lý thanh toán trực tuyến và không cam kết kết quả học tập thay cho quá trình dạy và học thực tế. |

## Ca dữ liệu xấu nhất
- Trang công khai dùng nội dung tĩnh ngắn gọn, kiểm tra với màn hình hẹp (360 px), màn hình chuẩn (1.280 px, 1.440 px) và phóng chữ 200%: đảm bảo không vỡ lưới, độ tương phản ≥ 4,5:1 theo bảng token `02-nen-thiet-ke.md`.

## Ánh xạ sang code
- Route đã có placeholder: `web/src/app/(public)/page.tsx` và layout `web/src/app/(public)/layout.tsx`.
- Dùng component `Button` / `Notice` trong `web/src/shared/ui/` và class Tailwind v4 theo `web/src/app/globals.css`.

## Cần từ hợp đồng
Không có (trang tĩnh công khai).

## Test cần có
- Render `HomePage` (`web/src/app/(public)/page.test.tsx`):
  - Có liên kết tới `/huong-dan` (`WEB02`) và `/admin/sign-in` (`AD01`).
  - Nêu đúng phạm vi thí điểm Toán 8 trực tuyến 1–1, miễn phí nền tảng.
  - Không gọi `fetch` / `adminApi`, không chứa từ cấm (`"đảm bảo"`, `"phù hợp nhất"`, `"tăng điểm"`, đăng ký quản trị) và không lộ bất kỳ dữ liệu học sinh/lớp học nào.
  - Đủ landmark ngữ nghĩa (`header`, `nav`, `main`, `footer`), một `<h1>` duy nhất (`NFR12`).
