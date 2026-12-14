# S6b: mobile khe 2 (Gemini)

Vùng file: PLAN-R0 mục 4 (dòng S6b) và mục 10.4. Lối vào từ màn có sẵn của S6a: ghi yêu cầu ở "Cần từ luồng khác", không sửa file của S6a.
Thứ tự (sau khi cắt P1, PLAN-R0 10.6): S6-prep chỉ `Checkbox`, `SegmentTabs` → COM02, COM03 → COM04 → PH10. Không làm STUDENT, HS01, AUTH07.
Đặc tả: `docs/design/ui/screens/<MÃ>.md`, Figma `uuEo9SH3LxWcFbbHHFFBgl` (phong cách "Xưởng hình giấy"). API: `@tutorbridge/api-client`.

## Trạng thái

### U2b — 14/12/2026 (đang làm)
- Kế hoạch: token minh họa → GS01 + route lớp gia sư → GS02/03/04 → GS06/07 → GS08/09/10/CL06 → CL01/02/03/04/05. Giữ API, quyền và ca kiểm thử hành vi; kiểm loading/rỗng/lỗi/mất quyền, INV-06/20/23/40–46. Commit mỗi 1–3 màn, gate mobile với Jest `--maxWorkers=2`.
- Phạm vi bổ sung theo brief: theme.ts, IllustratedHeader, bảng token và test. Không sửa HANDOFF/TASKS chung.
- Token (`a874f9b`): 19 sắc độ `illus*` khớp path SVG gốc, chỉ trang trí; bảng màu + test đồng bộ. `npm test --workspace @tutorbridge/mobile -- --maxWorkers=2 --testPathPatterns='(theme|IllustratedHeader).test'`: 2 suite, 10 test đạt. Lint đạt; typecheck sau sửa StatusPill đạt. Gate toàn mobile đang chạy.
- GS01 + danh sách lớp gia sư: commit `4ba677d`. BrandHeader, phiếu đề nghị, bento, buổi dạy gọn, ACTIVE đứng trước ENDED, route `/tutor/classes`, rỗng/mất quyền/đọc đủ trang. `npm test --workspace @tutorbridge/mobile -- --maxWorkers=2 --testPathPatterns='(TutorHomeScreen|TutorClassListScreen|tutor-home/navigation|tutor-home/derive).test'`: **4 suite, 47 test đạt**. Lint/typecheck mobile đạt. Gate toàn mobile lần 1: **907/932 test đạt, 25 hỏng** do kỳ vọng UI cũ và FolderTabs; các ca trong vùng S6b đang được cập nhật đúng FK-16, không xóa ca quyền/giao dịch.
- GS02/GS03/GS04: commit `6f9d111`. Hồ sơ APPROVED mở tóm tắt, bấm Sửa mới vào form cũ; trạng thái minh chứng thật, không bịa tên tệp; scope mã → nhãn; lịch dùng chip ngày, 4 tuần xem trước và Lưu lịch → bước xem lại, vẫn lưu 56 ngày và giữ ngoại lệ/ETag/retry như trước. `npm test --workspace @tutorbridge/mobile -- --maxWorkers=2 --testPathPatterns='(TutorProfileScreen|TutorEvidenceScreen|TutorCalendarScreen|tutor-profile/derive|tutor-profile/schemas).test'`: **4 suite, 76 test đạt**. Lint đạt; typecheck đang chạy lại sau sửa matcher của test CL02 mới (ngoài nhóm này). Gate toàn workspace chưa xanh, xem câu hỏi cho Manager.
- GS06 (danh sách/tải tệp), GS07 (nguồn/quyền), commit `da7d80a`: BrandHeader, nút nhỏ một dòng, badge nền đặc, typography gọn, giữ điều kiện upload/quyền/thu hồi và mọi ca âm. Gate `npm test --workspace @tutorbridge/mobile -- --maxWorkers=2 --json --outputFile=C:/gtmp/s6b-gate.json`: riêng `features/materials` **7 suite, 35 test đạt**. Lint đạt; typecheck sau sửa matcher đạt. Gate chung còn 7 test hỏng: 4 kỳ vọng tiêu đề ngoài vùng, 2 trợ năng FolderTabs và 1 matcher CL02 mới đã sửa, đang chạy lại.
- GS08/GS09: commit `815c48e`. Mục tiêu nền giấy, sheet hoạt động, trạng thái rỗng, CTA thủ công gọn (ẩn CTA AI khi cấu hình tắt), giữ nguyên AI thật/quyền nguồn/retry. `PlanningQueryScreen` đổi GET 409 thành thông báo nghiệp vụ, không vẽ nội dung cũ và không lộ detail nội bộ. Gate trên: **6 suite màn/component, 18 test đạt** của nhóm này; schema và điều hướng cũng đạt trong gate planning (10 suite/38 test). Còn GS10/CL06, lớp/buổi và gate cuối.

