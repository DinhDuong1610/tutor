# ai-worker

Worker Python theo [ADR-0005](../docs/decisions/adr/0005-ai-worker-keo-viec.md): kéo tác vụ từ Spring qua `/internal/v1`, không có thông tin đăng nhập DB (INV-40). FK-18 bổ sung adapter OpenRouter cho tác vụ soạn nháp; Spring vẫn kiểm quyền, fencing và duyệt/công bố.

Đã có client, vòng claim và bộ trích xuất PDF/DOCX theo ADR-0012. Chạy bằng `uv run python -m tutorbridge_worker` sau khi đặt các biến môi trường dưới đây.

## Cách worker chạy
| File | Việc |
|---|---|
| `model.py` | Kiểu dữ liệu của `contracts/internal-openapi.yaml`. Phản hồi sai hợp đồng thì báo lỗi, không đoán |
| `client.py` | Gọi Spring bằng `urllib`. Lỗi gom thành `TaskGone` (404, 409), `Unauthorized` (401), `Rejected` (400, 413), `Unavailable` (5xx, mạng) |
| `runner.py` | Vòng claim, heartbeat, nộp kết quả, dừng an toàn |
| `settings.py` | Đọc cấu hình từ biến môi trường |
| `extractor.py` | Kiểm cấu trúc và trích PDF/DOCX trong tiến trình con, tối đa 60 giây/tệp |
| `ai/openrouter.py` | Gọi OpenRouter đúng một lần bằng HTTP thư viện chuẩn, không retry hoặc theo redirect |
| `embedding.py` | ADR-0013: kiểm SHA tệp, lọc lớp hai, ONNX CPU, pooling/L2 và handler EMBEDDING |
| `__main__.py` | Khởi động EXTRACTION/PLAN_DRAFT; chỉ thêm EMBEDDING khi model đã kiểm SHA nạp được; SIGTERM/SIGINT |

- **Mất tác vụ thì dừng hẳn.** Mọi lệnh của tác vụ nhận 404 hoặc 409 (`STALE_FENCING`, `TASK_CLOSED`) thì worker ngừng, không gửi gì thêm. Tác vụ mà worker bỏ dở sẽ được worker khác nhận lại khi hết lease, và fencing của Spring chặn kết quả muộn.
- **Heartbeat** chạy trên luồng riêng, mỗi lần cách một phần ba thời gian lease còn lại (1–30 giây). Bộ xử lý gọi `context.should_stop()` thường xuyên.
- **Sau `deadlineAt` không gửi gì.** Lỗi 5xx hoặc lỗi mạng thì thử lại với cùng token, chờ tăng dần tới 30 giây. Hợp đồng bảo đảm gửi lại cùng nội dung thì nhận cùng 200.
- **SIGTERM, SIGINT** (`install_signal_handlers`): làm xong tác vụ đang dở rồi dừng, không nhận thêm.
- **Log** chỉ có mã worker, mã tác vụ, mã lỗi. Không ghi token, không ghi nội dung tệp, kể cả thông báo lỗi của bộ xử lý (INV-41).

| Biến | Ý nghĩa |
|---|---|
| `TB_INTERNAL_URL` | Gốc của API nội bộ, kết thúc bằng `/internal/v1` |
| `TB_INTERNAL_TOKEN` | Token dịch vụ (xem `serviceAuth` trong hợp đồng). Không commit |
| `TB_WORKER_ID` | Tên worker trong log, mặc định là tên máy và số tiến trình |
| `TB_WORKER_POLL_SECONDS` | Thời gian chờ khi hàng đợi trống, mặc định 5 giây |
| `OPENROUTER_API_KEY` | Khóa chỉ từ môi trường; thiếu/rỗng thì không đăng ký provider, AI báo tạm không dùng được |
| `OPENROUTER_MODEL` | Mặc định `anthropic/claude-sonnet-5.5`; phải trùng model trong policy Spring |
| `OPENROUTER_BASE_URL` | Mặc định `https://openrouter.ai/api/v1`; bắt buộc HTTPS, không user/password/query/fragment |
| `TB_AI_USD_VND_RATE` | Tỷ giá USD → VND hữu hạn dương, bắt buộc; thiếu/sai thì không đăng ký provider |

Policy Spring phải có provider `openrouter`. Main dùng cấu hình OpenRouter trên để kiểm model/provider trước khi đọc bối cảnh và gọi nhà cung cấp. Không cần `TB_AI_PROVIDER`/`TB_AI_MODEL` cho adapter này. Worker không tự đọc `.env`; tiến trình khởi động phải cấp biến môi trường.

Worker gửi `usage: {"include": true}`, đọc `usage.cost` USD và tính `cost_vnd = ceil(usd * TB_AI_USD_VND_RATE)` bằng Decimal. Không đặt tỷ giá mặc định hoặc đoán phí từ token count. Theo quyết định Manager S1-AI2, phản hồi thành công thiếu chi phí dùng toàn bộ mức giữ chỗ `maxCostVnd`; lỗi sau khi gọi mà chưa rõ phí giữ `None` để Spring đối soát. Chi phí biết được (kể cả 0 hoặc vượt ngân sách) được giữ nguyên; vượt ngân sách không tạo nháp. Không retry.

