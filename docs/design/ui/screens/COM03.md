# COM03 Tạo và theo dõi vụ việc

- **Trạng thái thiết kế:** Đề xuất đặc tả W0-9 (chờ Manager duyệt; chưa vẽ Figma riêng, dùng hệ v2 "Xưởng hình giấy")
- **Version Figma:** Chưa có frame riêng (dùng token & component v2 `87:2`)
- **Kênh:** Android, phụ huynh và gia sư
- **Route (đề xuất):**
  - Tạo vụ việc mới: `/parent/support/new`, `/tutor/support/new`
  - Theo dõi & phản hồi vụ việc: `/parent/support/[caseId]`, `/tutor/support/[caseId]`
  - Xem & quyết định yêu cầu quyền tạm 24h (dành cho chủ sở hữu nguồn): `/tutor/support/grant-requests/[grantRequestId]`, `/parent/support/grant-requests/[grantRequestId]`
- **Luồng việc:** S6b (theo `PLAN-R0.md` mục 10.4 và 10.6)
- **Căn cứ:** UC14; FR-40, FR-37; AC-UC14-01 đến AC-UC14-04; CR-006 (chỉ chủ sở hữu nguồn cấp `VIEW_ORIGINAL`); INV-04, INV-20, INV-23; [03-man-hinh.md](../../03-man-hinh.md) COM03; [f06-ho-tro-thu-hoi-xoa.md](../../f06-ho-tro-thu-hoi-xoa.md); [03-ma-tran-quyen.md](../../../baseline/03-ma-tran-quyen.md); [D09](../../../ai/acceptance/D09.md)
- **API:** `listClasses`, `createSupportCase`, `getSupportCase`, `listCaseMessages`, `appendSupportMessage`, `getSupportGrantRequest`, `approveSupportAccess`, `revokeSupportAccess`

## Mục đích, ai dùng và quyền
- **Mục đích:**
  1. Cho phép phụ huynh hoặc gia sư tạo vụ việc hỗ trợ mới (chọn phân loại, lớp liên quan trong quyền nếu có, nhập mô tả tối đa 2.000 ký tự), theo dõi trạng thái, đọc kết quả xử lý và trao đổi phản hồi với bộ phận hỗ trợ.
  2. Cho phép **chủ sở hữu nguồn học liệu** xem xét yêu cầu quyền tạm đọc học liệu gốc (`VIEW_ORIGINAL`, tối đa 24 giờ) từ nhân sự hỗ trợ, đồng ý cấp quyền hoặc thu hồi quyền tạm đã cấp bất cứ lúc nào (`AC-UC14-01`, `D09` bước 5–6).
- **Ai dùng và quyền:**
  - **Tạo và theo dõi vụ việc:** `PARENT` hoặc `TUTOR` đã đăng nhập.
    - Đối tượng `relatedClassId` phải thuộc lớp trong quyền hiện tại của người gửi (`listClasses`).
    - Chỉ `reporter` của vụ việc xem và nhắn tin ở `getSupportCase` / `listCaseMessages` / `appendSupportMessage`. Không bao giờ thấy ghi chú nội bộ của hỗ trợ hay vụ việc gia đình khác (`404`, `UC14`).
  - **Duyệt và thu hồi quyền tạm (`VIEW_ORIGINAL`):**
    - Theo `CR-006` và `INV-04`, **chỉ chủ sở hữu nguồn gốc** (`materialVersion`) mới có quyền `approveSupportAccess` (giới hạn tối đa 24 giờ, đúng đối tượng học liệu của vụ việc, không tự cấp tải về hàng loạt, không AI, không đáp án). Người khác chủ nguồn (kể cả phụ huynh không sở hữu nguồn hay quản trị) bị từ chối `403`/`404` (`D09`).
    - Chủ nguồn hoặc người được ủy quyền thu hồi gọi `revokeSupportAccess`, có hiệu lực chặn đọc ngay tại commit (`INV-04`).
  - Học sinh (P1) đã cắt theo `FK-14`.