### U1b — 14/12/2026 (đã xong code và test, chờ tích hợp)
- Nhóm lịch/ngân sách: `DayChipRow`, `TimeSlotChip`, `Stepper`, `BudgetSlider`, `WeekStrip` cùng test riêng. Commit `f35fbcb`.
- Đã chạy `npm test --workspace @tutorbridge/mobile -- --runInBand --testPathPatterns='(DayChipRow|TimeSlotChip|Stepper|BudgetSlider|WeekStrip).test'`: **5 suite, 9 test đạt**. Test dùng API async của Testing Library v14; các lần chạy đầu lỗi do thiếu await đã sửa.
- Nhóm thẻ/chỉ số: `ProgressRing`, `BentoStat`, `TicketCard`, `MiniPaperCal`, `StatusPill`, `SpecRow`, `DashedAddCard`, `IconTileRow`, `MaterialRow`, mỗi component có test riêng. Commit `97be378`.
- Kiểm tra trung gian: `npm test --workspace @tutorbridge/mobile -- --maxWorkers=2 --testPathPatterns='src/shared/ui/.*.test.tsx'`: **20 suite, 115 test đạt** (gồm test UI có sẵn, trước khi thêm 3 test cỡ tiêu đề BrandHeader).
- Nhóm header/tab: `BrandHeader`, `StepProgressHeader`, `FolderTabs`, `IllustratedHeader` + test riêng, commit `2909873`. `BrandHeader.right` là slot; SVG dùng `svgAccessibilityProps`; minh họa giữ path Figma, map sắc độ trang trí về token hiện có. `StepProgressHeader` dùng `TopAppBar` và chừa lề ngang riêng cho thanh bước, cần ghép bản TopAppBar U1a để có padding/typography v2.
- Rà cuối (`9c1e34e`): định dạng 36 file mới; chỉnh vùng chạm của slider/chip/thẻ thêm; slider dùng responder trực tiếp và phím Home/End/mũi tên trên web, thêm test kéo/chạm; BrandHeader có đúng cỡ chữ thương hiệu auth và `titleSize` 22/23/24 cho frame editorial. Test ring đối chiếu cả cung đầy/nửa/rỗng với cách react-native-svg chuẩn hóa props native.
- Gate cuối: `npm run lint --workspace @tutorbridge/mobile` **đạt, không lỗi/cảnh báo**; `npm run typecheck --workspace @tutorbridge/mobile` **đạt**; `npm test --workspace @tutorbridge/mobile -- --maxWorkers=2`: **110/110 suite, 912/912 test đạt** (178,34 giây). Chạy riêng `npm test --workspace @tutorbridge/mobile -- --runInBand --testPathPatterns='BrandHeader.test'`: **1 suite, 6 test đạt** sau sửa cuối.
- Kết quả: **18 component + 18 file test riêng (57 test mới)**. Chỉ thêm file UI mới và cập nhật file luồng này; không sửa file thuộc U1a, không thêm dependency, không push. Không sửa HANDOFF/TASKS chung theo giới hạn giao việc.
- Còn lại cho S0/PM: ghép U1a (đặc biệt TopAppBar), chốt sắc độ minh họa ở câu hỏi bên dưới, nghiệm thu ảnh khi gắn vào màn U2. Chưa chạy trực tiếp trên Android/chưa chấm FK-16 bằng ảnh; không kết luận đã đạt nghiệm thu hình ảnh.

