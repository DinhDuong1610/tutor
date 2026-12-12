# COM02 Danh sách yêu cầu hỗ trợ

- **Trạng thái thiết kế:** Đề xuất đặc tả W0-9 (chờ Manager duyệt; chưa vẽ Figma riêng, dùng hệ v2 "Xưởng hình giấy")
- **Version Figma:** Chưa có frame riêng (dùng token & component v2 `87:2`)
- **Kênh:** Android, phụ huynh và gia sư
- **Route (đề xuất):**
  - Phụ huynh: `/parent/support` (lối vào từ màn Tài khoản `/parent/account` hoặc từ chi tiết lớp/buổi)
  - Gia sư: `/tutor/support` (lối vào từ màn Tài khoản `/tutor/account` hoặc từ chi tiết lớp/buổi)
- **Luồng việc:** S6b (theo `PLAN-R0.md` mục 10.4 và 10.6)
- **Căn cứ:** UC14; FR-40, FR-37; AC-UC14-03; INV-01, INV-06, INV-81; [03-man-hinh.md](../../03-man-hinh.md) COM02; [f06-ho-tro-thu-hoi-xoa.md](../../f06-ho-tro-thu-hoi-xoa.md); [03-ma-tran-quyen.md](../../../baseline/03-ma-tran-quyen.md); [D09](../../../ai/acceptance/D09.md)
- **API:** `listOwnOrAssignedCases` (và chờ bổ sung endpoint liệt kê yêu cầu quyền tạm chờ chủ nguồn duyệt cho gia sư)

## Mục đích, ai dùng và quyền
- **Mục đích:** Giúp phụ huynh hoặc gia sư xem danh sách các vụ việc hỗ trợ của chính mình, lọc theo trạng thái xử lý, mở chi tiết vụ việc (`COM03`) để phản hồi/theo dõi kết quả, hoặc tạo yêu cầu hỗ trợ mới (`COM03`).
- **Ai dùng và quyền:**
  - **Phụ huynh (`PARENT`)** và **Gia sư (`TUTOR`)** đã đăng nhập.
  - Chỉ hiển thị các vụ việc do chính người gọi báo cáo (`SupportCase.reporterId === currentAccountId`); tuyệt đối không lộ vụ việc của gia đình hoặc lớp khác (`UC14`, `D09`: PH-B xem vụ việc của PH-A -> 404).
  - Quản trị sử dụng web `AD06`, không dùng màn mobile này.
  - Học sinh (P1) đã cắt theo `FK-14`.
  - **Ràng buộc giao tiếp (`03-man-hinh.md`, `UC14`):** Không cam kết hay hiển thị thời gian phản hồi/hỗ trợ thương mại khi chưa được xác lập (ví dụ không viết "Phản hồi trong 24 giờ").

## Dữ liệu hiển thị
| Khối | Schema (`contracts/openapi.yaml`) | Trường dùng | Ghi chú |
|---|---|---|---|
| Trang danh sách vụ việc | `SupportCasePage` | `items: SupportCase[]` (tối đa 50), `nextCursor` | Phân trang bằng `cursor` (`limit=50`) |
| Từng thẻ vụ việc | `SupportCase` | `id` (mã rút gọn + đầy đủ ở chi tiết), `reporterId`, `state` (`NEW \| IN_PROGRESS \| WAITING_INFO \| RESOLVED \| CLOSED`), `category` (max 100), `description` (max 2.000, cắt 2–3 dòng trong danh sách), `revision`, `createdAt`, `resolution` | Thời điểm hiển thị theo `Asia/Ho_Chi_Minh`, 24h |