## Dữ liệu hiển thị
| Khối / Màn | Schema (`contracts/openapi.yaml`) | Trường dùng | Ghi chú |
|---|---|---|---|
| Tạo vụ việc | `SupportCaseInput`, `ClassListItem` | `category` (1..100), `relatedClassId` (optional UUID từ `listClasses`), `description` (1..2.000) | Không gửi mật khẩu, mã xác minh hay học liệu ngoài quyền |
| Chi tiết vụ việc | `SupportCase` | `id`, `reporterId`, `state` (`NEW\|IN_PROGRESS\|WAITING_INFO\|RESOLVED\|CLOSED`), `category`, `description`, `revision`, `createdAt`, `resolution` | Header `ETag` của `getSupportCase` dùng cho `appendSupportMessage` (`If-Match`) |
| Lịch sử trao đổi | `SupportMessagePage`, `SupportMessage` | `items`: `id`, `caseId`, `authorId`, `text` (1..2.000), `createdAt`; `nextCursor` | Hiển thị phân biệt người gửi và thời điểm 24h |
| Yêu cầu quyền tạm 24h | `SupportGrantRequest` | `id`, `caseId`, `materialVersionId`, `requesterId`, `purpose` (1..500), `state` (`PENDING\|APPROVED\|REJECTED\|CANCELLED`), `requestedUntil`, `revision` | Header `ETag` của `getSupportGrantRequest` dùng cho `approveSupportAccess` (`If-Match`) |
| Quyền tạm đã cấp | `SupportAccessGrant` | `id`, `requestId`, `granteeId`, `approvedBy`, `capability: "VIEW_ORIGINAL"`, `expiresAt`, `revokedAt`, `revision` | Header `ETag` từ phản hồi 201 của `approveSupportAccess` dùng cho `revokeSupportAccess` (`If-Match`) |

## Bố cục
### 1. Màn Tạo vụ việc mới (`/support/new`)
| Khối | Component (`mobile/src/shared/ui/`) | Nội dung | Ghi chú |
|---|---|---|---|
| Thanh trên | `TopAppBar` | "Tạo yêu cầu hỗ trợ", nút quay lại | |
| Lưu ý an toàn | `Notice` (`info`) | "Không nhập mật khẩu, mã xác minh hoặc nội dung học liệu ngoài quyền vào mô tả." (không hứa thời gian phản hồi) | |
| Phân loại | `ChoiceGroup` (mới) + `FormTextField` | Gợi ý phân loại phổ biến (Ví dụ: "Học liệu sai nội dung", "Tranh chấp buổi học", "Tài khoản và quyền dữ liệu", "Khác" cho phép nhập 1–100 ký tự) | |
| Đối tượng liên quan | `PaperCard` + chọn từ `listClasses` | Chọn lớp liên quan (không bắt buộc, liệt kê lớp của mình) | Gán `relatedClassId` |
| Mô tả chi tiết | `FormTextField` (multiline) | "Mô tả sự cố (1–2.000 ký tự)", bộ đếm ký tự | |
| Thanh dưới | `StickyActionBar` + `CommandStatus` + `Button` | "Gửi yêu cầu hỗ trợ" (`primary`) | Bọc `KeyboardAvoidingView` |

### 2. Màn Chi tiết và theo dõi vụ việc (`/support/[caseId]`)
| Khối | Component (`mobile/src/shared/ui/`) | Nội dung | Ghi chú |
|---|---|---|---|
| Thanh trên | `TopAppBar` | "Vụ việc `#<mã ngắn>`", nút quay lại | |
| Thông tin & trạng thái | `PaperCard` + `StatusLabel` | Trạng thái (`StatusLabel`), mã đầy đủ, phân loại, ngày tạo, mô tả đầy đủ | |
| Kết quả xử lý (khi `RESOLVED` / `CLOSED`) | `Notice` (`success`) + `PaperCard` | Hiển thị `SupportCase.resolution` từ bộ phận hỗ trợ | Chỉ hiển thị khi `resolution !== null` |
| Lịch sử trao đổi | `SectionHeader` + `PaperCard` | Danh sách `SupportMessage` + nút "Xem thêm" theo `nextCursor` | |
| Gửi phản hồi | `PaperCard` + `FormTextField` + `CommandStatus` + `Button` | Ô "Thêm phản hồi (1–2.000 ký tự)", nút "Gửi phản hồi" (`appendSupportMessage`, ẩn/vô hiệu khi vụ việc đã `CLOSED` nếu máy chủ khóa) | Giữ nguyên text đang gõ khi gặp lỗi hoặc 412 |

