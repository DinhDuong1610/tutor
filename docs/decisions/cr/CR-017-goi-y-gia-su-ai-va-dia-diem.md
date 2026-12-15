# CR-017 Gợi ý gia sư bằng AI và tiêu chí địa điểm

**Trạng thái:** Đề xuất (16/12/2026), Claude (S0) soạn. **Chưa có hiệu lực**; có hiệu lực khi Đính duyệt. Trọng số, ngưỡng và lựa chọn kỹ thuật là đề xuất của agent (bảng "Agent chọn" ở mục 8), không phải quyết định đã xác nhận.

Đầu vào: yêu cầu của Đính trong phiên S0 ngày 16/12/2026 (gợi ý gia sư bằng AI theo nhiều tiêu chí thay bộ luật cứng, giống tìm CV; địa điểm, tỉnh thành, phạm vi của gia sư và học viên là tiêu chí quan trọng; gộp hai phần vào một CR). Hai bản rà chuyên gia cùng ngày (xếp hạng ML; kiến trúc hệ thống và quyền riêng tư) và một bản rà CR. Đối chiếu BR01, BR03, D01, INV-35..38, INV-40..44, INV-48, INV-49, V1, V6, V25, `contracts/internal-openapi.yaml`.

## 1. Vấn đề
- Lát 1 chỉ chạy phương án B (`0,625e + 0,375a`), không dùng nội dung mục tiêu hay chuyên môn. Phương án A của BR03 (điểm ngữ nghĩa `s`) bị chặn bởi OP-11.
- BR01: "Thí điểm chỉ trực tuyến, không dùng vị trí để loại". D01 xếp học trực tiếp vào P2, bảng phát hành xếp vào R2. Không có dữ liệu hình thức dạy, xã/phường hay vùng dạy.

## 2. Nội dung thay đổi

### 2.1 Pipeline
```
Nhu cầu đã xác nhận
  → [1] Lọc cứng: identity (hình thức, giới tính, lý lịch) rồi classes (vùng dạy, lịch, E1/E2) INV-35
  → [2] Điểm thành phần: s (embedding, cosine chính xác), e, a, d, m, v
  → [3] Điểm S theo công thức có phiên bản, phá hòa xác định        INV-36
  → [4] Lý do theo mẫu câu từ dữ kiện, nhãn đã xác minh/tự khai     INV-37
  → Top min(5, N); lưu đầu vào, điểm thành phần, phiên bản cấu hình và danh mục, thứ hạng hiển thị
  AI lỗi/tắt → phụ huynh chủ động chọn B, gắn nhãn không dùng AI     INV-38
```

### 2.2 Hình thức dạy và vùng dạy (sửa BR01)
- `teachingMode` ∈ `ONLINE`, `IN_PERSON`, `BOTH` trên `need_versions` và trên dòng `tutor_profiles` (mỗi dòng là một phiên bản hồ sơ).
- **Danh mục địa giới** hai cấp tỉnh và xã/phường (đơn vị hành chính từ 01/7/2025), có mã, phiên bản danh mục và tọa độ tâm xã/phường.
- **Gia sư dạy trực tiếp** (`IN_PERSON`, `BOTH`) khai: xã/phường gốc (không hiện cho phụ huynh), và vùng dạy là bán kính `R` km (1–30) **hoặc** danh sách tỉnh/xã/phường; `buffer` phút (0–120, mặc định 30).
- **Học viên:** nhu cầu có `IN_PERSON`/`BOTH` phải có `wardCode` cấp xã/phường. Địa chỉ chi tiết chỉ thu sau khi lớp chốt, chỉ gia sư của lớp xem, xóa theo UC16.
- Khoảng cách `km` = Haversine giữa tâm xã/phường gốc của gia sư và tâm xã/phường học viên, tính trong SQL. Không gọi API bản đồ.

**Bảng ghép hình thức (lọc và công thức):**

| Nhu cầu \ Gia sư | `ONLINE` | `IN_PERSON` | `BOTH` |
|---|---|---|---|
| `ONLINE` | Đạt; công thức trực tuyến | Loại | Đạt; công thức trực tuyến |
| `IN_PERSON` | Loại | Đạt nếu học viên trong vùng dạy; công thức trực tiếp | Như ô bên trái |
| `BOTH` | Đạt; công thức trực tuyến | Đạt nếu trong vùng dạy; công thức trực tuyến | Đạt; công thức trực tuyến |

