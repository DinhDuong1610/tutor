# Nghiệm thu CR-017 (PM/QA độc lập), 16/12/2026

Nhánh `dev`, HEAD `78a5620`. Người chạy: agent nghiệm thu (không sửa mã sản phẩm). Dữ liệu chỉ là seed tổng hợp trên DB local.
Ảnh: `docs/ai/progress/cr017/*.png` (Expo web 390 px, admin web 1440 px, API thật, worker thật).

## Môi trường
- DB sạch: `scripts/demo/down.ps1 -Wipe`, rồi `up.ps1 -NoWeb -NoExpo -NoWorker` (cổng 3000/8081 thuộc ứng dụng khác). Backend profile `local`; CORS/admin origin đổi bằng biến môi trường sang `http://localhost:8090` (Expo) và `http://localhost:3001` (Next).
- Object store, sổ xóa và evidence trỏ sang thư mục trống mới (`TUTORBRIDGE_MATERIALS_STORAGE_DIR`, `TUTORBRIDGE_PRIVACY_ERASURE_LEDGER_DIR`, `TB_EVIDENCE_DIR`), xem lỗi K1.
- Worker: `python -m uv run --locked python -m tutorbridge_worker`, `TB_EMBEDDING_MODEL_DIR=ai-worker/models/e5s-v1`, SHA model/tokenizer khớp FK-26 (đã tính lại bằng `Get-FileHash`).

## Kết quả theo tiêu chí

| Tiêu chí | Kết quả | Bằng chứng |
|---|---|---|
| Seed trên DB sạch | ĐẠT (sau khi tách thư mục lưu trữ) | Lần 1 hỏng: `MaterialsDemoSeed.seedSource` → `IOException: Object was permanently erased` (sổ xóa ngoài DB còn tombstone cũ). Lần 2 `seed exit=0` |
| Vector thật | ĐẠT | `embedding_tasks`: NEED_VERSION DONE 3, TUTOR_PROFILE DONE 6; `tutor_profile_embeddings` 6, `need_version_embeddings` 3, `vector_dims` = 384 |
| S khi chưa có vector → 409, không ghi lượt; thử lại cùng khóa thành công | ĐẠT | Nhu cầu B1 (IN_PERSON, 00004): `HTTP 409 EMBEDDING_PENDING Retry-After=5`; sau worker cùng `Idempotency-Key`: `HTTP 202 COMPLETED S-v2 excludedMissing=0`; phát lại cùng khóa trả cùng lượt; `matching_runs` của phiên bản nhu cầu: đúng 1 dòng S |
| Smoke lượt 1 (DB sạch) | D02 ĐẠT 2/2 (gồm ca CR-017); quản trị HỎNG do lỗi môi trường của người chạy | `D02 ĐẠT: CR-017: truc tiep, BOTH, lich xac nhan, loc vung va an E1/E2`. Admin `MFA_CODE_INVALID`: người chạy đặt secret MFA khác `.env` (seed.ps1 nạp lại `.env` ghi đè) |
| Smoke lượt 2 (cùng DB, secret đúng) | 17/18 bước ĐẠT | D01 2/2, D02 2/2, D03 2/2, D05 2/2, D06 1/1, D08 2/2, D09 3/3, D10 1/1, D12 1/1. D04 AI thật HỎNG: `Chua co tran chi AI; cau hinh AD08 hoac truyen -AiMoneyCapVnd` (ngoài CR-017, không chi tiền khi chưa có trần) |
| Trực tiếp loại gia sư ngoài vùng | ĐẠT | Smoke D02 khẳng định GS-6 (ngoài vùng) không có, GS-5 có; S trên B1/B2 không có GS-6 |
| `distanceKm` có với IN_PERSON, null với ONLINE | ĐẠT | Smoke D02; API: B2 `km=0.0` cho GS-7/GS-5, rỗng cho 3 gia sư ONLINE |
| Lọc giới tính + lý lịch | ĐẠT | Smoke D02: GS-5 còn, GS-7 (chưa xác minh lý lịch) bị loại |
| Ẩn E1, không gợi ý lại E2 | ĐẠT | Smoke D02 `hidden-tutors` 204 rồi lượt mới không có GS-5 |
| Khoảng đệm (D05/M6) | ĐẠT (kiểm bằng API, smoke không có ca này) | GS-7 có lớp C1 IN_PERSON 18:00–19:30. Nhu cầu ONLINE 19:45: GS-7 0 ứng viên; 20:00 (đúng 30 phút): 1 ứng viên, 4 buổi. Đổi lịch buổi lớp C2 sang 19:45: `accept → HTTP 409 SCHEDULE_CONFLICT`, buổi giữ nguyên 13:00Z–14:00Z |
| Gia sư lệch hash không vào lượt S | KHÔNG KIỂM ĐƯỢC bằng API | Cần sửa hash/hồ sơ trong DB; dựa vào test backend (không chạy lại ở đây) |
| PM chấm ≥4/5 cả 9 màn | KHÔNG ĐẠT (6/9) | Bảng dưới |
| M10 | CHƯA XONG | `scripts/eval/cr017` có corpus, `eval.py`, `test_eval.py`; nhãn dev 183 ô null, test 347 ô null, chờ Đính gán. Không gán thay |