### 3. Màn Quyết định quyền tạm 24h cho chủ sở hữu nguồn (`/support/grant-requests/[grantRequestId]`)
| Khối | Component (`mobile/src/shared/ui/`) | Nội dung | Ghi chú |
|---|---|---|---|
| Thanh trên | `TopAppBar` | "Yêu cầu quyền tạm học liệu", nút quay lại | |
| Chi tiết yêu cầu | `PaperCard` + `StatusLabel` + `Notice` | Trạng thái (`PENDING`/`APPROVED`...), phạm vi cố định **`VIEW_ORIGINAL` (chỉ xem bản gốc, không tải về hàng loạt, không AI, không đáp án)**, tên/mã học liệu, lý do (`purpose`), thời hạn tối đa (`requestedUntil`, không quá 24 giờ) | |
| Chọn thời hạn & đồng ý (khi `PENDING`) | `PaperCard` + chọn giờ/nút nhanh (`+1h`, `+4h`, `+12h`, `Giữ nguyên hạn đề nghị ≤ 24h`) + `StickyActionBar` | Nút "Cấp quyền tạm ›" mở `ConfirmSheet` xác nhận rõ phạm vi & thời hạn hết hiệu lực | Gọi `approveSupportAccess` (`If-Match`, `Idempotency-Key`) |
| Quản lý / Thu hồi quyền đã cấp (sau khi duyệt) | `PaperCard` + `FormTextField` + `Button` | Thông tin `SupportAccessGrant` (`expiresAt`), ô "Lý do thu hồi (1–500 ký tự)", nút "Thu hồi quyền tạm" (qua `ConfirmSheet`, gọi `revokeSupportAccess`) | Thu hồi có hiệu lực ngay lập tức |

## Thao tác và hợp đồng API
- **Tạo vụ việc (`createSupportCase`):** `POST /support/cases`, `Idempotency-Key`, body `SupportCaseInput`. Thành công (201) chuyển sang `/support/[caseId]` của vụ việc vừa tạo (kèm mã theo dõi `SupportCase.id`).
- **Đọc chi tiết & tin nhắn:** `getSupportCase` (`GET /support/cases/{caseId}` -> lấy `ETag`), `listCaseMessages` (`GET /support/cases/{caseId}/messages?limit=50&cursor=...`).
- **Gửi phản hồi (`appendSupportMessage`):** `POST /support/cases/{caseId}/messages`, `Idempotency-Key`, `If-Match` = `ETag` của `getSupportCase`, body `SupportMessageInput`: `{ text }`. Gặp 412 -> giữ `text` đang nhập, khóa gửi tới khi tải lại.
- **Đọc & duyệt quyền tạm (`getSupportGrantRequest`, `approveSupportAccess`):**
  - `GET /support/grant-requests/{grantRequestId}` -> lấy `ETag`.
  - `POST /support/grant-requests/{grantRequestId}/approve` (`Idempotency-Key`, `If-Match`), body `ApproveSupportGrantInput`: `{ expiresAt, capability: "VIEW_ORIGINAL" }`. Kiểm tra `now < expiresAt <= min(requestedUntil, now + 24h)`. Lưu `ETag` trả về ở phản hồi 201 để phục vụ thu hồi ngay.
- **Thu hồi quyền tạm (`revokeSupportAccess`):** `DELETE /support/grants/{grantId}`, `Idempotency-Key`, `If-Match`, body `RevokeSupportGrantInput`: `{ reason }`.

