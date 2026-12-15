# Kế hoạch gợi ý gia sư bằng AI và địa điểm (CR-017)

**Trạng thái:** Bản nháp vòng 3 (16/12/2026), Claude (S0), đã sửa theo hai bản rà vòng 1 (kỹ thuật; phạm vi và tiêu chí) và bản rà vòng 2. Chưa giao việc; chờ rà vòng 2 và Đính duyệt. Mọi lựa chọn trong file là **đề xuất**; chỉ FK-23 là quyết định của Đính.

Căn cứ:
- FK-23 (Đính chốt danh mục tiêu chí theo đề xuất S0), [DECISIONS.md](DECISIONS.md).
- [CR-017](../decisions/cr/CR-017-goi-y-gia-su-ai-va-dia-diem.md) và [phụ lục A: tiêu chí](../decisions/cr/CR-017-tieu-chi-phu-hop.md).
- BR01–BR08, INV-13, INV-18, INV-35..44, INV-48, INV-49; schema V1, V6, V25, V50–V55; `contracts/`; `identity.api.Parties.matchableTutors`; `classes.internal.MatchingRunService`.

## 1. Đích
Phụ huynh nhập nhu cầu (mục tiêu tự do, mục tiêu học, bộ sách, phong cách, hình thức, xã/phường, lịch, ngân sách, tùy chọn giới tính và lý lịch tư pháp). Hệ thống lọc cứng, chấm điểm bằng embedding và các thành phần có cấu trúc, trả top 5 có lý do giải thích được; AI chưa sẵn sàng thì phụ huynh chọn danh sách B. Có bộ đánh giá so B với A bằng số thật trên tập giữ riêng.

## 2. Kiến trúc đề xuất

```
Mobile PH04/PH05 ─► classes: NeedService.confirm ─► ghi embedding_tasks (need version)
GS02 ─► identity: hồ sơ được duyệt ──┐
                                      ▼
classes: EmbeddingSchedule (định kỳ) đọc identity.api hồ sơ current APPROVED,
         so content_sha256 với vector đang có → thiếu/lệch thì ghi embedding_tasks
                                      │
materials/worker: claimTask kind EMBEDDING ─► gọi classes.api.Embeddings.claim (lease, token)
ai-worker: getEmbeddingInput → lọc PII + từ khóa sức khỏe → model trên máy → submitEmbedding
materials ─► classes.api.Embeddings.store(token, sha, config) — từ chối khi token/sha/config lệch
                                      │
classes: createMatchingRun (đồng bộ, một giao dịch, không I/O ngoài — INV-18)
  1. identity.api.matchableTutors(filter mới) → ứng viên + mã xã gốc, vùng dạy, buffer
  2. classes lọc tiếp: bảng ghép hình thức, vùng dạy (Haversine trên danh mục của classes),
     lịch + đệm, lịch xác nhận ≤ 30 ngày, giới hạn lớp, ẩn E1, từ chối E2
  3. S: AI tắt/không có cấu hình active → lượt FAILED AI_RANKING_UNAVAILABLE (như nay);
     vector nhu cầu chưa có → 409 EMBEDDING_PENDING, rollback toàn bộ (không receipt, không lượt);
     gia sư thiếu/lệch vector → loại khỏi lượt S, lượt ghi số bị loại
  4. Điểm s, e, a, d, m, v → S-v2 / B-v2, phá hòa xác định, lý do theo mẫu câu
  5. Lưu ứng viên + điểm thành phần; ghi matching_events (hiển thị)
```