## Chấm màn so với Figma (`docs/design/ui/v2/img/cr017/`)

| Màn | Điểm | Nhận xét |
|---|---|---|
| PH04 | 3 | Đủ mục 01–07 và câu chữ CR-017. Lệch: chip mục tiêu/cách dạy thành thẻ checkbox lớn (form dài gấp đôi); một ô chọn xã gộp thay hai ô Tỉnh/Xã; segment "Học trực tuyến/Học trực tiếp" xuống dòng |
| PH05 | 4 | Tiêu đề theo hình thức, hộp Nơi học, Con cần, Điều kiện thêm đúng. "Giờ con rảnh: Chưa có giờ rảnh" dù lượt S tìm được giờ chung |
| PH06 | 4 | Dải AI, "Học trực tiếp", "Vì sao gợi ý", "khoảng 0,0 km (ước lượng)", không có %. Hiện "0,0 km" khi cùng xã (tâm xã trùng); chưa chụp trạng thái chờ và mục gia sư cũ (không có dữ liệu) |
| PH07 | 3 | Có mục 03, hàng Khoảng cách, ghi chú riêng tư. Lệch: dòng dưới tên ghi "Cả hai" (hình thức gia sư) thay vì hình thức nhu cầu; hero không có SpecRow; 01 không có chip ngày; nút "Gửi đề nghị" thiếu tên |
| PH08 | 3 | Có mục 02 "HÌNH THỨC CỦA LỚP" (mặc định Trực tuyến theo hợp đồng). Bố cục phiếu khác Figma (không avatar, không SpecRow, không chọn ngày), không có mục lời nhắn (hợp đồng không có trường) |
| GS02 | 4 | Đủ mục 02–05. Danh sách chọn hiện dạng chữ thay chip; thiếu tag "không hiện cho phụ huynh" ở xã nơi ở; không có segment Bán kính/Danh sách |
| GS04 | 4 | Thẻ "Lịch còn đúng không?" đúng câu chữ và hành vi. Chip người dùng hiện "Hồ sơ gia sư" thay tên |
| GS05 | 4 | Tiêu đề "Học trực tiếp", hộp "Học trực tiếp tại Phường Ba Đình" + câu đệm 30 phút. Tên xã thiếu tỉnh |
| AD04 | 4 | Nhóm "Đã kiểm", ô ngày cấp, notice "Không lưu bản phiếu" đúng. "Phạm vi đã kiểm" điền sẵn mã thô `MATH8_ALGEBRA` |

## Lỗi
Chặn nghiệm thu:
1. **U1 (UI)** PH04, PH07, PH08 dưới 4/5 (chi tiết trên).

Không chặn:
- **K1 (môi trường)** `down.ps1 -Wipe` không dọn `backend/var/materials` và sổ xóa; seed trên DB sạch hỏng ở `MaterialsDemoSeed.java:95`. Cần ghi trong up/down hoặc cho seed bỏ qua đối tượng đã xóa.
- **K2** PH07 dòng hình thức lấy của gia sư thay vì nhu cầu (spec PH07 CR-017).
- **K3** "khoảng 0,0 km" khi cùng xã; nên có câu riêng.
- **K4** PH05 không hiện giờ rảnh của con.
- **K5** AD04 điền sẵn mã thô `MATH8_ALGEBRA`.
- **K6** Tài liệu cũ: `seed.ps1` in "ward 00001" (seed dùng 00004); README M10 nói CSV chỉ có `00001` không tọa độ (đã có danh mục đủ từ `78a5620`); `seed.ps1` ghi đè biến của người gọi bằng `.env`.
- **K7 (công cụ)** `shots.mjs` cắt đường dẫn ở dấu `=` đầu tiên nên mất query; đã sửa bản sao cục bộ, không commit.