## Trạng thái
| Trạng thái | Hiển thị & Câu chữ |
|---|---|
| Đang tải / Rỗng (chưa có phản hồi) / Dữ liệu cũ | Bộ khung `QueryScreen`; chưa có phản hồi: "Chưa có phản hồi nào trong vụ việc này." |
| Lỗi trường / Lỗi hệ thống / Mất quyền (403) / Không tìm thấy (404) / 429 / 401 | Theo khung chung [04](../04-trang-thai-cau-chu.md) (`QueryScreen`, `CommandStatus`). Người không phải chủ nguồn mở `grantRequestId` nhận 403/404 |
| Đang gửi / Đã xác nhận / Chưa rõ kết quả | `CommandStatus`: "Đang gửi…" / "Đã tạo vụ việc `#<mã ngắn>`." / "Đã gửi phản hồi." / "Đã cấp quyền tạm đến `<giờ ngày>`." / "Đã thu hồi quyền tạm." / "Chưa rõ kết quả…" + "Thử lại" (`Idempotency-Key` cũ) |
| Bản cũ (412) | Notice warning: "Vụ việc hoặc yêu cầu quyền tạm đã thay đổi từ lúc bạn mở. Tải lại để xem bản mới nhất; nội dung bạn đang nhập vẫn được giữ." + "Tải lại" |
| Chữ 200% | Toàn bộ biểu mẫu và thẻ chi tiết cuộn dọc, nút ở `StickyActionBar` và `ConfirmSheet` luôn bấm được |

## Câu chữ
| Vị trí | Chuỗi |
|---|---|
| Lưu ý tạo vụ việc | Không gửi mật khẩu, mã xác minh hoặc nội dung học liệu ngoài quyền trong yêu cầu hỗ trợ. |
| Ô mô tả | Mô tả sự cố (1–2.000 ký tự) · gợi ý "Nêu rõ vấn đề bạn gặp phải và đối tượng liên quan để hỗ trợ kiểm tra đúng phạm vi." |
| Ô phản hồi | Thêm phản hồi (1–2.000 ký tự) · gợi ý "Không gửi mật khẩu hoặc thông tin nhạy cảm ngoài phạm vi vụ việc." |
| Kết quả xử lý | Kết quả từ bộ phận hỗ trợ |
| Quyền tạm 24h (chủ nguồn) | **Yêu cầu quyền xem bản gốc (`VIEW_ORIGINAL`).** Nhân sự hỗ trợ chỉ xem trực tiếp bản gốc trong thời hạn bạn chọn (tối đa 24 giờ), không tải hàng loạt, không dùng AI và không xem đáp án. Bạn có thể thu hồi bất kỳ lúc nào. |
| Xác nhận cấp quyền (`ConfirmSheet`) | Cấp quyền tạm đọc học liệu? · "Bộ phận hỗ trợ sẽ xem được bản gốc học liệu này đến `<giờ ngày>` (tối đa 24 giờ). Bạn vẫn thu hồi được trước hạn." · Nút "Cấp quyền tạm" / "Quay lại" |
| Xác nhận thu hồi (`ConfirmSheet`) | Thu hồi quyền tạm ngay? · "Bộ phận hỗ trợ sẽ bị chặn xem bản gốc ở lần truy cập tiếp theo." · Nút "Thu hồi quyền" / "Quay lại" |

## Ca dữ liệu xấu nhất
- `SupportCase.description`, `resolution`, `SupportMessage.text` đạt 2.000 ký tự nhiều đoạn; `SupportGrantRequest.purpose` đạt 500 ký tự; `SupportCase.category` 100 ký tự không khoảng trắng: tự ngắt dòng hợp lý, không tràn màn hình 360 px.
- Gửi `description` > 2.000 ký tự hoặc rỗng -> báo lỗi ngay dưới ô và giữ nguyên văn bản đã nhập (`D09` ca lỗi chính).
- Hạn `requestedUntil` còn dưới 1 phút hoặc đã hết hạn khi chủ nguồn bấm đồng ý -> máy chủ trả 409/422, hiển thị rõ không cấp được quyền.
- 50+ phản hồi trong vụ việc: phân trang `cursor`, giữ thứ tự thời gian rõ ràng.

