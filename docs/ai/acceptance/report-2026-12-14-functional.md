# Báo cáo nghiệm thu chức năng R0 (bản P0 theo FK-14), 14/12/2026

Người lập: PM nghiệm thu (agent), Manager lưu lại. Nhánh `dev` tại `4e04478`. Môi trường demo: backend `:8080` (đã seed), Expo web `:8081`, web quản trị `:3001`. Kịch bản: `docs/ai/acceptance/D01–D12.md`; riêng D09, D10 lấy bản mới ở worktree `pm-acceptance-50f51e`.

Đây là bản P0, không gọi là R0 đầy đủ (FK-14, PLAN-R0 mục 11.1). Luồng nào chỉ chạy qua API (smoke) mà chưa có biên bản chạy tay trên giao diện thì chỉ ghi **ĐẠT MỘT PHẦN**.

## Tóm tắt

| Luồng | Kết luận | Bằng chứng | Ghi chú |
|---|---|---|---|
| D01 | ĐẠT MỘT PHẦN | Smoke 2/2; đăng nhập đủ 9 vai, quản trị có TOTP | Chưa chạy tay Android; chưa chạy AD01/AD03/AD04 với backend thật |
| D02 | ĐẠT MỘT PHẦN | Smoke 1/1, `AcceptOfferConcurrencyTest` | Điểm S bị cắt; chưa chạy giao diện |
| D03 | ĐẠT MỘT PHẦN | Smoke 2/2 | Chỉ kiểm trên nguồn seed READY; worker trích xuất không chạy, đường tải tệp thật chưa kiểm |
| D04 | ĐẠT MỘT PHẦN (thủ công); phần AI chưa nghiệm thu | Smoke 1/1 sau khi sửa script | 422 là lỗi script; chưa có adapter nhà cung cấp AI |
| D05 | ĐẠT MỘT PHẦN | Smoke 2/2 | Chưa chạy giao diện |
| D06 | ĐẠT MỘT PHẦN | Smoke 1/1 | Chưa chạy giao diện |
| D07 | BỊ CẮT | FK-14 | 14 thao tác UC12 không có controller, đúng phạm vi |
| D08 | ĐẠT MỘT PHẦN | Smoke 2/2 | Ảnh mới chụp trên Expo web, chưa phải Android |
| D09 | **KHÔNG ĐẠT** | Smoke 1/3 | `GET /admin/audit` không có controller (lỗi sản phẩm); VIEW_ORIGINAL 503 vì nguồn seed là DOCX (lỗi dữ liệu demo) |
| D10 | **KHÔNG ĐẠT** | Smoke 0/1 | Backend từ chối scope `STUDENT` (422); `retryPrivacyStores` chưa có controller |
| D11 | BỊ CẮT | FK-14 | 4 thao tác lời mời không có controller, đúng phạm vi |
| D12 | ĐẠT MỘT PHẦN | Smoke 1/1 | Chưa đo độ trễ thông báo |

Kết quả smoke:
- Smoke gốc: 12/16 bước đạt.
- Smoke sau khi PM sửa 3 lỗi script (trên bản sao, repo không đổi): 13/16 bước đạt.

**Tổng điểm: khoảng 66%** (backend 88, mobile 71, web 62, AI 40, nghiệm thu 30). Cách tính ở cuối báo cáo.

## Đạt

Các mục sau có bằng chứng chạy thật trên môi trường demo ngày 14/12.

- **Đăng nhập:** đủ 9 vai; vai quản trị có MFA.
- **D01:**
  - Tạo hồ sơ con và hồ sơ gia sư; gia đình khác bị chặn.
  - Quản trị đã qua MFA xem được hồ sơ xác minh được giao cho mình.
- **D02:** chạy hết chuỗi nhu cầu → gợi ý B → đề nghị → chốt lớp.
- **D03:**
  - Nguồn ở trạng thái READY, đoạn nguồn đọc được; GS-2 và PH-A bị 403/404.
  - Cấp rồi thu hồi `DOWNLOAD_ORIGINAL`; sau khi thu hồi, PH-A bị chặn.
- **D04 (soạn thủ công):**
  - `ai-availability` báo AI đang tắt.
  - Tạo context → nháp có trích dẫn; PH-A không đọc được nháp.
  - Duyệt với đủ 4 cờ kiểm → công bố.
  - Bản công bố không chứa `privateDraftAnswer`; PH-B nhận 404.