## Bố cục
| Khối | Component (`mobile/src/shared/ui/`) | Nội dung | Ghi chú |
|---|---|---|---|
| Thanh trên | `TopAppBar` | "Yêu cầu hỗ trợ", nút quay lại | Không hiện `StudentSwitcher` (vụ việc gắn theo tài khoản người báo cáo; có thể giữ lối tắt nếu mở từ màn Tài khoản như `AUTH06`) |
| Thanh lọc trạng thái | `SegmentTabs` (mới, S6-prep) | "Tất cả" · "Đang mở" (`NEW`, `IN_PROGRESS`, `WAITING_INFO`) · "Đã xong" (`RESOLVED`, `CLOSED`) | Hiện lọc trên danh sách đã tải; chuyển lọc phía máy chủ khi hợp đồng thêm `state` query |
| Danh sách vụ việc | `PaperCard` + `StatusLabel` + `LinkButton` | Mỗi thẻ: mã ngắn vụ việc (`#<8 ký tự đầu>`), `StatusLabel` trạng thái, phân loại (`category`), ngày tạo, tóm tắt mô tả (tối đa 3 dòng), dòng kết quả tóm tắt nếu đã giải quyết, toàn thẻ bấm mở `COM03` | |
| Phân trang | `Button` (`secondary`) | "Xem thêm" | Hiện khi `nextCursor !== null` |
| Thanh dưới | `StickyActionBar` + `Button` (`primary`) | "Tạo yêu cầu hỗ trợ ›" | Mở `COM03` màn tạo mới (`/new`); hiện cả ở trạng thái rỗng |

## Thao tác và hợp đồng API
- **Đọc:** `listOwnOrAssignedCases` (`GET /support/cases?limit=50&cursor=...`).
- **Tải thêm:** bấm "Xem thêm" giữ danh sách trước đó và nối trang kế theo `nextCursor` (hoặc tải trang theo `cursor`).
- **Điều hướng:**
  - Bấm thẻ vụ việc -> `COM03` chi tiết (`/parent/support/[caseId]` hoặc `/tutor/support/[caseId]`).
  - Bấm "Tạo yêu cầu hỗ trợ ›" -> `COM03` tạo mới (`/parent/support/new` hoặc `/tutor/support/new`).

## Trạng thái
| Trạng thái | Hiển thị & Câu chữ |
|---|---|
| Đang tải | Bộ khung `QueryScreen` (vòng xoay, nhãn "Đang tải") |
| Rỗng (chưa có vụ việc nào) | Notice info: "Bạn chưa có yêu cầu hỗ trợ nào. Nếu gặp sự cố về lớp học, lịch học hoặc quyền dữ liệu, hãy tạo yêu cầu để đội ngũ hỗ trợ tiếp nhận." + nút **"Tạo yêu cầu hỗ trợ ›"** |
| Rỗng theo bộ lọc | Notice info: "Không có yêu cầu nào ở trạng thái đang chọn." (giữ thanh lọc và nút tạo mới) |
| Dữ liệu cũ (lỗi làm mới) | (chung) "Không cập nhật được. Đang hiển thị dữ liệu đã tải trước đó." + "Thử lại" |
| Lỗi hệ thống (5xx) | (chung) "Không tải được dữ liệu. Kiểm tra kết nối rồi thử lại." + "Thử lại" |
| Mất quyền (403) / 429 / 401 | (chung) 403 "Bạn không còn quyền xem nội dung này."; 429 Notice warning + "Thử lại"; 401 tự chuyển về đăng nhập |
| Chữ 200% | Tên phân loại, mô tả tóm tắt và nhãn trạng thái tự xuống dòng, không cắt dấu tiếng Việt, nút tạo mới ở `StickyActionBar` luôn bấm được |

## Câu chữ
| Vị trí | Chuỗi |
|---|---|
| Tiêu đề | Yêu cầu hỗ trợ |
| Bộ lọc | Tất cả · Đang mở · Đã xong |
| Nhãn `SupportCase.state` | `NEW`: "Mới" (`info`) · `IN_PROGRESS`: "Đang xử lý" (`info`) · `WAITING_INFO`: "Chờ bạn bổ sung" (`warning`) · `RESOLVED`: "Đã giải quyết" (`success`) · `CLOSED`: "Đã đóng" (`neutral`) |
| Rỗng | Bạn chưa có yêu cầu hỗ trợ nào. Nếu gặp sự cố về lớp học, lịch học hoặc quyền dữ liệu, hãy tạo yêu cầu để đội ngũ hỗ trợ tiếp nhận. |
| Nút chính | Tạo yêu cầu hỗ trợ › |
| Thẻ vụ việc | Mã `#<mã ngắn>` · `<category>` · Tạo lúc `<giờ ngày>` · "Xem chi tiết ›" |