### 2.1 Agent chọn (S0; Đính xem cùng plan)
| # | Chọn | Lý do |
|---|---|---|
| K1 | Spring tính điểm, worker chỉ tạo vector | INV-40 |
| K2 | `s` = cosine chính xác trên tập đã lọc; không ANN, không RRF | BR03, INV-36, V6 |
| K4 | Vector gắn `profile_id` từng phiên bản (V6) và `content_sha256`; `matchableTutors` chỉ lấy hồ sơ current APPROVED nên hồ sơ khóa/thay phiên bản tự rơi khỏi lượt. Gia sư thiếu hoặc lệch vector bị loại khỏi lượt S (BR03: không tính điểm thiếu như đã có embedding); lượt lưu `excluded_missing_vector`; `EmbeddingSchedule` chạy mỗi phút để khoảng trống ngắn; M10 chỉ chạy khi mọi gia sư đã có vector | INV-43, INV-44, BR03 |
| K5 | Tiêu chí mềm thành thành phần riêng `m`, `v` | Phụ lục A mục I |
| K6 | Lý do theo mẫu câu xác định, không LLM | INV-37 |
| K7 | Mã xã/phường + tâm xã, Haversine trong classes; không GPS, không API bản đồ | CR §2.2 |
| K8 | Danh mục địa giới là bảng của `classes`, nạp từ CSV trong repo, có phiên bản | Classes là nơi dùng |
| K9 | `embedding_tasks` là bảng của `classes`; `materials` chỉ gọi qua `classes.api.Embeddings` (đúng chiều phụ thuộc materials → classes); không đụng `worker_tasks` | Ranh giới module, V25 không chứa được EMBEDDING |
| K10 | Lượt S giữ đồng bộ. Thiếu vector của nhu cầu: 409 `EMBEDDING_PENDING` kèm `retryAfter`, **rollback toàn bộ**, không ghi receipt hay lượt; mobile thử lại **cùng** `Idempotency-Key`, quá 2 phút thì gợi ý chọn B. Có test thử lại cùng khóa | INV-18, BR06 |
| K14 | **Một hàm chuẩn** `classes.api.Embeddings.input(taskId)` dựng văn bản và `content_sha256`; materials chỉ chuyển tiếp; `EmbeddingSchedule` băm bằng chính hàm đó. Nguồn hồ sơ: hàm đọc mới của identity cho embedding (không chặn giá, có phân trang), không dùng `matchableTutors` | Hash hai nơi sẽ luôn lệch |
| K15 | Lọc PII **trong Spring** trước khi dựng input (tên con, tên phụ huynh lấy qua identity.api, liên hệ, từ khóa sức khỏe); worker chỉ là lớp lọc thứ hai (regex liên hệ, từ khóa sức khỏe), không bao giờ nhận tên | INV-48 |
| K16 | E5 gia sư cũ: nếu qua lọc cứng nhưng ngoài top 5, lưu thêm làm ứng viên "ghim" (`pinned_previous`, hạng 6–8, nới CHECK `rank`) để gửi đề nghị được qua `run_id`; không tính vào `min(5, N)` | `class_offers.run_id NOT NULL` |
| K11 | Lọc giới tính, lý lịch, hình thức ở `identity` (filter mới của `matchableTutors`); lọc vị trí, lịch, E1/E2 ở `classes` | Mỗi module lọc trên bảng của mình |
| K12 | Nhu cầu `BOTH` mà phụ huynh bật lý lịch tư pháp: bắt buộc lý lịch với mọi ứng viên | Thận trọng: hình thức lớp chọn sau, ở đề nghị |
| K13 | Đệm áp cả khi buổi kề là trực tuyến; cùng xã/phường thì không đệm | CR §8 |

### 2.2 Công thức v2 (giả thuyết; `matching_runs.algorithm_version` = `S-v2` / `B-v2`)
Thành phần trong [0, 1], mỗi thành phần làm tròn 6 chữ số trước khi cộng:
- `s = max(0, min(1, (cos + 1)/2))` như BR03.
- `e = min(tháng, 60)/60` như BR03 (tháng kinh nghiệm tự khai, có thể đã xác minh).
- `a` như BR03, trên lịch đã nở đệm (mục 2.4 CR).
- `d = 1 − min(km, R')/R'`, `R'` = bán kính khai hoặc 10 km khi khai bằng danh sách; chỉ dùng ở dòng trực tiếp.
- `m` = trung bình các tiêu chí phụ huynh đã chọn: mục tiêu học (tỉ lệ mục tiêu đã chọn mà gia sư dạy), bộ sách (1 nếu gia sư khai bộ đó, 0 nếu không hoặc không khai), phong cách (Jaccard). Phụ huynh không chọn gì: `m = 0,5` cho mọi ứng viên, tức `m` không phân biệt ai.
- `v` = 0,5 × [scope `DEGREE` đã xác minh] + 0,5 × [scope `EXPERIENCE` đã xác minh]. `e` đo độ dài kinh nghiệm, `v` đo mức được kiểm chứng; không trùng.

