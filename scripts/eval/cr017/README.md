# Bộ đánh giá CR-017 (M10): S-v2 (A, có AI) so với B-v2 (B, không AI)

**Nguồn dữ liệu:** Tổng hợp do agent soạn ngày 16/12/2026, chờ Đính duyệt; không phải dữ liệu người thật. Không có tên, số điện thoại hay dữ liệu trẻ thật. Tọa độ xã/phường trong `corpus/geo.json` vẫn là số tổng hợp để kiểm thử offline; mã `9000x` không có trong danh mục thật. Backend đã dùng danh mục `vn2025-v520` gồm 34 tỉnh, 3.321 xã/phường có tọa độ tâm ước lượng; seed và smoke dùng mã `00004` Ba Đình. Corpus offline chưa chuyển sang tọa độ danh mục này.

## Có gì
| Tệp | Nội dung |
|---|---|
| `corpus/tutors.json` | 40 hồ sơ gia sư tổng hợp (15 `ONLINE`, 14 `IN_PERSON`, 11 `BOTH`), dùng danh sách chọn ở `docs/decisions/cr/CR-017-danh-sach-chon.md` |
| `corpus/needs-dev.json` | 15 nhu cầu tập **dev**: chọn model, kiểm trọng số, sửa lỗi script |
| `corpus/needs-test.json` | 30 nhu cầu tập **test**: giữ riêng, chỉ chạy một lần |
| `corpus/geo.json` | Xã/phường tổng hợp có tọa độ giả để thử `d` |
| `labels/labels-dev.json`, `labels/labels-test.json` | Mẫu nhãn rỗng: `nhu cầu -> gia sư -> null`. **Chỉ Đính điền** |
| `eval.py` | Bộ chạy offline |
| `test_eval.py` | Kiểm tra tương đương với `MatchingScoreTest.java` và luật lọc/phá hòa |
| `results/dev-unlabeled.txt` | Kết quả chạy tập dev khi chưa có nhãn |

Mẫu nhãn chỉ liệt kê gia sư **qua lọc cứng** của từng nhu cầu (không phụ thuộc điểm hay model, nên không lộ kết quả test).

## Đính gán nhãn thế nào
1. Mở `labels/labels-dev.json` (182 ô) rồi `labels-test.json` (346 ô). Mỗi nhu cầu có danh sách gia sư; đọc `goal` của nhu cầu trong `corpus/needs-*.json` và hồ sơ trong `corpus/tutors.json`.
2. Thay `null` bằng một số nguyên: `0` không phù hợp, `1` phù hợp yếu, `2` phù hợp, `3` rất phù hợp. Chỉ xét độ phù hợp nội dung dạy với nhu cầu; giá, lịch, vùng, hình thức đã qua lọc cứng.
3. Gán nhãn **trước khi xem** điểm hay thứ hạng của A và B để không bị dẫn dắt. Nên gán tập dev trước, test sau, cách nhau một thời gian.
4. Ghi trong báo cáo: một người gán (Đính), nhu cầu và gia sư là tổng hợp.
5. Chỉ còn `null` ở nhu cầu nào thì script bỏ qua nDCG toàn tập (in "Chưa có nhãn của Đính: không tính nDCG"), nên điền đủ.

Nếu sửa corpus thì tạo lại mẫu bằng `--make-labels` (script từ chối ghi đè tệp đã có nhãn).

## Chạy
Cần model ở `ai-worker/models/e5s-v1` (hoặc `TB_EMBEDDING_MODEL_DIR`). Script tự tính SHA-256 từ chính hai tệp đó cho bộ nạp của ai-worker; việc đối chiếu hash đã duyệt vẫn làm theo `ai-worker/models/README.md`.

```powershell
cd ai-worker
$env:UV_SYSTEM_CERTS = "1"   # nếu lỗi chứng chỉ
uv run python ../scripts/eval/cr017/eval.py --split dev
uv run python ../scripts/eval/cr017/eval.py --split dev --make-labels   # chỉ khi sửa corpus
uv run pytest ../scripts/eval/cr017/test_eval.py
```

Tập test:

```powershell
uv run python ../scripts/eval/cr017/eval.py --split test
```
- Chạy test **một lần**: script ghi `results/test.lock`; lần sau từ chối trừ khi thêm `--force` (ghi lại trong lock). Chốt model và trọng số trên dev xong mới chạy test. Nên commit tệp lock sau khi chạy.
- Luật định trước (PLAN-MATCHING-AI mục 8): A làm mặc định **chỉ khi** nDCG@5 của A hơn B trên test **và** khoảng tin cậy bootstrap 95% của A−B không chứa 0; ngược lại B vẫn là mặc định và báo cáo nói rõ. Trên dev script chỉ in số, không áp luật.

## Script in gì
- Top-5 của A và B cho từng nhu cầu, kèm điểm làm tròn 6 chữ số.
- Độ phân tán cosine (min, median, max) trên ứng viên sau lọc cứng.
- Độ trễ mỗi nhu cầu (embedding nhu cầu, lọc và chấm điểm, xếp hạng), chi phí tiền (0, model chạy trên máy).
- Phân bố hiển thị: số lượt mỗi gia sư vào top-5, số gia sư không bao giờ hiện, Gini, độ giao nhau top-5 của A và B.
- Khi đủ nhãn: nDCG@5 (độ lợi `2^nhãn − 1`, lý tưởng lấy từ mọi gia sư đã gán nhãn của nhu cầu đó), bootstrap ghép cặp theo nhu cầu (10000 lần, seed 20261216), kết luận theo luật định trước. Nhu cầu không có ứng viên hoặc toàn nhãn 0 bị loại khỏi nDCG và được đếm.

## Khác biệt có chủ ý so với backend
- **Lịch** được rút gọn thành các cửa sổ rời (`MON_1800`...): `a = số cửa sổ phụ huynh muốn mà gia sư rảnh / số cửa sổ muốn` (0,5 nếu không chọn), và cần ít nhất một cửa sổ khớp. Backend tính trên lịch thật nở theo buổi.
- Chỉ cài các lọc cứng ảnh hưởng xếp hạng: hình thức, giới tính, lý lịch tư pháp, ngân sách, vùng dạy, lịch. Không có E1/E2, D8 (xác nhận lịch), B10 (giới hạn lớp), B12, khoảng đệm, E5 gia sư cũ.
- Cosine tính bằng numpy từ vector float32 của ONNX; backend dùng pgvector (`1 - khoảng cách cosine`), chênh lệch cỡ sai số số thực.
- Phần dev không dùng để "chọn model": chỉ có một model (`multilingual-e5-small`, ADR-0013).