- Nhu cầu `BOTH` xếp mọi ứng viên bằng **một** công thức (trực tuyến) để điểm so được với nhau; khoảng cách chỉ hiện làm thông tin. Hình thức của lớp chọn ở bước đề nghị.
- Gia sư `IN_PERSON`/`BOTH` thiếu xã/phường gốc hoặc vùng dạy: không đạt mọi ô cần trực tiếp (thiếu dữ liệu là không đạt); `BOTH` vẫn đạt các ô trực tuyến.

### 2.3 Công thức (sửa BR03; giả thuyết v2, phải kiểm theo mục 4)
- Thêm thành phần `d` (độ gần, chỉ nhu cầu trực tiếp), `m` (khớp mục tiêu, bộ sách, phong cách) và `v` (mức xác minh) theo phụ lục A mục I; thay **cả** công thức trực tuyến của BR03 v1.
- Công thức, định nghĩa thành phần và phá hòa: [PLAN-MATCHING-AI.md](../../ai/PLAN-MATCHING-AI.md) mục 2.2 (`S-v2`, `B-v2`). Lượt cũ giữ `S-v1`/`B-v1`.
- Không dùng giới tính, tuổi, quê quán. Chưa dùng tín hiệu chất lượng (tỉ lệ buổi xác nhận, giữ chân 28 ngày); khi dùng phải co về trung bình và cần CR mới.

### 2.4 Khoảng đệm di chuyển
- Buổi trực tiếp của gia sư chiếm thêm `buffer` phút trước và sau, **trừ** khi buổi kề cũng là trực tiếp cùng xã/phường. Áp cả khi buổi kề là trực tuyến.
- `a` tính trên lịch chung sau khi nở các buổi trực tiếp đã có theo luật trên.
- Kiểm khi gợi ý, kiểm lại lúc chốt lớp, đổi lịch, học bù (BR05, ADR-0007). Lớp và đề nghị lưu ảnh chụp `teachingMode` và `wardCode` (cột mới trên `class_offers`, `classes`) để biết buổi nào ở đâu.
- Gia sư đổi `buffer` chỉ áp cho gợi ý và đề nghị mới; lớp đã chốt không bị kiểm lại.

### 2.5 Embedding (đề xuất cho OP-11)
- Đầu vào: mục tiêu tự do của nhu cầu đã lọc thông tin cá nhân (mục 3), và các trường chuyên môn của phiên bản hồ sơ đang được duyệt.
- Dùng bảng có sẵn ở V6: `embedding_configs` (một cấu hình active), `tutor_profile_embeddings` (`profile_id` trỏ đúng một phiên bản), `need_version_embeddings`, đều có `content_sha256`, `config_version`.
- Luật thiếu vector (chi tiết PLAN-MATCHING-AI K4, K10): AI tắt hoặc không có cấu hình active → lượt FAILED như nay (INV-38); vector nhu cầu chưa có → 409 `EMBEDDING_PENDING`, rollback, không ghi receipt; gia sư thiếu hoặc lệch `content_sha256` → loại khỏi lượt S và được đếm, không tính điểm thiếu như đã có embedding (BR03).
- Văn bản và hash dựng bằng một hàm chuẩn trong Spring; lọc thông tin cá nhân làm trong Spring trước khi gửi worker (K14, K15).
- Hồ sơ bị khóa hoặc thay phiên bản: vector gắn `profile_id` từng phiên bản, còn `matchableTutors` chỉ lấy hồ sơ current APPROVED, nên vector cũ tự rơi khỏi lượt (INV-43). Kết quả nộp muộn bị từ chối theo token, hash và cấu hình (INV-44).
- Đổi model: tạo cấu hình mới, tính lại nền, đổi active một lần; trong lúc chuyển `s` là "thiếu".
- Cosine tính chính xác trên tập đã lọc cứng (vài chục ứng viên), không dùng chỉ mục ANN, không gộp RRF, để giữ đúng định nghĩa `s` của BR03.
- Nơi chạy model: chờ Đính (mục 5).

## 3. An toàn
- **Dữ liệu trẻ em (INV-48):** trước mọi lần gửi ra ngoài, lọc số điện thoại, email, tên trong hồ sơ con và tên phụ huynh, thay bằng mã giả; ghi đã lọc. Test chứng minh payload không chứa tên hay liên hệ.
- **Lệnh chèn trong hồ sơ gia sư:** mở rộng INV-41 sang hồ sơ. Hồ sơ chỉ là dữ liệu; nếu sau này dùng LLM thì đầu ra theo schema, điểm cuối luôn tính bằng công thức, mỗi ý giải thích trỏ về một trường có thật. Có ca test injection.
- **Chi phí:** trần riêng mỗi lượt trong trần FK-21, không thử lại vô hạn (INV-49).

