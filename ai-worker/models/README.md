# Model embedding trên máy (ADR-0013)

Nguồn model: [intfloat/multilingual-e5-small](https://huggingface.co/intfloat/multilingual-e5-small),
giấy phép MIT của intfloat (giữ kèm LICENSE khi bố trí tệp). Đầu ra 384 chiều,
512 token, tiền tố `query: ` / `passage: `, mean pooling theo mask rồi chuẩn hóa L2
theo model card. Bộ chạy: [ONNX Runtime CPU](https://onnxruntime.ai/docs/api/python/api_summary.html).

**Chưa có model trong repo/máy của gói M4. Không tự tải.** S0 hỏi Đính trước từng lần
tải theo FK-24. S0 cần ghi revision nguồn, nguồn bản xuất ONNX, dung lượng thực tế,
giấy phép và SHA đã duyệt khi chuẩn bị tệp. Chưa có số đo RAM/thời gian/model thật.

Sau khi được duyệt, bố trí bản ONNX tự chứa (không external-data sidecar) với đầu ra
`last_hidden_state`, input int64 `input_ids`, `attention_mask` (và `token_type_ids`
nếu graph yêu cầu), cùng `tokenizer.json` tương ứng trong `ai-worker/models/e5s-v1/`.
Worker không xuất ONNX và không cài torch/transformers. Thư mục models chỉ theo dõi
README và .gitignore; không đưa trọng số, tokenizer hoặc cache vào git.

PowerShell, từ thư mục repo:

```powershell
$env:TB_EMBEDDING_MODEL_DIR = "$PWD/ai-worker/models/e5s-v1"
Get-FileHash "$env:TB_EMBEDDING_MODEL_DIR/model.onnx" -Algorithm SHA256
Get-FileHash "$env:TB_EMBEDDING_MODEL_DIR/tokenizer.json" -Algorithm SHA256
# Đối chiếu hash với bản đã được S0 duyệt, rồi ghim chuỗi hex chữ thường:
$env:TB_EMBEDDING_MODEL_SHA256 = '<SHA-256 model đã duyệt>'
$env:TB_EMBEDDING_TOKENIZER_SHA256 = '<SHA-256 tokenizer đã duyệt>'
```

Thiếu tệp/hash, hash sai hoặc runtime không nạp được: worker vẫn xử lý EXTRACTION/
PLAN_DRAFT nhưng không claim EMBEDDING. SHA được kiểm trước khi nạp chính các byte
đã kiểm. Đổi model/hash cần khởi động lại worker. Mặc định thư mục được tính từ
package source, không phụ thuộc thư mục chạy; khi cài wheel nên đặt MODEL_DIR rõ ràng.
Model/config nhận từ Spring phải là `multilingual-e5-small` (hoặc tên có namespace
`intfloat/`) và `e5s-v1`. Spring đã thêm tiền tố; worker không thêm hai lần.

Lọc lớp hai bỏ cả câu có email, điện thoại VN, URL hoặc từ khóa sức khỏe; log chỉ
đếm câu. Từ khóa được đóng gói trong worker, test đối chiếu với tài nguyên Spring.
Hash gốc/config/fence được giữ khi nộp vector; không gửi lại văn bản. Nếu lọc hết,
model sai, dimension sai hoặc inference lỗi, không gọi failTask, để lease hết hạn.

Kiểm tra: `uv run pytest tests/test_embedding.py`. Ca model thật skip khi không có
model, không tự tải và không dùng encoder giả làm bằng chứng chất lượng AI thật.
