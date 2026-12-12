# COM04 Quyền dữ liệu và yêu cầu xóa

- **Trạng thái thiết kế:** Đề xuất đặc tả W0-9 (chờ Manager duyệt; chưa vẽ Figma riêng, dùng hệ v2 "Xưởng hình giấy")
- **Version Figma:** Chưa có frame riêng (dùng token & component v2 `87:2`)
- **Kênh:** Android, phụ huynh và gia sư
- **Route (đề xuất):**
  - Phụ huynh: `/parent/privacy` và chi tiết `/parent/privacy/[requestId]` (lối vào từ màn Tài khoản `/parent/account`)
  - Gia sư: `/tutor/privacy` và chi tiết `/tutor/privacy/[requestId]` (lối vào từ màn Tài khoản `/tutor/account`)
- **Luồng việc:** S6b (theo `PLAN-R0.md` mục 10.4 và 10.6; phạm vi P0 sau khi cắt P1 phần liên kết học sinh)
- **Căn cứ:** UC16; FR-42, FR-37; AC-UC16-01 đến AC-UC16-03; BR08; INV-04, INV-20, INV-42, INV-43, INV-61, INV-62; `FK-14` (`PLAN-R0.md` 10.6 cắt P1 `revokeStudentLink`); [03-man-hinh.md](../../03-man-hinh.md) COM04; [f06-ho-tro-thu-hoi-xoa.md](../../f06-ho-tro-thu-hoi-xoa.md); [03-ma-tran-quyen.md](../../../baseline/03-ma-tran-quyen.md); [D10](../../../ai/acceptance/D10.md)
- **API:** `listStudents` (phụ huynh), `listClasses`, `listMaterials` (gia sư), `listMaterialGrants` (gia sư), `revokeMaterial` (gia sư), `reauthenticate`, `createPrivacyRequest`, `listPrivacyRequests`, `getPrivacyRequest`

## Mục đích, ai dùng và quyền
- **Mục đích:** Giúp phụ huynh và gia sư xem các đối tượng dữ liệu và quyền đang có trong phạm vi quản lý của mình; thực hiện thu hồi quyền học liệu (gia sư) hoặc gửi yêu cầu xóa dữ liệu hợp lệ (xóa phiên bản học liệu, xóa hồ sơ con, hoặc xóa toàn bộ tài khoản) sau khi xác thực lại mật khẩu; theo dõi mã xử lý và tiến độ xóa từng kho theo chính sách BR08 mà không hiểu nhầm ẩn giao diện là đã xóa xong (`INV-62`).
- **Ai dùng và quyền:**
  - **Phụ huynh (`PARENT`):** xem hồ sơ con (`listStudents`) và lớp đang học (`listClasses`); gửi yêu cầu xóa hồ sơ con (`scope: "STUDENT"`, `subjectId: studentId`) hoặc xóa tài khoản của chính mình (`scope: "ACCOUNT"`). *(Phần thu hồi tài khoản học sinh qua `revokeStudentLink` thuộc P1 đã cắt theo `FK-14`.)*
  - **Gia sư (`TUTOR`):** xem các lớp phụ trách (`listClasses`), học liệu đã tải (`listMaterials`) và quyền đã cấp (`listMaterialGrants`); thu hồi nhanh học liệu (`revokeMaterial`) hoặc gửi yêu cầu xóa phiên bản học liệu (`scope: "MATERIAL_VERSION"`, `subjectId: materialVersionId`) hoặc xóa tài khoản của chính mình (`scope: "ACCOUNT"`).
  - **Học sinh (P1 đã cắt):** không tự gửi yêu cầu xóa; nếu có cũng phải qua phụ huynh (`03-man-hinh.md`, `03-ma-tran-quyen.md`).
  - **Người ngoài quyền:** gửi xóa đối tượng của người/gia đình khác bị từ chối `403`/`404` (`AC-UC16-01`, `D10`).
  - **Xác thực nhạy cảm:** mọi yêu cầu xóa (`createPrivacyRequest`) bắt buộc phải gọi `reauthenticate` (`purpose: "PRIVACY"`) để lấy `reauthToken` còn hạn trước khi gửi.

