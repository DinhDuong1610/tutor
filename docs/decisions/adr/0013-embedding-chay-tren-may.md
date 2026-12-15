# ADR-0013 Embedding chạy trên máy trong worker

**Trạng thái:** Hiệu lực (16/12/2026). Đính chọn chạy embedding trên máy bằng `multilingual-e5-small` (FK-24, CR-017). Cách chạy (mục Quyết định 2–6) là lựa chọn của S0, Đính xem lại được.

## Vấn đề
CR-017 cần điểm ngữ nghĩa `s` (BR03) giữa mục tiêu của nhu cầu và chuyên môn của gia sư. Văn bản nhu cầu có thể chứa thông tin về trẻ. OP-11 (model, số chiều) còn mở; `ai-worker/tests/test_dependencies.py` đang cấm `torch`, `transformers`, `sentence-transformers` ("Lát 2: không model trên máy"). Máy chạy demo có 16 GB RAM, chạy chung Postgres, Spring, Docker.

## Quyết định
| # | Chủ đề | Chọn |
|---|---|---|
| 1 | Model | `intfloat/multilingual-e5-small`, 384 chiều, đa ngữ có tiếng Việt. Đóng OP-11 cho R0: `embedding_configs` một bản ghi active `{model: multilingual-e5-small, dimensions: 384, config_version: e5s-v1}` |
| 2 | Bộ chạy | ONNX: `onnxruntime` (CPU) + `tokenizers` + `numpy`. **Không** dùng `torch`, `transformers`, `sentence-transformers` (giữ trong FORBIDDEN): nặng RAM và kéo nhiều gói |
| 3 | Tệp model | Bản ONNX của model trên, không commit vào git. Đặt ở thư mục cấu hình `TB_EMBEDDING_MODEL_DIR` (mặc định `ai-worker/models/e5s-v1/`, gitignore). Worker kiểm SHA-256 của `model.onnx` và `tokenizer.json` với giá trị ghim trong cấu hình; lệch thì từ chối chạy. Nguồn tải, dung lượng và giấy phép ghi vào `ai-worker/models/README.md`; S0 hỏi Đính trước mỗi lần tải (FK-24) |
| 4 | Cách tính | Tiền tố `query: ` cho nhu cầu, `passage: ` cho hồ sơ (cách dùng của e5); cắt 512 token; mean pooling theo attention mask; chuẩn hóa L2. Cùng đầu vào cho cùng vector (CPU, một luồng tính khi chạy test tái lập) |
| 5 | Ranh giới | Worker không chạm DB (INV-40), nhận văn bản đã lọc thông tin cá nhân từ Spring (CR-017 K15), chỉ lọc lớp hai (regex liên hệ, từ khóa sức khỏe). Không gọi mạng khi tính embedding |
| 6 | Phiên bản | Ghim gói trong `ai-worker/uv.lock`, bản phát hành ≥ 14 ngày (`exclude-newer`, như ADR-0012). Thêm `onnxruntime`, `tokenizers`, `numpy` và gói kéo theo vào `ALLOWED` trong cùng thay đổi |

## Hệ quả
- Không gửi văn bản nhu cầu của trẻ ra nhà cung cấp ngoài cho embedding.
- RAM worker tăng khoảng vài trăm MB khi nạp model (ước lượng, đo thật trong M4 và ghi vào báo cáo M10).
- Đổi model sau này: thêm cấu hình mới, tính lại nền, đổi active một lần (CR-017 §2.5).
- Chất lượng tiếng Việt của model nhỏ có thể thấp hơn model lớn; M10 đo bằng số thật, không tuyên bố ngoài bộ đo.

## Phương án không chọn
- `torch` + `sentence-transformers`: đơn giản hơn khi code, nhưng nặng RAM và đĩa.
- API embedding sau lọc PII: nhẹ máy, nhưng gửi dữ liệu trẻ ra nước ngoài (INV-48); Đính chọn chạy trên máy.
- `bge-m3` (1024 chiều, ~2 GB): nặng với máy 16 GB; để làm ứng viên phụ nếu M10 cần so.
