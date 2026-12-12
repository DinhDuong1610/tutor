# Kế hoạch 100 giờ: hoàn thiện R0

Mục tiêu: trong khoảng 100 giờ chạy liên tục, ba agent làm song song để mọi luồng R0 chạy được và demo được trên Android (Expo) và web quản trị, có AI thật. Quyết định nền ở [DECISIONS.md](DECISIONS.md); bảng việc ở [TASKS.md](TASKS.md).

**Lưu ý thật thà về ước lượng:** Lát 1 (51 API, 26 màn) mất khoảng hai tháng với hai người. Phần còn lại nhiều hơn: khoảng 75 API, 26 màn, cùng AI và worker. 100 giờ chỉ đủ nếu cả ba agent chạy gần như liên tục, giữ mức "phủ rộng" (FK-03) và Đính gỡ vướng nhanh. Hạn mức của gói Codex Plus và Gemini Pro sẽ làm có lúc phải chờ; khi đó Claude nhận bớt việc.

## Điểm xuất phát (12/12/2026)
- Hợp đồng `contracts/openapi.yaml` đã đủ 132 thao tác; bảng dữ liệu đã đủ 86 bảng (V1–V6). Phần thiếu là code backend và giao diện.
- Backend đã có 51 thao tác (Lát 1 cùng một phần Lát 2). Còn thiếu theo nhóm:

| Nhóm | Giao dịch | Số thao tác | Mô-đun |
|---|---|---|---|
| Học liệu, quyền nguồn | TX07, TX08, TX09, đọc TX15 | 15 | `materials.source`, `materials.access` |
| Bối cảnh, AI, soạn, duyệt, công bố | TX10–TX14, đọc TX15 | 13 | `materials.planning`, `materials.worker` |
| Đổi lịch, hủy buổi, kết thúc lớp, mục tiêu lớp | TX17–TX20, UC04 | 10 | `classes` |
| Nhật ký và xác nhận buổi | TX21–TX23 | 6 | `learning` |
| Bài tập, bài nộp, nhận xét, đáp án | TX24–TX28 | 14 | `learning` |
| Tiến trình, số đo | TX29 | 2 | `learning` |
| Hỗ trợ, quyền tạm, khóa tài khoản, nhật ký kiểm toán | UC14 | 14 | `privacy` |
| Yêu cầu xóa dữ liệu | UC16 | 4 | `privacy` |
| Lời mời học sinh (P1) | UC02 | 4 | `identity` |

- Màn hình còn thiếu: mobile GS06–GS10, CL03–CL08, PH10, HS01, AUTH07, COM02–COM04; web AD02, AD05–AD10 (WEB01, WEB02 đã có trang, cần rà lại).

## Luồng việc
Mỗi luồng sở hữu một vùng file. Không sửa file của luồng khác; cần thì ghi yêu cầu vào file trạng thái của luồng mình để Claude xử lý khi tích hợp.

Vai trò theo FK-05: Claude là Manager/BA (S0) và PM (nghiệm thu), Codex làm backend và AI, Gemini làm frontend.

| Luồng | Agent | Việc | Vùng file sở hữu |
|---|---|---|---|
| S0 | Claude Manager | Lập kế hoạch, giao việc, rà, quyết định, gộp nhánh, cấp số migration, sửa hợp đồng, `SecurityConfig`, `ArchitectureTest`, dữ liệu demo | file dùng chung, `docs/ai/` |
| PM | Claude PM | Nghiệm thu từng luồng theo UC, AC và AT; ghi biên bản vào `docs/evidence/` | `docs/ai/acceptance/`, `docs/evidence/` |
| S1 | Codex | Lát 2 nguồn: TX07–TX09, đọc nguồn, phía Spring của `/internal/v1`, trích xuất trong worker (TX08), sửa ý rà #357 | `backend/.../materials/source`, `materials/access`, `materials/worker`, `ai-worker/` |
| S2 | Codex (sau S1) | Soạn bài và AI: TX10–TX14, `getPublication`, tác vụ AI, adapter nhà cung cấp AI, điểm S (embedding) | `backend/.../materials/planning`, `ai-worker/` phần AI |
| S3 | Codex | `classes`: UC08 đổi lịch, hủy buổi, kết thúc lớp (TX17–TX20), UC04 mục tiêu lớp | `backend/.../classes/` |
| S4 | Codex | `learning`: UC09 nhật ký và xác nhận, UC12 bài tập, UC13 tiến trình | `backend/.../learning/` |
| S5 | Codex | `privacy` UC14, UC16; `identity` lời mời học sinh UC02 | `backend/.../privacy/`, phần lời mời trong `identity` |
| S6 | Gemini | Mobile: GS06–GS10, CL03–CL08, PH10, HS01, AUTH07, COM02–COM04, kèm test | `mobile/` |
| S7 | Gemini | Web quản trị: AD02, AD05–AD10; rà WEB01, WEB02, kèm test | `web/` |