| Trường hợp | S (có AI) | B (không AI) |
|---|---|---|
| Nhu cầu `ONLINE`, hoặc `BOTH` (mọi ứng viên, kể cả gia sư chỉ dạy trực tiếp) | `0,45s + 0,20e + 0,15a + 0,15m + 0,05v` | `0,40e + 0,25a + 0,25m + 0,10v` |
| Nhu cầu `IN_PERSON` | `0,40s + 0,15e + 0,15a + 0,10d + 0,15m + 0,05v` | `0,35e + 0,20a + 0,15d + 0,20m + 0,10v` |

- Phá hòa: điểm giảm dần; rồi S theo `s`, `m`, `e`, `d` giảm dần (`d` lớn là gần; dòng trực tuyến coi `d` = 0 cho mọi người), mã gia sư tăng dần; B theo `m`, `e`, `d`, mã gia sư.
- Thay cả công thức trực tuyến của BR03 v1 (thêm `m`, `v`): ghi ở CR-017 mục 2.3 và 6. Lượt cũ giữ `S-v1`/`B-v1`, đọc như cũ.

## 3. Gói việc

Luồng theo TASKS.md (S6, S7 hiện do Codex chạy). Mỗi gói một nhánh `feature/S#-...`, S0 gộp.

| Gói | Nội dung | Luồng | Phụ thuộc | Giờ |
|---|---|---|---|---|
| **M0** | S0 soạn: CR-017 bản cuối (BR01, BR03, BR07 liệt kê A11, B4, B13, D5, E3, E5; D01; INV mới), hợp đồng công khai và nội bộ, chữ ký `matchableTutors` mới, cổng `classes.api.Embeddings`, cấp số migration (mục 5) ghi vào DECISIONS, `module-map.md`, ADR-0013, danh sách chọn A3/A5/A9/C1 để **Đính duyệt câu chữ**, brief từng gói | S0 | Đính duyệt plan | 10–12 |
| **M0-UI** | Đặc tả + frame Figma trang v2 cho PH04, PH05, PH06 (nút ẩn E1, mục E5), PH07 (D5, A11, B13, khoảng cách), PH08, GS02, GS04 (nút xác nhận lịch), GS05 (xã/phường học viên), AD04 (DEGREE, EXPERIENCE, CRIMINAL_RECORD); Đính duyệt | S0 (Figma MCP) + Đính | M0 | 8–10 |
| **M1** | Danh mục địa giới (CSV, migration, `listAdminDivisions`); trường nhu cầu (`teachingMode`, `wardCode`, mục tiêu, bộ sách, phong cách, `tutorGenderRequired`, `criminalRecordRequired`); dữ liệu cũ mặc định `ONLINE`; `calendars.confirmed_at` + `confirmTutorAvailability`; ghi `embedding_tasks` khi xác nhận nhu cầu; cột `teachingMode`, `wardCode` trên `class_offers`, `classes` và ghi khi tạo đề nghị/chốt lớp (GS05 cần, kể cả khi cắt M6) | S3 | M0 | 10–12 |
| **M2** | `identity`: cột hồ sơ (hình thức, xã gốc, vùng dạy, `buffer`, `gender_self_declared` không lộ ra `PublicTutor`, mục tiêu dạy, bộ sách, phong cách, công cụ trực tuyến, rảnh đến ngày, giới hạn lớp, nghề nghiệp); scope xác minh có cấu trúc `DEGREE`, `EXPERIENCE`, `CRIMINAL_RECORD` (`verified_at`, hạn hiệu lực); `matchableTutors` filter mới trả thêm xã gốc, vùng dạy, buffer, `v` ; hàm đọc mới cho embedding (hồ sơ current APPROVED, có phân trang) và hàm trả tên phụ huynh/con cho bộ lọc PII | S5 | M0 | 14–16 |
| **M3** | `classes.api.Embeddings` + `embedding_tasks` (lease, token, `content_sha256`, `config_version`), `EmbeddingSchedule`; phía materials: `claimTask` kind EMBEDDING, `getEmbeddingInput`, `submitEmbedding` gọi cổng ; `Embeddings.input` chuẩn (K14) và lọc PII trong Spring (K15) | S1 | M0 | 10–12 |
| **M4** | Worker: lớp lọc thứ hai (regex liên hệ, từ khóa sức khỏe; không nhận tên); model trên máy theo ADR-0013; handler EMBEDDING; test payload không lộ tên/liên hệ/sức khỏe | S2 | Hợp đồng M3 | 10–12 |
| **M5** | Matching v2 trong `classes`: bảng ghép hình thức, lọc vị trí/lịch/E1/E2/D8/B10/B12, `s`, `d`, `m`, `v`, S-v2/B-v2, phá hòa, 409 `EMBEDDING_PENDING`, lý do theo mẫu (nhãn xác minh/tự khai, khoảng cách ước lượng), E3/D5 cho hiển thị, E5 ứng viên ghim (K16), `excluded_missing_vector`, `hideTutorForNeed`, `matching_events` (hiển thị, xem hồ sơ, gửi đề nghị), báo cáo phân bố | S4 | M1, M2, M3 | 18–22 |
| **M6** | Khoảng đệm: `a` có đệm, kiểm lại lúc chốt, đổi lịch, học bù (dùng cột hình thức/xã của M1; playbook `transaction-change`) | S3 (sau M1) | M5 | 8–12 |
| **M7** | Mobile: PH04, PH05, PH06, PH07, PH08, GS02, GS04, GS05 theo frame đã duyệt; câu nhắc không nhập thông tin sức khỏe; tự thử lại khi 409 `EMBEDDING_PENDING` | S6 | M0-UI; mock theo hợp đồng M0 | 20–24 |
| **M8** | Web: AD04 xác minh `DEGREE`, `EXPERIENCE`, `CRIMINAL_RECORD` (chỉ cờ, ngày, hạn; không lưu bản giấy) | S7 | M2 | 4–5 |
| **M9** | Seed: gia sư trực tuyến, trực tiếp trong vùng/ngoài vùng, `BOTH`, có/không lý lịch, lịch xác nhận gần đây, nhu cầu trực tiếp và `BOTH`; smoke mục 8 | S4 (sau M5) | M5 | 6–8 |
| **M10** | Bộ đánh giá: tập **dev** (~15 nhu cầu, chọn model và kiểm trọng số) và **test** giữ riêng (~25–35 nhu cầu, chỉ chạy một lần); kho gia sư và nhu cầu ghi rõ là tổng hợp do Đính viết; Đính gán nhãn 0–3; script nDCG@5, bootstrap, chi phí, độ trễ, phân bố hiển thị | S0 + Đính (gán nhãn 3–4 giờ) | M5, M4 | 8–10 |
| **M11** | Cổng kiểm đầy đủ, smoke DB sạch, PM chấm 9 màn mục 8, biên bản | S0/PM | Tất cả | 6–8 |
| **M12** | Privacy: đưa `ward_code`, vector của nhu cầu, vector hồ sơ gia sư khi xóa tài khoản (qua `classes.api.Embeddings`), `matching_events`, danh sách ẩn vào luồng xóa UC16 (scrub V50–V55) | S5 (sau M2) | M1, M5 | 4–6 |