## Ca dữ liệu xấu nhất
- `SupportCase.category` dài 100 ký tự không khoảng trắng, `description` dài 2.000 ký tự nhiều đoạn, `resolution` dài 2.000 ký tự: giới hạn 3 dòng (`numberOfLines={3}`) trên thẻ danh sách và xem toàn văn ở `COM03`.
- Có 50+ vụ việc nhiều trạng thái (`WAITING_INFO` nằm sau các vụ cũ): phân trang `cursor` đầy đủ, không cắt bớt; nếu lọc trên trang đầu không có mục khớp mà `nextCursor !== null` thì giữ nút "Xem thêm" để tải tiếp.
- Phóng chữ 200% kết hợp tên phân loại dài: `StatusLabel` (`flexShrink: 1`) không đẩy tràn khỏi `PaperCard`.

## Ánh xạ sang code
| Thành phần | Mobile (`mobile/src/shared/ui/`) |
|---|---|
| Khung & điều hướng | `QueryScreen`, `TopAppBar`, `StickyActionBar` (đã có) |
| Thẻ & trạng thái | `PaperCard`, `StatusLabel`, `Notice`, `Button`, `LinkButton` (đã có) |
| Tab lọc | `SegmentTabs` (cần thêm ở `S6-prep` theo `PLAN-R0.md` 10.6) |

## Cần từ hợp đồng
Đối chiếu `contracts/openapi.yaml` và `docs/ai/reviews/plan-r3-gemini.md`:
1. **`listOwnOrAssignedCases` (`contracts/openapi.yaml:7519`):** thiếu query param `state` để lọc theo trạng thái ở máy chủ khi danh sách dài qua nhiều trang `cursor`.
2. **`SupportCase` (`:12861`):** thiếu `relatedClassId` (hiện chỉ có trong `SupportCaseInput` chứ không trả về trên `SupportCase`!) và `updatedAt` để hiển thị tên/mã lớp liên quan và thời gian cập nhật gần nhất trên thẻ danh sách.
3. **Danh sách yêu cầu quyền tạm chờ chủ nguồn duyệt (`GET /support/grant-requests`):** theo `D09` bước 5, gia sư (`GS-1`) không phải người tạo vụ việc (`PH-A` tạo), nên `listOwnOrAssignedCases` không trả vụ việc của PH-A cho GS-1. Cần endpoint liệt kê các `SupportGrantRequest` đang chờ chủ sở hữu nguồn hiện tại quyết định để hiện thành mục "Yêu cầu quyền tạm chờ duyệt" ở `COM02` / `GS01` / `COM01`.

## Test cần có
Theo `D09.md` (`features/support/screens/SupportListScreen.test.tsx`):
- Hiển thị danh sách từ `listOwnOrAssignedCases` với đủ 5 trạng thái (`NEW`, `IN_PROGRESS`, `WAITING_INFO`, `RESOLVED`, `CLOSED`), phân trang `cursor` ("Xem thêm"), bộ lọc trạng thái.
- Trạng thái rỗng có nút "Tạo yêu cầu hỗ trợ ›" mở `COM03`; không chứa câu cam kết thời gian hỗ trợ.
- Bấm thẻ vụ việc mở đúng `COM03` theo `caseId`.
- Trạng thái đang tải, lỗi 5xx + "Thử lại", 403, 429, dữ liệu cũ khi làm mới lỗi.
- Kiểm tra nhãn trợ năng và cỡ chữ 200% với mô tả 2.000 ký tự.