## Dữ liệu hiển thị
| Khối | Schema (`contracts/openapi.yaml`) | Trường dùng | Ghi chú |
|---|---|---|---|
| Dữ liệu & quyền hiện có (Phụ huynh) | `Student`, `ClassListItem` | `Student.id`, `displayName`, `grade`; `Class.id`, `state` (`WAITING\|ACTIVE\|ENDED`) | Cảnh báo tác động nếu xóa tài khoản khi có lớp đang `WAITING`/`ACTIVE` |
| Dữ liệu & quyền hiện có (Gia sư) | `MaterialVersion`, `Grant`, `ClassListItem` | `MaterialVersion.id`, `title`, `state`, `version`; `Grant.audience`, `capability`, `expiresAt` | Cho thấy ai đang có quyền trên từng học liệu; thu hồi/xóa làm ẩn bản soạn dẫn xuất |
| Danh sách yêu cầu xóa | `PrivacyRequestPage`, `PrivacyRequest` | `id` (mã theo dõi), `state` (`BLOCKED_PENDING_PURGE \| PURGING \| PARTIAL_FAILURE \| ACTIVE_STORES_PURGED \| CLOSED`), `requestedAt`, `blockedAt`, `activeDueAt` (hạn 7 ngày), `backupExpiryAt` (hạn backup 7 ngày \| null), `stores: PrivacyStoreProgress[]`, `revision` | Không có trạng thái nào báo "Đã xóa xong" khi còn kho ở `PENDING`/`RUNNING`/`FAILED`/`HELD_MINIMAL` |
| Chi tiết 6 kho xóa | `PrivacyStoreProgress` | `store` (`DB_CONTENT \| OBJECTS_AND_VERSIONS \| SEGMENTS \| RETRIEVAL_INDEX \| CACHE \| DERIVATIVES`), `state` (`PENDING \| RUNNING \| SUCCEEDED \| FAILED \| HELD_MINIMAL`), `lastErrorCode` | Giải thích rõ tiến độ từng kho |

## Bố cục
### 1. Màn chính Quyền dữ liệu & yêu cầu xóa (`/parent/privacy` | `/tutor/privacy`)
| Khối | Component (`mobile/src/shared/ui/`) | Nội dung | Ghi chú |
|---|---|---|---|
| Thanh trên | `TopAppBar` | "Quyền dữ liệu và yêu cầu xóa", nút quay lại | |
| Giới hạn xóa (luôn rõ) | `Notice` (`info`) | "Yêu cầu xóa hợp lệ chặn quyền truy cập ngay lập tức và xóa dữ liệu trên các kho máy chủ trong tối đa 7 ngày. Bản học liệu hoặc tệp đã tải về thiết bị bên ngoài trước đó không thể xóa cưỡng chế từ máy chủ." | Theo `UC16`, `BR08`, `D10` |
| Dữ liệu và quyền của bạn | `SectionHeader` + `PaperCard` | **Phụ huynh:** danh sách hồ sơ con + số lớp hoạt động, nút **"Yêu cầu xóa hồ sơ con ›"**; nút **"Yêu cầu xóa tài khoản của tôi ›"**. **Gia sư:** danh sách học liệu theo lớp + quyền đã cấp, nút **"Yêu cầu xóa học liệu ›"** (và lối tắt mở GS07 thu hồi); nút **"Yêu cầu xóa tài khoản của tôi ›"** | (Ghi chú vùng P1 đã cắt: chưa có mục liên kết tài khoản học sinh) |
| Danh sách yêu cầu đã gửi | `SectionHeader` + `PaperCard` + `StatusLabel` | Mã theo dõi (`#<mã ngắn>`), `StatusLabel` trạng thái, thời điểm gửi (`requestedAt`), hạn hoàn tất kho hoạt động (`activeDueAt`), nút **"Theo dõi chi tiết ›"** + nút "Xem thêm" (`cursor`) | Rỗng: "Bạn chưa gửi yêu cầu xóa dữ liệu nào." |