Tổng khoảng **136–163 giờ agent**. Song song: đợt 2 chạy M0-UI, M1, M2, M3 cùng lúc (bốn luồng, khác module). Đường găng: M0 → M1/M2/M3 → M5 → M9 → M10 → M11 (~70–85 giờ nối tiếp).

### 3.1 Bản cắt gọn (chờ Đính chọn, mục 9)
| Cắt | Tiết kiệm | Hệ quả |
|---|---|---|
| M6 khoảng đệm | 8–12 giờ | Ghi "chưa tính thời gian di chuyển khi xếp lịch" |
| Chỉ một model `multilingual-e5-small` (384 chiều, nhẹ) | 3–4 giờ, ít RAM | Không so model trong M10 |
| D5, E3, A11 về "Sau" | 4–6 giờ | Cần Đính đổi FK-23 cho ba mục này |
| Chạy M10 ngay sau M5 (trước khi M7 xong) | Chốt công thức sớm | Không tiết kiệm giờ, giảm làm lại |

## 4. Thứ tự
1. **Đợt 1:** M0 → Đính duyệt CR-017 bản cuối và danh sách chọn.
2. **Đợt 2 (song song):** M0-UI, M1, M2, M3.
3. **Đợt 3:** M4, M5, M7 (mock), M8, M12.
4. **Đợt 4:** M6, M9, M10 (tập dev rồi test), M7 nối API thật.
5. **Đợt 5:** M11.