## Lệnh đã chạy
```powershell
powershell -NoProfile -File scripts\demo\down.ps1 -Wipe
powershell -NoProfile -File scripts\demo\up.ps1 -NoWeb -NoExpo -NoWorker
powershell -NoProfile -File scripts\demo\seed.ps1
python -m uv run --locked python -m tutorbridge_worker      # ai-worker, model e5s-v1
powershell -NoProfile -File scripts\demo\smoke.ps1          # hai lượt
npm run dev --workspace @tutorbridge/web -- -p 3001
npx expo start --web --port 8090                            # trong mobile/
node shots-tall.mjs / admin-shots-acc.mjs                   # bản sao cục bộ của scripts/demo/*.mjs
```

## Vòng 2 (16/12/2026, `dev` HEAD `a4d673d`, sau M11-fix)

Ảnh: `docs/ai/progress/cr017/*-v2.png` (Expo web 390 px; `PH08-v2-truc-tiep.png` là cùng màn sau khi bấm "Trực tiếp").

| Tiêu chí | Kết quả | Bằng chứng |
|---|---|---|
| K1: seed trên DB sạch, không đổi thư mục lưu trữ | ĐẠT | `down.ps1 -Wipe` in "Local demo database, materials, erasure ledger and evidence cleared."; `up.ps1 -NoWeb -NoExpo -NoWorker`; `seed.ps1` → `seed exit=0`. Không đặt biến storage/ledger/evidence |
| K6 | ĐẠT | `seed.ps1` in "GS-5 IN_PERSON inside ward 00004" |
| K7 | ĐẠT | `shots.mjs` đã commit giữ query (`parseShotSpec`); PH07/PH08 nhận `needId`/`runId`/`tutorId` |
| Smoke (worker e5s-v1 chạy) | 17/18 bước ĐẠT | D01 2/2, D02 2/2 (gồm CR-017), D03 2/2, D05 2/2, D06 1/1, D08 2/2, D09 3/3, D10 1/1, D12 1/1. D04 AI thật HỎNG "Chua co tran chi AI" (ngoài phạm vi, như dự kiến) |

| Màn | Vòng 1 | Vòng 2 | Nhận xét vòng 2 |
|---|---|---|---|
| PH04 | 3 | 4 | Chip gọn, hai ô Tỉnh/thành phố và Xã/phường, segment "Trực tuyến/Trực tiếp/Cả hai" một dòng. Chip to hơn Figma |
| PH05 | 4 | 4 | K4 đã sửa: hiện giờ rảnh và chip ngày. Seed B2 rảnh 00:00–24:00 cả tuần nên hiện 7 thẻ |
| PH06 | 4 | 4 | "dưới 1 km (ước lượng)" (K3 theo quyết định S0) |
| PH07 | 3 | 4 | Dòng "Học trực tiếp · dưới 1 km (ước lượng)" theo nhu cầu (K2), SpecRow, chip ngày, nút "Gửi đề nghị cho Nguyễn Hải Yến". Giá nằm dưới nút thay vì trên |
| PH08 | 3 | 4 | Avatar + SpecRow, chip ngày; mục 02 bấm "Trực tiếp" hiện hộp "Học tại Phường Ba Đình, Thành phố Hà Nội · dưới 1 km (ước lượng)". Không có lời nhắn (S0: hợp đồng thắng). Nút chính vẫn "Gửi đề nghị" không kèm tên, tóm tắt đáy không có giá |
| AD04 | 4 | 4 | K5 đã sửa: "Phạm vi đã kiểm" điền "Toán 8, đại số" |
| GS02, GS04, GS05 | 4 | 4 (giữ vòng 1) | Không chụp lại |

Kết luận vòng 2: 9/9 màn ≥ 4/5; không còn lỗi chặn. Còn lại không chặn: nút PH08 thiếu tên gia sư và giá ở tóm tắt đáy; giá PH07 đặt dưới nút; M10 vẫn chờ nhãn của Đính.

Lệnh vòng 2: `down.ps1 -Wipe`; `up.ps1 -NoWeb -NoExpo -NoWorker`; `seed.ps1`; ai-worker (`TB_EMBEDDING_MODEL_DIR` + SHA FK-26); `smoke.ps1` một lượt; web `-p 3001`, Expo `--port 8090`; `shots.mjs` đã commit (bản tạm chỉ đổi chiều cao viewport, đã xóa); `admin-shots.mjs` bản sao cục bộ có bước chọn "Xác minh" và tick ba ô.