Song song tối đa: 3 luồng Codex và 2 luồng Gemini cùng lúc (giới hạn của gói và của máy, vì mỗi luồng backend chạy PostgreSQL riêng qua Testcontainers).

`packages/api-client` sinh từ hợp đồng đã đủ, nên S6 và S7 làm giao diện ngay theo hợp đồng, test bằng mock, không cần chờ backend.

## Mốc
| Giờ | Mốc | Kết quả kiểm được |
|---|---|---|
| 0–4 | W0 Nền | Nhánh `dev` có đủ phần dở dang, test nền đạt, push lên repo riêng, tạo worktree và prompt cho từng luồng |
| 4–60 | W1 Làm song song | Mỗi luồng gộp vào `dev` theo lát nhỏ (một UC hoặc một nhóm giao dịch), mỗi lát có test |
| 60–85 | W2 Nối và demo | Giao diện chạy với backend thật; dữ liệu demo; chạy tay từng luồng demo bên dưới trên Android và web |
| 85–100 | W3 Nghiệm thu và báo cáo | Chạy AT01–AT20 trong phạm vi được; ghi bằng chứng vào `docs/evidence/`; ảnh chụp và số liệu cho báo cáo |

## Luồng demo cho báo cáo
| # | Luồng | UC | Luồng việc |
|---|---|---|---|
| D1 | Đăng ký, hồ sơ con, hồ sơ gia sư, xác minh của quản trị | UC01–UC03 | đã có |
| D2 | Nhu cầu, gợi ý (B và S), đề nghị, chốt lớp | UC04–UC07 | đã có; S2 thêm điểm S |
| D3 | Tải học liệu, kiểm đoạn nguồn, cấp và thu hồi quyền | UC10 | S1, S6 |
| D4 | Cấu hình AI và hạn mức (AD08); soạn bài bằng AI có nguồn, sửa, duyệt, công bố; phụ huynh đọc | UC11 | S2, S6, S7 |
| D5 | Đổi lịch, hủy buổi, học bù, kết thúc lớp; đổi mục tiêu lớp | UC08, UC04 | S3, S6 |
| D6 | Nhật ký buổi, phụ huynh xác nhận | UC09 | S4, S6 |
| D7 | Giao bài, học sinh hoặc phụ huynh nộp, gia sư nhận xét, mở đáp án | UC12 | S4, S6 |
| D8 | Tiến trình học của con, số đo đánh giá | UC13 | S4, S6, S7 |
| D9 | Vụ việc hỗ trợ, quyền tạm 24 giờ, khóa tài khoản, nhật ký kiểm toán | UC14 | S5, S6, S7 |
| D10 | Yêu cầu xóa dữ liệu và xử lý | UC16 | S5, S6, S7 |
| D11 | Mời học sinh, học sinh đăng nhập xem lịch và bài | UC02 P1 | S5, S6 |
| D12 | Hộp thông báo cho các sự kiện mới | UC15 | mọi luồng phát sự kiện, S0 rà |

## Vòng làm việc
1. Manager giao một việc (một lát nhỏ) cho Codex hoặc Gemini bằng `scripts/ai/dispatch.ps1`, chạy nền trong worktree của luồng.
2. Agent làm xong: commit trên nhánh luồng, cập nhật mục Trạng thái, báo kết quả và lệnh test.
3. Manager rà diff và chạy lại test. Đạt thì gộp vào `dev` và giao việc tiếp; chưa đạt thì giao lại kèm nhận xét cụ thể.
4. Khi một luồng demo (D1–D12) đủ backend và giao diện, PM nghiệm thu theo UC và AT, ghi biên bản; lỗi được Manager giao lại.

## Cách làm của mỗi agent
1. Làm trong worktree của luồng mình: `D:\IT\JOB\app\tutor-wt\<luồng>`, nhánh `feature/<luồng>-<việc>` tách từ `dev`.
2. Đọc `AGENTS.md`, file này, `docs/ai/DECISIONS.md`, file trạng thái `docs/ai/streams/<luồng>.md`, rồi đúng UC và file luồng `docs/design/f0X-*.md` của việc.
3. Làm theo lát nhỏ: một nhóm giao dịch, kèm test. Chạy test của phần mình trước khi commit. Commit thường xuyên, thông điệp tiếng Anh, có `[S#]`.
4. Sau mỗi lát: cập nhật `docs/ai/streams/<luồng>.md` (đã làm, lệnh test và kết quả thật, còn gì, cần gì từ luồng khác).
5. Không sửa file ngoài vùng sở hữu. Không push. Claude gộp vào `dev`, rồi luồng rebase lên `dev` mới.