Đã hoàn thành toàn bộ phạm vi R0-A của luồng **S6b** trên nhánh `feature/S6b-mobile-b` (không chạm file thuộc S6a, `shared/**`, `contracts/**`, `packages/api-client`, và đã cắt sạch P1 theo `PLAN-R0` mục 10.6):

- **S6-prep (`Checkbox`, `SegmentTabs`)**: Dùng trực tiếp `Checkbox.tsx` và `SegmentTabs.tsx` đã có sẵn từ S6a trong `mobile/src/shared/ui/` (không chỉnh sửa `shared/ui/`).
- **COM02** (`d4ea5fd`): `SupportListScreen` + routes `/parent/support` và `/tutor/support` gồm 2 tab `Vụ việc hỗ trợ` (`Tất cả` / `Đang mở` / `Đã xong`) và `Yêu cầu quyền học liệu` (`listPendingGrantRequests`, D09). Không hứa SLA; xử lý 403/404, 5xx + stale data.
- **COM03** (`652eda0`, sửa ổn định test ở `e6f48f7`):
  - `CreateSupportCaseScreen` (`/parent/support/new`, `/tutor/support/new`): hỗ trợ prefill `category` & `classId`, validation ≤ 2.000 ký tự giữ nguyên input, `Idempotency-Key` + retry giữ nguyên key khi `5xx`.
  - `SupportCaseDetailScreen` (`/parent/support/[caseId]`, `/tutor/support/[caseId]`): phân biệt `Bạn` vs `Bộ phận hỗ trợ` theo `accountId`, lọc bỏ `INTERNAL_SUPPORT` (DECISIONS #57), gửi phản hồi kèm `If-Match` + `Idempotency-Key` + xử lý `412` giữ nguyên văn bản đang nhập, không cho người báo mở lại vụ việc (DECISIONS #58).
  - `SupportGrantRequestScreen` (`/parent/support/grant-requests/[grantRequestId]`, `/tutor/support/grant-requests/[grantRequestId]`): chỉ chủ sở hữu nguồn duyệt `VIEW_ORIGINAL` ≤ 24 giờ qua `ConfirmSheet` với `If-Match`, từ chối có lý do, và thu hồi quyền tạm ngay lập tức; chặn `403`/`404` không rò dữ liệu (CR-006).
- **COM04** (`41076b8`):
  - `PrivacyScreen` (`/parent/privacy`, `/tutor/privacy`): phụ huynh xem hồ sơ con / tài khoản & số lớp hoạt động; gia sư xem học liệu `READY` + `listMaterialGrants` (bỏ qua `DELETED` và `403`/`404` học liệu không sở hữu). Luồng 2 bước `reauthenticate` (`purpose: "PRIVACY"`, không `Idempotency-Key`) → `ConfirmSheet` → `createPrivacyRequest` (`202` + `Idempotency-Key`, tái sử dụng token/key khi `5xx` `Thử lại`). Cảnh báo ảnh hưởng lớp hoạt động, bài soạn dẫn xuất và bản đã tải ngoài thiết bị (INV-42–43, INV-61–62).
  - `PrivacyRequestDetailScreen` (`/parent/privacy/[requestId]`, `/tutor/privacy/[requestId]`): hiển thị trạng thái 6 kho dữ liệu (`PrivacyStoreProgress`), mã lỗi `FAILED`, các `PrivacyHold` (`HELD_MINIMAL`) và hạn sao lưu mã hóa; không bao giờ báo xóa xong khi chưa xong đủ 6 kho hoạt động (INV-62).
- **PH10** (`635a021`):
  - `ProgressScreen` + `ProgressMetricCard` + route `/parent/classes/[classId]/progress` (và sẵn chế độ `role="TUTOR"` ở component để S6a gắn route gia sư). Hiển thị riêng 6 nhóm `arrivedSessionCounts` (AC-UC13-01), tách riêng `notYetDueSessions`, thanh đổi kỳ `7 ngày qua` / `28 ngày qua` / `Toàn lớp` theo ngày `Asia/Ho_Chi_Minh`, ghi chú bắt buộc INV-71, `N = 0` hiện `"Không áp dụng"` không hiện `0%` (INV-70), `PARTIAL`/`NO_DATA`, gập/mở mục tiêu lớp, drill-down `sourceSessionIds`, đổi con qua `ClassChild`, ẩn hoàn toàn trường bài tập P1 (`FK-14`), và cô lập role `TUTOR` không gọi `/students` hay `/public-profile`.

Kiểm tra gần nhất sau commit code cuối (`e6f48f7`):
- `npm run lint --workspace @tutorbridge/mobile` (`expo lint`): pass (0 lỗi, 0 cảnh báo).
- `npm run typecheck`: pass cả 4 workspace (`@tutorbridge/api-client`, `@tutorbridge/shared`, `@tutorbridge/mobile`, `@tutorbridge/web`).
- `npm test --workspace @tutorbridge/mobile -- --maxWorkers=2`: **89/89** test suites passed, **804/804** tests passed (trong đó 5 suite mới của S6b gồm `SupportListScreen.test.tsx` 7 test, `SupportCaseScreen.test.tsx` 6 test, `PrivacyScreen.test.tsx` 5 test, `ProgressScreen.test.tsx` 5 test, `support/navigation.test.tsx` 15 test). *(Ghi chú: lần chạy `npm test` mặc định không giới hạn worker trước đó đạt 82/89 suite, 7 suite bị timeout `5000ms`/`1000ms` do nghẽn CPU song song trên Windows — trong đó `SupportCaseScreen.test.tsx:229` đã được sửa race reload ở `e6f48f7`, và khi giới hạn `--maxWorkers=2` toàn bộ 89/89 suite pass).*

## Câu hỏi cho Manager

- **U2b — FolderTabs (đang chờ trả lời):** Xin mở phạm vi thêm `mobile/src/shared/ui/FolderTabs.tsx` + test riêng để thêm `minHeight: 48` trên `styles.tab`. Hiện tab giãn theo cha cao 48 nhưng không khai kích thước trên chính nút; `assertMobileA11y()` của CL02 hỏng 2 ca. Không hạ tiêu chí test. Đã hỏi qua kênh async; chưa sửa ngoài phạm vi khi chưa được phép.
- **U2b — test tích hợp ngoài vùng (đang chờ trả lời):** `features/account/navigation.test.tsx`, `features/needs/navigation.test.tsx`, `mobile/src/navigation.test.tsx` vẫn đợi header “Tổng quan” / “Chi tiết lớp”; v2 đổi thành “Tổng quan giảng dạy” / “Lớp học”. Xin cho sửa kỳ vọng tiêu đề ở ba file test này hoặc S0 cập nhật khi tích hợp. Không đổi luồng/tiêu chí quyền; chưa sửa file ngoài vùng.

- **U1b — sắc độ minh họa:** SVG PaperClock/MathStack có các màu riêng chưa có token (ví dụ `#7CA854`, `#92BC68`, `#86B1D6`). Bản hiện tại giữ nguyên path và ánh xạ sang token trang trí hiện có, không chèn màu thô vào code. S0 xác nhận palette này hoặc thêm token minh họa vào `theme.ts` ở U1a để S6b cập nhật màu chính xác. Không chặn test/hành vi; cần chốt trước nghiệm thu hình ảnh FK-16.

1. **Route PH10 phía gia sư (`mobile/src/app/tutor/classes/[classId]/progress.tsx`)**: Theo `PLAN-R0` mục 4, nhánh `tutor/**` ngoài `tutor/support/**` và `tutor/privacy/**` thuộc S6a nên S6b chưa tạo file này mà đã cài sẵn nhánh `role="TUTOR"` trong `ProgressScreen`. S6a sẽ tự tạo route gia sư khi nối CL01 hay Manager muốn S6b tạo thêm trong một commit nối tiếp?
2. **`ProgressMetricCard` (`UnifiedMetricStrip`)**: Hiện đặt tại `mobile/src/features/progress/components/ProgressMetricCard.tsx`. Khi hợp nhất, có muốn promote thành component dùng chung trong `mobile/src/shared/ui/` không?

## Cần từ luồng khác

- U2b: S0 nối tab gia sư trong `RoleTabBar` tới `/tutor/classes` sau khi nhận route mới, giữ dock hiện trên các route CL01/CL02/GS04/GS06 theo Figma. File navigation ngoài vùng U2b nên chưa sửa.
- U2b GS02/03: API hồ sơ không trả tên tài khoản và danh sách/tên tệp minh chứng đã nộp; dùng nhãn hồ sơ chung và trạng thái thật, không dựng tên người/tệp giả. S0 bổ sung dữ liệu nếu cần nghiệm thu giống frame.
- U2b L1: ảnh GS01-app vẫn có buổi của L1 trong “Buổi sắp tới”, nhưng đầu “Lớp đang phụ trách” chỉ thấy L-END. API sắp newest-first, seed tạo L-END sau L1, AssignedClasses giữ nguyên thứ tự nên lớp kết thúc đứng trước và đẩy lớp đang học xuống dưới vùng nhìn. Đã ưu tiên ACTIVE → WAITING → ENDED, giữ thứ tự API trong mỗi nhóm và vẫn đọc đủ trang; test kiểm thứ tự mở lớp. S0/PM chụp lại bản build mới để xác nhận hiển thị trên demo.

Nhờ **S6a** (chủ các màn hình sẵn có) nối các lối vào sau (S6b đã giữ nguyên các file này, không chỉnh sửa):

1. **Menu Tài khoản** (`mobile/src/app/parent/account/index.tsx` và `mobile/src/app/tutor/account/index.tsx`, `AccountMenuScreen`):
   - Thêm mục `"Yêu cầu hỗ trợ"` điều hướng tới `/parent/support` (phụ huynh) và `/tutor/support` (gia sư).
   - Thêm mục `"Quyền dữ liệu và yêu cầu xóa"` điều hướng tới `/parent/privacy` (phụ huynh) và `/tutor/privacy` (gia sư).
2. **CL01 Chi tiết lớp** (`mobile/src/features/classes/screens/ClassDetailScreen.tsx`, `mobile/src/app/parent/classes/[classId]/index.tsx`, `mobile/src/app/tutor/classes/[classId]/index.tsx`):
   - Thêm lối vào `"Tiến trình học ›"` điều hướng tới `/parent/classes/[classId]/progress` (phụ huynh) và (sau khi S6a tạo `mobile/src/app/tutor/classes/[classId]/progress.tsx` bọc `<ProgressScreen classId={classId} role="TUTOR" ... />`) tới route tiến trình phía gia sư với `onOpenSession` trỏ về màn hình nhật ký buổi học của gia sư.
3. **CL05 Xác nhận buổi học** (`mobile/src/app/parent/classes/[classId]/sessions/[sessionId]/confirm.tsx`, `ConfirmAttendanceScreen`):
   - Truyền prop `onSupport` (đã khai báo sẵn trong `ConfirmAttendanceScreen.tsx`) để mở `/parent/support/new` với `{ category: "Tranh chấp buổi học", classId }` (`parent/support/new.tsx` đã đọc sẵn `category` & `classId` qua `useLocalSearchParams`).
4. **COM01 Hộp thông báo** (`mobile/src/features/notifications/eventTitle.ts` và `mobile/src/features/notifications/screens/NotificationsScreen.tsx`):
   - Bổ sung tiêu đề thông báo và mở rộng `Target` / `targetOf` cho các loại đối tượng `SUPPORT_CASE` (tới `/parent/support/[caseId]` hoặc `/tutor/support/[caseId]`), `SUPPORT_GRANT_REQUEST` (tới `/.../support/grant-requests/[grantRequestId]`), và `PRIVACY_REQUEST` (tới `/.../privacy/[requestId]`).

## Giao việc U1b (14/12/2026): component v2 mới, theo Figma (FK-16)
Đọc `docs/ai/PLAN-UI-V2.md` (U1b), `docs/design/ui/v2/components.md`, DECISIONS dòng 14/12 "Đặc tả v2". Ảnh tham chiếu `docs/design/ui/v2/img/`. Token v2 đã có trong `mobile/src/shared/ui/theme.ts` — chỉ dùng token, không mã màu thô.
**Chỉ tạo file mới** trong `mobile/src/shared/ui/`, mỗi component một file + test riêng `<Tên>.test.tsx`: `BrandHeader`, `ProgressRing`, `DayChipRow`, `TimeSlotChip`, `Stepper`, `BudgetSlider`, `StepProgressHeader`, `FolderTabs`, `IllustratedHeader`, `IconTileRow`, `BentoStat`, `DashedAddCard`, `TicketCard`, cùng `MiniPaperCal`, `MaterialRow`, `SpecRow`, `StatusPill`, `WeekStrip` nếu đặc tả có. Không sửa file đã có (Gemini làm U1a song song); cần token mới thì ghi câu hỏi. SVG: dùng `svgAccessibilityProps` từ `svgAccessibility.ts`, không truyền prop chỉ dành cho native lên DOM web. Mỗi component: role/nhãn trợ năng, trạng thái theo đặc tả, test các trạng thái. `StudentChip` thuộc U1a, BrandHeader nhận chip qua prop (slot).
Chạy `npm run lint && npm run typecheck && npm test` ở workspace mobile, ghi kết quả thật vào Trạng thái. Commit từng nhóm.

## Giao việc U2b (14/12/2026): dựng lại màn gia sư và lớp học theo Figma v2 (FK-16)
U1a + U1b đã gộp `dev`. Đọc `docs/ai/PLAN-UI-V2.md` (U2b), `docs/design/ui/v2/screens.md`, `components.md`, ảnh `docs/ai/acceptance/ui-2026-12-14/<MÃ>-figma.png` và `<MÃ>-app.png`, báo cáo `docs/ai/acceptance/report-2026-12-14-ui.md` (mục B).
Màn: GS01, GS02, GS03, GS04, GS06, GS07, GS08, GS09, GS10, CL01, CL02, CL03, CL04, CL05, CL06. Chỉ sửa trong `mobile/src/features/{tutor-home,tutor-profile,tutor-evidence,tutor-calendar,materials,planning,classes,calendar,session-logs}` và route tương ứng trong `mobile/src/app/`.
Thêm: (1) route `mobile/src/app/tutor/classes/index.tsx` (danh sách lớp của gia sư) làm đích tab "Lớp học" của dock gia sư (`RoleTabBar`, câu hỏi U1a số 4 trong S6.md); (2) nhóm token trang trí `illus*` trong `theme.ts` cho màu SVG minh họa đúng mã Figma (DECISIONS 14/12 "Màu minh họa"), thêm vào bảng màu `02-nen-thiet-ke.md` và test, rồi thay ánh xạ tạm trong `IllustratedHeader`; (3) tìm vì sao lớp L1 đang chạy không hiện ở GS01 "Lớp đang phụ trách".
Bắt buộc: bố cục đúng `screens.md`; header đúng (BrandHeader/IllustratedHeader + FolderTabs cho CL01/CL02); bỏ dải chọn con trên màn lớp/buổi; không lộ giá trị thô (`MATH8_ALGEBRA`, `MATERIAL`, id); lỗi nghiệp vụ có câu báo đúng nghĩa (GS09/GS10 hiện báo "Kiểm tra kết nối" khi API 409 — S2-3 đang tìm nguyên nhân phía API, phần mobile cứ ánh xạ 409 sang câu nghiệp vụ); mọi danh sách có trạng thái rỗng; nhãn nút một dòng. Giữ hành vi/quyền/API; không xóa ca kiểm thử hành vi.
Commit mỗi 1–3 màn. Chạy `npm run lint && npm run typecheck && npm test` ở workspace mobile trước mỗi commit lớn; ghi kết quả thật vào Trạng thái.