## 4. Đánh giá (không tuyên bố hiệu quả ngoài phạm vi đo)
- Bộ đánh giá có phiên bản: 30–50 nhu cầu, ghi nguồn từng nhu cầu (nhu cầu tổng hợp được gắn nhãn là tổng hợp). Nhãn phù hợp 0–3 do Đính gán; có người gán thứ hai thì báo độ đồng thuận, không có thì ghi rõ chỉ một người gán.
- So B với A (và A có `d` cho nhu cầu trực tiếp): nDCG@5, khoảng tin cậy bootstrap, chi phí và độ trễ mỗi lượt.
- Nhật ký mỗi lượt: đầu vào, s/e/a/d/m/v, cấu hình, phiên bản danh mục, số gia sư bị loại vì thiếu vector, chi phí, độ trễ; `matching_events` ghi hiển thị, xem hồ sơ, gửi đề nghị.
- Không viết "AI tăng X%" khi chưa có dữ liệu thật; chỉ số online chỉ báo mô tả.

## 5. Câu hỏi cho Đính
1. **Chạy embedding ở đâu.** (a) Trên máy, model đa ngữ nhẹ (S0 đề xuất `multilingual-e5-small`, 384 chiều; `bge-m3` ~2 GB là ứng viên phụ): không gửi dữ liệu trẻ ra ngoài, vector tái lập được; cần ADR-0013 mở `ALLOWED` cho `torch`/`sentence-transformers` (đang cấm trong `ai-worker/tests/test_dependencies.py`), máy 16 GB sẽ nặng. (b) API embedding sau khi lọc thông tin cá nhân: nhẹ máy; vẫn gửi dữ liệu ra nước ngoài; chưa kiểm OpenRouter có hỗ trợ embedding. S0 nghiêng về (a).
2. **Phạm vi địa điểm:** đủ (có khoảng đệm, G3) hay tối thiểu (bỏ G3, ghi rõ chưa tính thời gian di chuyển khi xếp lịch).
3. **Quyền xem vị trí (quyền dữ liệu):** S0 đề xuất gia sư nhận đề nghị thấy tên xã/phường của học viên; phụ huynh chỉ thấy khoảng cách làm tròn km, không thấy xã/phường gốc của gia sư.
4. **Sửa vùng dạy, `buffer`, hình thức:** S0 đề xuất không cần xác minh lại (không phải năng lực) nhưng vẫn tạo phiên bản hồ sơ mới theo luồng GS02.
5. **Trọng số 2.3**, `R'` 10 km, `buffer` mặc định 30 phút.
6. **Thiết kế Figma** cho trường địa điểm ở PH04, PH05, GS02 và dòng khoảng cách ở PH06, PH07.

## 6. Tác động
| Phần | Thay đổi |
|---|---|
| Baseline | BR01 (thay câu "Thí điểm chỉ trực tuyến…" bằng mục 2.2, 2.4), BR03 (công thức v2: thêm `d`, `m`, `v`), BR07 (hiện thêm A11, B4, B13, D5, E3, E5 của phụ lục A), D01 (học trực tiếp Toán 8 chuyển P2 → R0) |
| Invariants | INV-41 mở rộng sang hồ sơ gia sư; thêm bất biến khoảng đệm di chuyển |
| Hợp đồng công khai | Nhu cầu: `teachingMode`, `wardCode`; hồ sơ: `teachingMode`, xã/phường gốc, vùng dạy, `buffer`; ứng viên: `d`, `distanceKm` (làm tròn); đề nghị/lớp: `teachingMode`, `wardCode`; API đọc danh mục địa giới |
| Hợp đồng nội bộ | Loại việc `EMBEDDING`: claim có lease và fencing, `getEmbeddingInput`, `submitEmbedding` (hiện chỉ có EXTRACTION, PLAN_DRAFT) |
| Migration | Số từ V56 do S0 cấp (repo đã tới V55, chỉ profile local bật `out-of-order`; dải cụ thể ở PLAN-MATCHING-AI mục 5). (1) Bảng danh mục địa giới, chủ module `classes`, thêm vào `module-map.md`. (2) Cột trên `need_versions`, `tutor_profiles`, `class_offers`, `classes`. (3) `matching_candidates` thêm `d`, `distance_km`, `catalog_version`; bảng mới `matching_events` (run, gia sư, thứ hạng hiển thị, thời điểm). (4) bảng `embedding_tasks` của `classes`, không đụng `worker_tasks` (V25) |
| Dữ liệu hiện có | `need_versions`, `tutor_profiles` cũ mặc định `ONLINE`. Lượt matching, đề nghị, lớp cũ không có `d`/vị trí được đọc là trực tuyến. Ràng buộc bắt buộc `wardCode` chỉ áp cho bản nhu cầu xác nhận sau migration (trigger hoặc CHECK `NOT VALID`), không sửa dòng cũ |
| Worker | Bộ lọc thông tin cá nhân, việc `EMBEDDING`; ADR-0013 nếu chọn 5.1(a) |
| Mobile | PH04, PH05 (nhập và xác nhận nhu cầu), GS02 (hồ sơ), PH06/PH07 (thẻ và chi tiết gợi ý), màn đề nghị PH08/GS05 (hình thức của lớp) |
| Nghiệm thu | D02: gợi ý S, nhu cầu trực tiếp, ứng viên ngoài vùng bị loại; D05: ca khoảng đệm |