Test live chỉ chạy khi `TB_OPENROUTER_LIVE=1`, có khóa trong môi trường và không có `CI`: `uv run pytest tests/test_openrouter.py -k live`. Lệnh này gọi API thật, có thể phát sinh phí; test mặc định không gọi mạng. Không log prompt, tài liệu, khóa hoặc nội dung lỗi nhà cung cấp.

## Lệnh
Cần Python 3.14 và [uv](https://docs.astral.sh/uv/) 0.13.9 trở lên. Chạy từ `ai-worker/`:

```bash
uv sync --locked                     # cài đúng bản trong uv.lock
uv run ruff check .                  # lint
uv run ruff format --check .         # định dạng; bỏ --check để sửa
uv run mypy                          # kiểm kiểu, strict
uv run pytest                        # test
uv run python -m tutorbridge_worker   # worker thật, cần Spring và cấu hình môi trường
```

- **Thêm hoặc nâng phụ thuộc:** `uv add <gói>` hoặc `uv lock --upgrade-package <gói>`. `exclude-newer = "14 days"` trong `pyproject.toml` chỉ cho chọn bản đã phát hành ít nhất hai tuần.
- **Không thêm driver DB hoặc SDK nhà cung cấp AI.** ADR-0013 cho phép `onnxruntime`, `tokenizers`, `numpy` và phụ thuộc đã rà trong `ALLOWED`; vẫn cấm torch/transformers/sentence-transformers. Gói được ghim trong `uv.lock`, giữ khoảng chờ phát hành 14 ngày.

Embedding CR-017 chạy hoàn toàn trên CPU, chỉ gọi HTTP Spring nội bộ. Thiếu tệp hoặc
SHA thì worker không claim EMBEDDING. Xem [models/README.md](models/README.md) cho ba
biến `TB_EMBEDDING_MODEL_DIR`, `TB_EMBEDDING_MODEL_SHA256`, `TB_EMBEDDING_TOKENIZER_SHA256`
và cách bố trí model sau khi S0 xin duyệt tải. Lỗi xử lý EMBEDDING để lease hết hạn;
không gọi failTask. Chưa có model thật trong gói M4, test thật skip có lý do.
- **Mọi gói trong `uv.lock` phải nằm trong `ALLOWED`** của `tests/test_dependencies.py`, kể cả gói kéo theo. Thêm gói mới thì thêm vào `ALLOWED` trong cùng PR và ghi lý do, để người rà thấy những gì được đưa vào.
- **Windows, khi gặp lỗi `invalid peer certificate: UnknownIssuer`:** thêm `--system-certs` vào `uv lock` hoặc `uv sync`, hoặc đặt biến `UV_SYSTEM_CERTS=1`.

Theo ADR-0012, ghim `pypdf==7.2.0`, `pypdfium2==5.15.2` qua `uv.lock`, bộ giải giữ quy tắc chờ 14 ngày. PDFium chỉ trích sau khi pypdf strict duyệt toàn bộ xref/object stream và lớp quét byte đã giải mã tên. DOCX dùng zipfile/XML chuẩn, không thực thi macro, không tải tài nguyên ngoài; giữ công thức OMML phân số, mũ và căn. Trang PDF dưới 50 ký tự không trắng chỉ vào `lowTextPages`, không tạo đoạn giả.

Tiến trình con có giới hạn địa chỉ 512 MiB trên Linux và timeout 60 giây trên cả Linux/Windows. Windows không có `resource`, nên chưa có giới hạn bộ nhớ ở đó. Chưa thay quét mã độc thật; chưa kiểm độ tương thích tệp xuất từ cả Word, LibreOffice và Google Docs.

Giấy phép wheel đã kiểm tại `pypdfium2-5.15.2.dist-info/licenses/`: wrapper BSD-3-Clause/Apache-2.0; PDFium BSD, cùng notice của ICU, FreeType, libjpeg, libpng, OpenJPEG, zlib và các thành phần trong `BUILD_LICENSES`. Giữ nguyên thư mục giấy phép/notice khi phân phối wheel hoặc đóng gói worker. Hai gói không kéo thêm phụ thuộc runtime.

Smoke test Spring thật: cài worker bằng `uv sync --locked`, từ gốc repo đặt `TB_WORKER_SMOKE=1` rồi chạy Gradle `test --tests 'com.tutorbridge.materials.worker.SpringWorkerSmokeTest'`. Test tự sinh PDF, DOCX, PDF mã hóa, chạy Python qua HTTP/security thật, kiểm REVIEW/FAILED và nội dung đã trích trong PostgreSQL Testcontainers. Không cần token hay dữ liệu người dùng thật; token test ngẫu nhiên chỉ truyền qua môi trường tiến trình con.