## 5. Hợp đồng và migration (S0 làm trong M0)
- **Công khai:** trường mới trên nhu cầu, hồ sơ, ứng viên (`d`, `distanceKm`, `m`, `v`, lý do), đề nghị/lớp (`teachingMode`, `wardCode`); thao tác mới `listAdminDivisions`, `hideTutorForNeed`, `confirmTutorAvailability`; mã lỗi 409 `EMBEDDING_PENDING`. Không đổi tên thao tác cũ.
- **Nội bộ:** `EMBEDDING` trong `claimTask`, `getEmbeddingInput`, `submitEmbedding`.
- **Migration:** repo đã tới V55 và chỉ profile local bật `out-of-order`, nên cấp từ **V56**: M1 V56–V58, M2 V59–V61, M3 V62, M5 V63–V64, M6 V65, M12 V66. S0 ghi dải vào DECISIONS. Gộp vào `dev` theo **số tăng dần** (ngoài profile local không bật out-of-order): gói có số lớn hơn chờ gói số nhỏ hơn gộp trước, hoặc S0 đổi số lúc gộp.

## 6. Kiểm mỗi gói
- Test của gói + `ArchitectureTest`; S0 chạy `scripts/verify.ps1 -Backend` một lần mỗi đợt gộp.
- Ca bắt buộc:
  - Mỗi ô bảng ghép hình thức; thiếu dữ liệu là loại.
  - Lặp lượt cho cùng thứ tự; công thức S-v2/B-v2 đúng từng dòng; lượt v1 cũ đọc được.
  - Vector lệch hash/config hoặc token muộn bị từ chối; gia sư thiếu vector bị loại khỏi lượt S và được đếm.
  - 409 `EMBEDDING_PENDING` không ghi receipt hay lượt; thử lại cùng `Idempotency-Key` thành công khi vector có.
  - Hash do `EmbeddingSchedule` và `getEmbeddingInput` tính trùng nhau cho cùng hồ sơ.
  - Payload worker không có tên, liên hệ, từ khóa sức khỏe.
  - Giới tính không vào điểm, lý do, `PublicTutor` hay payload worker.
  - Vi phạm đệm bị từ chối lúc chốt/đổi lịch/học bù (nếu làm M6).
  - Dữ liệu cũ đọc là trực tuyến; quyền xem vị trí đúng BR07 mới; xóa UC16 dọn dữ liệu mới.