### 2. Luồng xác nhận phạm vi & xác thực lại (Sheet / Màn con tạo yêu cầu)
- Tóm tắt đối tượng sắp xóa (`ACCOUNT`, `STUDENT`, hoặc `MATERIAL_VERSION`).
- Khối cảnh báo tác động:
  - Chặn mọi quyền truy cập mới ngay khi gửi (`AC-UC16-02`).
  - **Với `MATERIAL_VERSION`:** mọi bản soạn đã công bố có dùng nguồn này sẽ bị tạm ẩn ngay với phụ huynh cho tới khi gia sư bỏ nguồn và công bố lại (`AC-UC16-03`); bản đã tải về máy trước đó không xóa cưỡng chế được.
  - **Với `ACCOUNT` (nếu có lớp `WAITING`/`ACTIVE`):** hệ thống sẽ tự động kết thúc các lớp đang hoạt động, hủy các buổi tương lai, giải phóng lịch và thông báo cho bên kia (`UC16` ngoại lệ, `D10` bước 8).
- Ô nhập **Mật khẩu hiện tại** (`FormTextField` `secureTextEntry`) -> nút **"Xác nhận yêu cầu xóa"** (`reauthenticate(PRIVACY)` → `createPrivacyRequest`). Có `ConfirmSheet` xác nhận cuối trước khi gửi lệnh.

### 3. Màn Chi tiết theo dõi yêu cầu xóa (`/privacy/[requestId]`)
- Mã theo dõi đầy đủ `PrivacyRequest.id`, `StatusLabel` trạng thái, các mốc thời gian (`requestedAt`, `blockedAt`, `activeDueAt`, `backupExpiryAt`).
- Danh sách **6 kho dữ liệu** (`DB_CONTENT`, `OBJECTS_AND_VERSIONS`, `SEGMENTS`, `RETRIEVAL_INDEX`, `CACHE`, `DERIVATIVES`) với `StatusLabel` từng kho và thông báo nếu có kho ở `HELD_MINIMAL` (giữ tối thiểu do tranh chấp) hoặc `FAILED`.

## Thao tác và hợp đồng API
- **Đọc:**
  - `listStudents` (phụ huynh), `listClasses`, `listMaterials` (gia sư), `listMaterialGrants` (gia sư).
  - `listPrivacyRequests` (`GET /privacy/requests?limit=50&cursor=...`).
  - `getPrivacyRequest` (`GET /privacy/requests/{requestId}`).
- **Ghi:**
  1. `reauthenticate` (`POST /auth/reauth`, không gửi `Idempotency-Key`, body `{ password, purpose: "PRIVACY" }`): trả `ReauthResult` (`reauthToken`, `expiresAt`). Nếu sai mật khẩu -> hiện lỗi tại ô mật khẩu.
  2. `createPrivacyRequest` (`POST /privacy/requests`, bắt buộc `Idempotency-Key`, body `PrivacyRequestInput`: `{ scope, subjectId, reauthToken }`): trả **202 `PrivacyRequest`**. Điều hướng tới chi tiết `/privacy/[requestId]` và làm mới danh sách.
  - *Lưu ý kỹ thuật `reauthToken` khi `unknown` outcome (5xx):* nếu `createPrivacyRequest` gặp 5xx không rõ kết quả, bấm "Thử lại" tái sử dụng cùng `Idempotency-Key` (với `reauthToken` đã có hoặc hướng dẫn xác thực lại nếu token hết hạn).