## 7. Lộ trình và ước lượng
| Giai đoạn | Nội dung | Giờ |
|---|---|---|
| G1 | Phương án A đúng BR03: `EMBEDDING`, đồng bộ hash, lọc thông tin cá nhân, nhật ký lượt, lý do theo mẫu | 20–25 |
| G2 | Địa điểm: danh mục, hình thức, vùng dạy, lọc cứng, `d`, dữ liệu cũ, màn mobile | 18–22 |
| G3 | Khoảng đệm khi gợi ý, chốt, đổi lịch, học bù | 8–12 |
| G4 | Bộ đánh giá và báo cáo B vs A | 6–8 |

Chỉ làm sau, qua CR riêng, khi thắng trên bộ đánh giá: cross-encoder tiếng Việt thay `s`, LLM tách nhu cầu thành đặc trưng mềm. Chỉ viết thiết kế ("Hướng phát triển"): tìm kiếm lai và RRF, HNSW, taxonomy chủ đề, học xếp hạng từ log, LLM xếp hạng trên đường chính.

## 8. Agent chọn (S0, chờ Đính xem cùng CR)
| Chọn | Lý do |
|---|---|
| Cosine chính xác, không ANN/RRF | Vài chục ứng viên sau lọc; giữ định nghĩa `s` của BR03 và INV-36; V6 cũng ghi chưa cần ANN |
| Haversine trong SQL, không PostGIS, không API bản đồ | Đủ chính xác ở cấp tâm xã/phường; không thêm phụ thuộc, không gửi vị trí ra ngoài |
| Nhu cầu `BOTH` dùng một công thức trực tuyến | Điểm của mọi ứng viên so được với nhau |
| Đệm áp cả khi buổi kề là trực tuyến | Thận trọng: gia sư cần thời gian về nơi dạy trực tuyến |
| Danh mục địa giới thuộc module `classes` | Matching và lớp là nơi dùng |

### Còn mở cho S0
- Nguồn tọa độ tâm xã/phường và giấy phép (danh mục mã của cơ quan thống kê không kèm tọa độ; OpenStreetMap theo ODbL cần ghi nguồn).

## 9. Tiêu chí xong
- Cùng dữ liệu, cấu hình và phiên bản danh mục cho cùng thứ tự (test lặp).
- Mỗi ô của bảng ghép hình thức có test; ứng viên ngoài vùng hoặc thiếu vị trí không xuất hiện với nhu cầu trực tiếp; nhu cầu trực tuyến không bị ảnh hưởng bởi vị trí.
- Hồ sơ sửa hoặc khóa thì vector cũ không được dùng.
- Nhu cầu chưa có vector: 409 `EMBEDDING_PENDING`, không ghi receipt hay lượt; thử lại cùng khóa thành công khi vector có.
- Payload gửi ra ngoài không chứa tên hay liên hệ (test).
- Buổi vi phạm khoảng đệm bị từ chối lúc chốt, đổi lịch, học bù (nếu làm G3).
- Dữ liệu cũ đọc đúng là trực tuyến sau migration.
- Báo cáo đánh giá có số thật, ghi rõ ai gán nhãn và giới hạn.