- **D05:**
  - Đổi mục tiêu, phụ huynh duyệt.
  - Đổi lịch; hủy buổi; tạo đúng một buổi học bù có `makeupForId`.
  - Kết thúc lớp, lớp chuyển `ENDED`.
- **D06:** nhật ký buổi học → công bố → phụ huynh AGREE → `COMPLETED`; PH-B bị chặn; có lịch sử.
- **D08:**
  - Tiến trình có `asOf`; PH-B bị chặn.
  - QT-KT đọc được chỉ số `SESSION_CONFIRMATION`.
- **D09 (phần vụ việc):** tạo vụ việc → PH-B 404 → phân công → `IN_PROGRESS`.
- **D12:**
  - Hộp thông báo có dữ liệu; đánh dấu đã đọc hoạt động.
  - PH-B không đánh dấu được thông báo của PH-A.
- **Gọi không có token:**
  - `/actuator`, `/actuator/env`, `/v3/api-docs`, `/internal/v1/tasks/claim`, `/api/v1/*` đều trả 401; chỉ health trả 200.
  - Có header `X-Frame-Options: DENY` và `nosniff`.
  - Không trả header CORS cho origin lạ.
- **Test tự động:**
  - Backend 1410 test, 0 lỗi, 2 bỏ qua (`SpringWorkerSmokeTest` cần `TB_WORKER_SMOKE=1`).
  - Mobile 855, web 271, worker 161.
- **Mã nguồn sạch:**
  - Không có TODO/FIXME/stub trong `backend/src/main`, `ai-worker/src`, `mobile/src`, `web/src`.
  - Không có test JS hay Python bị skip.

## Cần cải thiện

1. **Script smoke có 3 lỗi** (`scripts/demo/smoke.ps1`):
   - Dòng 219 gửi `{reviewed:true}`, trong khi `ReviewInput` (`openapi.yaml:12249`) yêu cầu đủ `checkedMath`, `checkedSources`, `checkedDuration`, `resolvedWarnings`.
   - Dòng 220 dùng `If-None-Match:*`, trong khi cần `If-Match` theo `planRevision`.
   - Dòng 293 ghi thời điểm có 7 chữ số lẻ, nên phép so ở `SupportGrantsService.java:103` trả 409.

   Backend và mobile đều làm đúng hợp đồng ở cả ba chỗ.
2. **D09 VIEW_ORIGINAL:**
   - Seed chỉ có nguồn DOCX (`MaterialsDemoSeed.java:72`), mà quyết định 13/12 chỉ cho xem bản gốc PDF hoặc text.
   - Cần seed thêm nguồn PDF.
   - Mã 503 "thử lại sau" (`SupportGrantsController.java:107`) không đúng cho một lỗi vĩnh viễn.
3. **Smoke để lại dữ liệu trong demo:**
   - Bản công bố `[DEMO SMOKE]` trên L1.
   - Quyền VIEW_ORIGINAL chưa thu hồi khi bước D09 hỏng giữa chừng.

   Cần thêm `finally` để luôn thu hồi quyền.
4. **Worker trích xuất không chạy trong demo**, nên AT05 và AT06 chưa chạy trọn luồng.
5. **Bằng chứng giao diện còn mỏng:**
   - Chỉ có 9 ảnh Expo web.
   - Chưa có ảnh web quản trị.
   - Chưa có biên bản trên Android.
6. **Tệp lạ trong repo:** `backend/var/`, `hs_err_pid27468.log`, `replay_pid27468.log` chưa có trong `.gitignore`.

## Chưa triển khai

**Thao tác API chưa có:** hợp đồng có 151 thao tác, thiếu 21.
- **UC12, 14 thao tác:** bị cắt theo FK-14.
- **UC02 lời mời, 4 thao tác:** bị cắt theo FK-14.
- **Trong phạm vi, 3 thao tác:**
  - `listAuditEvents`: web AD10 gọi (`web/src/features/audit/views.tsx:46`), chạy thật sẽ 404.
  - `retryPrivacyStores`: AD09 gọi (`web/src/features/privacy/actions.ts:82`), chạy thật sẽ 404.
  - `getContext`: hook mobile có nhưng chưa màn nào dùng.