## Ánh xạ sang code
| Thành phần | Mobile (`mobile/src/shared/ui/`) |
|---|---|
| Khung & điều hướng | `QueryScreen`, `TopAppBar`, `StickyActionBar`, `ConfirmSheet`, `CommandStatus` (đã có) |
| Nội dung & nhập liệu | `PaperCard`, `SectionHeader`, `StatusLabel`, `Notice`, `Button`, `LinkButton`, `FormTextField` (đã có) |
| Chọn phân loại / lớp / hạn | `ChoiceGroup` (cần thêm vào `shared/ui` nếu chưa có component dùng chung) |

## Cần từ hợp đồng
Đối chiếu `contracts/openapi.yaml` và `docs/ai/reviews/plan-r3-gemini.md`:
1. **`SessionCredential.accountId` (`contracts/openapi.yaml:12184`):** cần để màn chi tiết vụ việc phân biệt tin nhắn của chính mình (`authorId === currentAccountId` -> `"Bạn"`) với phản hồi từ nhân sự hỗ trợ (`"Bộ phận hỗ trợ"`).
2. **`SupportMessage.audience` (`:12924`) & `SupportCase` thiếu `relatedClassId`, `updatedAt`, `assigneeId` (`:12861`):** `SupportMessage` cần tách `REPORTER_AND_SUPPORT` vs `INTERNAL_SUPPORT` để đảm bảo ghi chú nội bộ không bao giờ lọt ra API `listCaseMessages` trả về cho người dùng (`D09` bước 7).
3. **`GET /support/grant-requests` (list yêu cầu quyền tạm theo vụ việc hoặc cho chủ sở hữu nguồn đang đăng nhập):** hiện chủ sở hữu nguồn (`GS-1`) không có endpoint liệt kê yêu cầu quyền tạm nào đang chờ mình duyệt nếu không đi từ link `grantRequestId` trong thông báo.
4. **Thao tác từ chối yêu cầu quyền tạm (`rejectSupportAccess`):** hiện OpenAPI có trạng thái `REJECTED` trên `SupportGrantRequest` (`:13019`), nhưng chỉ có `approveSupportAccess` (`/approve`), chưa có endpoint để chủ nguồn từ chối yêu cầu quyền tạm (`PLAN-R0.md` 10.2).
5. **Thao tác mở lại vụ việc từ phía người báo cáo (`reopenSupportCase`):** `D09` bước 8 ghi `"PH-A Mở lại vụ việc"`, nhưng trong OpenAPI hiện chỉ có `POST /admin/cases/{caseId}/transition` (`assigned SUPPORT`), chưa có endpoint mở lại dành cho `reporter` ở `COM03`!
6. **`GET /support/grants/{grantId}`:** để chủ sở hữu nguồn xem trạng thái và lấy lại `ETag` hiện hành khi quay lại thu hồi quyền tạm (`revokeSupportAccess`).
7. **Tên học liệu trong `SupportGrantRequest`:** hiện DTO chỉ có `materialVersionId` UUID, thiếu `materialTitle` để chủ nguồn nhận diện ngay tài liệu nào đang được xin quyền tạm (tạm tra thêm `getMaterialVersion`).

## Test cần có
Theo `D09.md` (`features/support/screens/SupportCaseScreen.test.tsx`):
- Tạo vụ việc mới (`createSupportCase`): chọn phân loại, lớp liên quan (từ `listClasses`), nhập mô tả 1–2.000 ký tự, từ chối > 2.000 ký tự nhưng giữ nội dung đang gõ; gửi `Idempotency-Key`.
- Theo dõi vụ việc (`getSupportCase`, `listCaseMessages`) và gửi phản hồi (`appendSupportMessage` gửi `If-Match` và `Idempotency-Key`); không hiển thị ghi chú nội bộ; xử lý `412` giữ text đang gõ.
- Chủ nguồn xem `getSupportGrantRequest`, đồng ý cấp quyền `VIEW_ORIGINAL` ≤ 24h (`approveSupportAccess` qua `ConfirmSheet`), và thu hồi quyền (`revokeSupportAccess` với `ETag` từ response 201).
- Người ngoài vụ việc / người khác chủ nguồn (403/404): từ chối truy cập (`D09` kiểm tra quyền).
- Xử lý `unknown` (5xx -> thử lại cùng `Idempotency-Key`), tải/lỗi/429, nhãn trợ năng và chữ 200%.