## Trạng thái
| Trạng thái | Hiển thị & Câu chữ |
|---|---|
| Đang tải / Rỗng (chưa có yêu cầu xóa) | Bộ khung `QueryScreen`; danh sách yêu cầu rỗng: "Bạn chưa có yêu cầu xóa dữ liệu nào." |
| Đã gửi yêu cầu (`BLOCKED_PENDING_PURGE` / `PURGING`) | Notice info: "Đã chặn quyền truy cập và ghi nhận yêu cầu `#<mã>`. Hệ thống đang xóa dữ liệu trên các kho hoạt động (hạn dự kiến `<activeDueAt>`)." |
| Lỗi một phần (`PARTIAL_FAILURE`) | Notice warning: "Một số kho chưa xóa xong và sẽ được bộ phận kỹ thuật xử lý tiếp. Quyền truy cập dữ liệu của bạn vẫn đang bị chặn." |
| Giữ tối thiểu (có kho `HELD_MINIMAL`) | Notice warning: "Một phần dữ liệu tối thiểu đang được giữ tạm thời phục vụ giải quyết tranh chấp. Quyền truy cập người dùng vẫn bị chặn." |
| Hoàn tất kho hoạt động (`ACTIVE_STORES_PURGED` / `CLOSED`) | `StatusLabel` success ("Đã xóa kho hoạt động" / "Đã hoàn tất"), nêu rõ mốc hết hạn sao lưu mã hóa (`backupExpiryAt`) nếu có |
| Dữ liệu cũ / Lỗi trường / Lỗi hệ thống / Mất quyền (403) / Không tìm thấy (404) / 429 / 401 / Chưa rõ kết quả | Theo khung chung [04](../04-trang-thai-cau-chu.md) (`QueryScreen`, `CommandStatus`) |
| Chữ 200% | Cuộn dọc đủ 6 kho, cảnh báo tác động và nút xác nhận trên `ConfirmSheet` luôn thấy và bấm được |

## Câu chữ
| Vị trí | Chuỗi |
|---|---|
| Tiêu đề | Quyền dữ liệu và yêu cầu xóa |
| Nhãn `PrivacyRequest.state` | `BLOCKED_PENDING_PURGE`: "Đã chặn quyền · chờ xóa" (`info`) · `PURGING`: "Đang xóa các kho" (`info`) · `PARTIAL_FAILURE`: "Lỗi ở một số kho" (`warning`) · `ACTIVE_STORES_PURGED`: "Đã xóa kho hoạt động" (`success`) · `CLOSED`: "Đã đóng hoàn tất" (`success`) |
| Tên 6 kho (`PrivacyStoreProgress.store`) | `DB_CONTENT`: "Cơ sở dữ liệu nội dung" · `OBJECTS_AND_VERSIONS`: "Kho tệp gốc và phiên bản" · `SEGMENTS`: "Đoạn văn bản đã trích xuất" · `RETRIEVAL_INDEX`: "Chỉ mục tìm kiếm và embedding" · `CACHE`: "Bộ nhớ đệm" · `DERIVATIVES`: "Nội dung dẫn xuất và bài soạn" |
| Trạng thái từng kho | `PENDING`: "Chờ xử lý" (`neutral`) · `RUNNING`: "Đang xóa" (`info`) · `SUCCEEDED`: "Đã xóa" (`success`) · `FAILED`: "Chưa xóa được" (`danger`) · `HELD_MINIMAL`: "Giữ tối thiểu theo tranh chấp" (`warning`) |
| Cảnh báo giới hạn | Bản đã tải về thiết bị bên ngoài trước khi thu hồi hoặc xóa không thể bị máy chủ xóa cưỡng chế. |
| Cảnh báo lớp hoạt động | Tài khoản đang có `<n>` lớp học hoạt động. Khi xác nhận xóa tài khoản, hệ thống sẽ kết thúc các lớp này, hủy lịch tương lai và thông báo cho phía còn lại. |
| Mật khẩu xác thực lại | Mật khẩu hiện tại để xác thực lại · gợi ý "Bắt buộc nhập lại mật khẩu trước khi gửi yêu cầu xóa dữ liệu." |
| Nút | Yêu cầu xóa hồ sơ con › · Yêu cầu xóa học liệu › · Yêu cầu xóa tài khoản của tôi › · Xác nhận yêu cầu xóa |