Tính trong phạm vi P0: đã có 130/133 thao tác (97,7%).

**Lỗi chức năng trong phạm vi:**
- **Xóa hồ sơ con (STUDENT):**
  - Backend chỉ nhận `ACCOUNT` và `MATERIAL_VERSION` (`PrivacyCreationService.java:44`).
  - Hợp đồng, nút trên mobile (`PrivacyScreen.tsx:313`) và kịch bản D10 đều có STUDENT.
  - FK-14 không cắt việc này. Dòng "STUDENT đã cắt" chỉ nằm trong brief S5 do Manager viết, Đính chưa quyết. **Cần Đính quyết.**
- **AI:** chưa có nhà cung cấp (`ai-worker/.../ai/handler.py`). Vì vậy AT08, AT12 (phần payload) và AT17 chưa chạy được.
- **Kiểm thử phi chức năng:**
  - AT16 (tải) chưa có kịch bản.
  - AT19 chỉ có test, chưa diễn tập khôi phục thật.
  - AT14 chỉ có test a11y tự động.

**Đối chiếu UC:**

| Mức độ | UC |
|---|---|
| Có backend và giao diện, đã chạy smoke, chưa có biên bản giao diện | UC01, UC02 (P0), UC03, UC04, UC05 (B), UC06, UC07, UC08, UC09, UC13 (P0), UC15 |
| Có backend và giao diện, đường tải tệp → trích xuất chưa chạy thật | UC10 |
| Chạy được thủ công; thiếu `getContext` và AI thật | UC11 |
| 21/22 thao tác; AD10 hỏng | UC14 |
| 5/6 thao tác, STUDENT trả 422 | UC16 |
| Bị cắt | UC12 |

## Rủi ro chất lượng

1. Phụ huynh không xóa được hồ sơ con, dù giao diện vẫn cho bấm nút.
2. Có ghi sự kiện kiểm toán nhưng không có API đọc, nên chưa chứng minh được AC-UC14-03.
3. Test frontend dùng mock, che lỗi tích hợp: AD10, nút retry AD09 và xóa STUDENT đều có test xanh nhưng hỏng khi chạy với backend thật.
4. So thời điểm khác độ chính xác ở `SupportGrantsService.java:103`.
5. Trả 503 cho lỗi vĩnh viễn (nguồn DOCX).
6. Chưa đo p95, RPS, RPO/RTO; máy từng hết RAM khi chạy song song.
7. Chặn quota và chi phí AI mới chỉ có test.
8. Worker và các việc chạy nền chưa được kiểm trên demo.
9. Dữ liệu demo bẩn dần sau mỗi lần chạy smoke.

## Đề xuất

**P0:**
1. Đính quyết việc xóa STUDENT.
2. Làm `listAuditEvents` và `retryPrivacyStores`.
3. Sửa smoke và seed thêm nguồn PDF, mục tiêu 16/16.
4. Chạy tay giao diện có biên bản.
5. Bật worker trích xuất, chạy AT05 và AT06.

**P1:**
1. Thêm bước CI đối chiếu path phía client với mapping của backend.
2. Xử lý `getContext`; đổi mã 503 cho DOCX; chuẩn hóa độ chính xác thời điểm.
3. Làm adapter AI khi có nhà cung cấp.
4. Làm kịch bản tải AT16 và diễn tập khôi phục AT19.
5. Thêm các tệp lạ vào `.gitignore`.

## Cách tính điểm

| Hạng mục | Trọng số | Điểm | Cách chấm |
|---|---|---|---|
| Backend | 35% | 88 | Phủ hợp đồng 97,7; smoke 13/16; chất lượng 85 |
| Mobile | 25% | 71 | 60% phần đã dựng (95) + 40% bằng chứng chạy thật (35) |
| Web | 15% | 62 | 60% phần đã dựng (90) + 40% bằng chứng chạy thật (20) |
| AI | 10% | 40 | Có pipeline và test, chưa có nhà cung cấp |
| Nghiệm thu | 15% | 30 | 0/10 luồng có biên bản giao diện |

Tổng ≈ **66%**. Điểm phần "chạy thật" thấp chủ yếu vì thiếu bằng chứng, không phải vì đã tìm thấy lỗi.