## 7. Rủi ro
| Rủi ro | Giảm |
|---|---|
| RAM 16 GB khi chạy model cùng Postgres, Spring, Docker | `multilingual-e5-small` làm mặc định; worker nạp model một lần, lô nhỏ |
| `torch`/`sentence-transformers` đang bị cấm; ONNX runtime cũng ngoài danh sách | ADR-0013 nêu rõ gói mở thêm, phiên bản ghim, giấy phép |
| Tải model và tệp tọa độ từ Internet | Đính cho phép từng lần tải (tên tệp, nguồn, dung lượng); ghi giấy phép (OSM theo ODbL) |
| Seed cũ có lịch quá 30 ngày làm mất hết gia sư demo (D8) | M9 đặt `confirmed_at` gần đây; migration đặt `confirmed_at = created_at` cho lịch cũ |
| Không có kho gia sư thật để đánh giá | Kho tổng hợp ghi rõ nguồn; báo cáo không tuyên bố hiệu quả ngoài bộ đo |
| Đường găng dài, một người | Bản cắt gọn 3.1; S0 giao ngay khi phụ thuộc gộp |
| Pháp lý dữ liệu trẻ em, giới tính, lý lịch | Chỉ mã xã, lọc PII, chỉ lưu cờ lý lịch; ghi là nhận định, khuyên hỏi tư vấn trước khi chạy thật |

## 8. Tiêu chí xong
CR-017 mục 9, cộng:
- Mọi tiêu chí `Cứng`, `Mềm`, `Hiện` đợt G1/G2 của phụ lục A có dữ liệu, có test, hiện đúng trên màn (A11, B4, B13, D5, E3, E5 trong phạm vi BR07 mới).
- **Smoke mới trên DB sạch:**
  - D01: trường mới của GS02; AD04 xác minh `CRIMINAL_RECORD`.
  - D02: nhu cầu trực tiếp có `wardCode`; gia sư ngoài vùng hoặc thiếu vị trí bị loại; nhu cầu `BOTH`; bật lọc giới tính và lý lịch; E1 ẩn, E2 không gợi ý lại; mục E5; dòng "khoảng N km (ước lượng)"; GS05 thấy tên xã/phường; lượt S khi chưa có vector → 409 rồi thành công; gia sư lệch hash không vào lượt S.
  - D05: ca khoảng đệm (nếu làm M6).
- **PM chấm ≥ 4/5 cạnh Figma:** PH04, PH05, PH06, PH07, PH08, GS02, GS04, GS05, AD04.
- **Báo cáo M10 với luật định trước:** A làm mặc định chỉ khi nDCG@5 của A hơn B trên tập test và khoảng tin cậy bootstrap của hiệu không chứa 0; ngược lại B vẫn là mặc định và báo cáo nói rõ. Kèm chi phí, độ trễ, phân bố lượt hiển thị, model được chọn trên tập dev.

## 9. Chờ Đính (duyệt cùng plan)
1. **Embedding:** chạy trên máy (S0 đề xuất `multilingual-e5-small`, ADR-0013) hay API sau lọc PII.
2. **Khoảng đệm (M6):** làm hay cắt.
3. **Quyền xem vị trí (quyền dữ liệu, chỉ Đính quyết):** gia sư nhận đề nghị thấy tên xã/phường của học viên; phụ huynh chỉ thấy khoảng cách ước lượng.
4. **Sửa vùng dạy, `buffer`, hình thức:** tạo phiên bản hồ sơ mới, không cần xác minh lại.
5. **Lý lịch tư pháp:** hạn hiệu lực bao nhiêu tháng (S0 đề xuất 12).
6. **Công thức v2** (đổi cả công thức trực tuyến của BR03), `R'` 10 km, `buffer` mặc định 30 phút.
7. **Bản cắt gọn 3.1:** cắt mục nào.
8. **Thiết kế:** S0 dựng frame Figma, Đính duyệt (M0-UI).
9. **Gán nhãn M10:** Đính dành 3–4 giờ, lúc nào.
10. Cho phép tải model và tệp danh mục/tọa độ khi tới bước đó.