## Ca dữ liệu xấu nhất
- Tài khoản gia sư có tới 20 học liệu/lớp × nhiều lớp, hoặc phụ huynh có tối đa 10 hồ sơ con (CR-015) kèm nhiều lớp đang `ACTIVE` + 50 yêu cầu xóa: danh sách phân trang theo `cursor`, không khóa màn hình, tên con/tên học liệu dài 100–200 ký tự tự xuống dòng.
- Yêu cầu có 1 hoặc nhiều kho ở trạng thái `FAILED` kèm `lastErrorCode`, hoặc `HELD_MINIMAL`, cùng `backupExpiryAt = null`: hiển thị rõ từng kho mà không bao giờ gắn nhãn "Đã xóa hoàn toàn".
- Nhập sai mật khẩu khi `reauthenticate`, hoặc mất mạng đúng lúc `createPrivacyRequest` sau khi `reauthenticate` đã thành công: giữ nguyên lựa chọn phạm vi, cho thử lại đúng `Idempotency-Key`.

## Ánh xạ sang code
| Thành phần | Mobile (`mobile/src/shared/ui/`) |
|---|---|
| Khung & điều hướng | `QueryScreen`, `TopAppBar`, `StickyActionBar`, `ConfirmSheet`, `CommandStatus` (đã có) |
| Nội dung & nhập liệu | `PaperCard`, `SectionHeader`, `StatusLabel`, `Notice`, `Button`, `LinkButton`, `FormTextField` (đã có) |

## Cần từ hợp đồng
Đối chiếu `contracts/openapi.yaml` và `docs/ai/reviews/plan-r3-gemini.md`:
1. **`SessionCredential.accountId` (`contracts/openapi.yaml:12184`):** Hiện phiên mobile thiếu `accountId`, trong khi `createPrivacyRequest` với `scope: "ACCOUNT"` bắt buộc gửi `subjectId: uuid` (chính là `accountId` của người gọi!). (`PLAN-R0.md` 10.2).
2. **`PrivacyRequest.scope`, `subjectId`, `requesterId` (`:13127`):** Hiện `PrivacyRequest` trả về không có 3 trường này! Ở danh sách `listPrivacyRequests` và chi tiết `getPrivacyRequest`, giao diện không biết yêu cầu đó đang xóa tài khoản, hồ sơ con nào hay học liệu nào (`PLAN-R0.md` 10.2, `plan-r3-codex.md`).
3. **Thông tin `PrivacyHold` trên `getPrivacyRequest` (hoặc `GET /privacy/requests/{requestId}/holds`):** Khi có kho ở trạng thái `HELD_MINIMAL` (giữ tối thiểu vì tranh chấp), `UC16` và `BR08` yêu cầu thông báo riêng lý do (`reason`), phạm vi giữ (`minimalScope`) và ngày rà lại tối đa 30 ngày (`reviewAt`) cho người dùng, nhưng hiện chưa có API đọc `PrivacyHold`.

## Test cần có
Theo `D10.md` (`features/data-rights/screens/DataRightsScreen.test.tsx`):
- Phụ huynh xem danh sách con và cảnh báo lớp hoạt động; gửi yêu cầu xóa hồ sơ con (`STUDENT`) và xóa tài khoản (`ACCOUNT`), đi qua `reauthenticate(PRIVACY)` -> `createPrivacyRequest` (202) với `Idempotency-Key`.
- Gia sư xem học liệu và quyền đã cấp (`listMaterials`, `listMaterialGrants`), gửi yêu cầu xóa học liệu (`MATERIAL_VERSION`), hiển thị cảnh báo ẩn bản công bố dẫn xuất (`AC-UC16-03`) và giới hạn bản đã tải trên thiết bị (`D10`).
- Chi tiết yêu cầu xóa (`getPrivacyRequest`) hiển thị đúng 6 kho và `HELD_MINIMAL` / `FAILED` / `ACTIVE_STORES_PURGED` mà không báo xong sớm (`INV-62`).
- Ca lỗi: sai mật khẩu ở `reauthenticate`, 403/404 đối tượng ngoài quyền (`AC-UC16-01`), `unknown` outcome khi gửi yêu cầu (thử lại giữ `Idempotency-Key`).
- Chưa dựng phần thu hồi liên kết học sinh P1 (`FK-14`); kiểm tra nhãn trợ năng và cỡ chữ 200%.
