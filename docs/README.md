# Tài liệu TutorBridge

Điểm bắt đầu cho Đính, Huy và các agent. Cập nhật lần cuối: 11/12/2026.

## Trạng thái

Đã hoàn thành 8 nhóm tài liệu. Repo: https://github.com/DinhDuong1610/tutor-bridge, làm việc trên nhánh `dev`. Đã xong M0 của Lát 1, xem [bàn giao](plan/m0-ban-giao.md). Cổng phỏng vấn đã qua bằng chấp nhận rủi ro; chia việc theo CR-012. Nền backend, mobile, web (module N0, S1, B1–B4, M1–M5, W1–W3) đã merge vào `dev` ngày 06/11/2026 qua #63–#66 theo ngoại lệ OP-15. Đến 12/11/2026 đã merge thêm: tài khoản backend TB-8, TB-9 (#39, #80, #92, #108–#111), màn hình tài khoản mobile TB-10 (#78, #88, #90, #91, #93, #99), API hồ sơ con TB-11 (#113, #114), tài liệu UX-UI TB-87 (#94), Expo SDK 58 TB-117 (#118). Từ 13/11 đến 15/11/2026: màn hình hồ sơ con #67 (#119, #138), hợp đồng đọc kết quả xác minh cho gia sư #96 (#129), hợp đồng đăng nhập quản trị riêng #136 (#139), câu chữ AUTH06 #143 (#144), đóng OP-18, OP-19, OP-21 #146 (#147), sửa bảo mật sau rà TB-8, TB-9 (#153, #154), che log text local #85 (#155), 5xx của lệnh ghi là chưa rõ kết quả #83 (#133, #156), nền web của #95 (#151), ADR-0007 (#148), `Parties.isOwnStudent` cho TB-15 (#149). Thứ tự việc và Demo 1 ở [lat-1-demo-1.md](plan/lat-1-demo-1.md).

**Từ 16/11 đến 03/12/2026: xong chức năng Lát 1 từ M3 đến M6, đang nghiệm thu M7.**
- **M3:** hồ sơ gia sư, minh chứng, gửi duyệt #12 (#163, #167, #181, #183, #186, #190, #191); API quản trị xác minh và MFA #13 (#216–#220, #223, #249, #257); màn hồ sơ gia sư và trang chủ hai vai trò #14 (#192, #206, #209, #296, #297); web quản trị AD01, AD03, AD04 #68 (#253, #291), chặn liên hệ trong mô tả trước khi xác minh #210 (#317); thanh tab hai vai trò và màn Tài khoản #205 (#298).
- **M4:** API lịch rảnh #15 (#152, #164), API nhu cầu #16 (#180, #184, #211); màn lịch rảnh #69 (#241, #263, #293, #316), màn nhu cầu #70 (#259, #264–#267, #270).
- **M5:** API gợi ý theo phương án B #17 (#207, #213, #215); màn gợi ý #71 (#274, #275).
- **M6:** đề nghị #18 (#233–#235), `acceptOffer` qua HTTP #19 (#238), lớp và buổi #20 (#240), liệt kê lớp #97 (#258, #271), thông báo #21 (#236, #237), tra trạng thái lệnh #22 (#222, #244), `X-Operation-Id` #221 (#273); màn đề nghị #72 (#276, #277, #288), màn lớp #73 (#260, #272, #295), hộp thông báo #74 (#245, #279, #280, #290), xử lý chưa rõ kết quả trên app #75 (#289).
- **M7:** dọn receipt và outbox #24 (#201); test AT02, AT03, AT04 và bảng quyền #23 (#242, #250); kịch bản nghiệm thu [m7-nghiem-thu.md](plan/m7-nghiem-thu.md) (#311).
- **Giao diện:** nền v1 #95 (#188, #202, #208, #251); thiết kế v2 "Xưởng hình giấy" cho mobile #278 (#281–#287, #294).
- **Quyết định và hợp đồng:** CR-015 trần 10 hồ sơ con #232 (#301, #302); bỏ `reason` khỏi `ReasonInput` #231 (#299, #300); vai trò ứng dụng không sửa, xóa được `audit_events` #248 (#303). Đóng OP-28, OP-33, OP-34, OP-35.

**Còn mở:**
- #23: chạy nghiệm thu trên máy Đính theo [m7-nghiem-thu.md](plan/m7-nghiem-thu.md), ghi biên bản vào `evidence/`, Đính và Huy tự ghi xác nhận trên Issue. Test tự động trên máy Huy ngày 03/12/2026 (`dev` 86e16b0): backend 1003 ca, frontend 825 ca, 0 hỏng; chỉ để tham khảo, không thay biên bản.
- OP-11 (#137): chờ lần đo 2 (mục tiêu giả do Đính viết). Huy chốt ngày 03/12/2026: worker embedding tính là chỉ CPU. Lát 1 chạy phương án B.
- #239: đo độ trễ thông báo p95 cùng bài thử tải NFR10/AT16, chờ máy chủ thử chung.
- Sau Lát 1: #292, #312, #313, #314, #315.

**Giai đoạn 2: Lát 2 của R0a (CR-016, Đính chọn 04/12/2026).** Nguồn, soạn thủ công, duyệt và công bố (UC10, UC11), AI tắt; dựng `ai-worker/` cho trích xuất tệp. Phạm vi ở [r0a-scope.md](context/r0a-scope.md#lát-2-nguồn-soạn-và-duyệt), kế hoạch ở [lat-2-ke-hoach.md](plan/lat-2-ke-hoach.md), Issue #325–#339, mốc M8–M11. Đang ở bước 1 (07–19/12/2026), mốc M8.
- **Đã merge đến 11/12/2026:** mở phạm vi #324 (#340); thiết kế GS06–GS10, CL06 #325 (#351); hợp đồng tải nội dung học liệu và V23 #326 (#350); hợp đồng `/internal/v1` #327 (#355); khung `ai-worker/` #328 (#342); kho tệp dùng chung và luật bốn gói `materials` cho #330 (#356); ADR-0012 thư viện trích xuất cho #331 (#358).
- **Đang mở:** client và vòng claim của worker #328 (#357); phía Spring của `/internal/v1` #329 (chờ Đính trả lời câu hỏi trên Issue); hợp đồng đoạn nguồn không dùng #352.

| Nhóm | Nội dung | Vị trí | Trạng thái |
|---|---|---|---|
| 1 | Baseline và quyết định | `decisions/`, file này | Đã xác nhận; còn các mục OP |
| 2 | Yêu cầu: PRD/SRS, quy tắc nghiệp vụ, UC | `baseline/` | Đã xác nhận |
| 3 | Thiết kế: kiến trúc, F01–F06, giao dịch, ADR | `design/`, `decisions/adr/` | Đã xác nhận; hợp đồng `/internal/v1` ở `contracts/internal-openapi.yaml` (#355) |
| 4 | Context cho agent: `AGENTS.md`, bất biến, sơ đồ mô-đun, thuật ngữ, phạm vi Lát 1 | `context/`, `../AGENTS.md` | Đã xác nhận |
| 5 | Playbook và skills | `playbooks/`, `handoff/`, `.claude/skills/`, `.agents/skills/` | Đã xác nhận |
| 6 | Quy trình nhóm: Git, PR, review, CI, GitHub | `process/`, `../.github/`, `../.githooks/` | Đã xác nhận |
| 7 | Kế hoạch Lát 1: mốc, Issue tách backend và giao diện, ước lượng | `plan/` | Đã xác nhận; chia lại theo CR-012 ngày 06/11/2026 |
| 8 | UX-UI mobile và web: định hướng, token, component, đặc tả màn hình, quy ước Figma | `design/ui/` | Đã duyệt v1 (Đính, 10/11/2026), merge qua #94; Đính làm và duyệt (CR-013). Đưa vào code ở #95. Mobile đã duyệt v2 "Xưởng hình giấy" (Đính, 29/11/2026), đưa vào code ở #278; web quản trị giữ v1, v2 để #315 |

## Thứ tự ưu tiên khi tài liệu mâu thuẫn

1. Yêu cầu đã xác nhận và CR có hiệu lực
2. Quyết định thiết kế đã xác nhận
3. Phụ lục hợp đồng cùng phiên bản
4. Thiết kế giao diện đã duyệt, chỉ cho phần nhìn (ADR-0011)
5. Tài liệu lịch sử

Tài liệu mới hơn không tự động thắng. Khi các nguồn đã xác nhận mâu thuẫn, dừng phần bị ảnh hưởng và lập CR.

## Bản đồ tài liệu

| Vị trí | Nội dung |
|---|---|
| [decisions/decision-register.md](decisions/decision-register.md) | 42 quyết định và các việc còn mở (OP) |
| [decisions/change-requests.md](decisions/change-requests.md) | Thay đổi sau xác nhận (CR) |
| [baseline/](baseline/README.md) | PRD/SRS dạng Markdown: BR, quyền, trạng thái, UC, NFR, AT, truy vết |
| [context/](context/) | Bất biến, bản đồ mô-đun, phạm vi Lát 1, thuật ngữ, quy ước code |
| [playbooks/](playbooks/README.md) | 6 quy trình dùng chung, gọi được từ Claude và Codex |
| [process/](process/git-workflow.md) | Quy trình Git, review, CI, thiết lập GitHub |
| [plan/](plan/lat-1-ke-hoach.md) | Kế hoạch Lát 1: mốc, Issue, ước lượng; [bàn giao sau M0](plan/m0-ban-giao.md); [kế hoạch Lát 2](plan/lat-2-ke-hoach.md) |
| [design/](design/README.md) | Kiến trúc, đường mở rộng, F01–F06, API, dữ liệu, UX-UI ([design/ui/](design/ui/README.md)) |
| [decisions/adr/](decisions/adr/) | Quyết định kiến trúc ADR-0001 đến ADR-0012. Trạng thái từng ADR ghi ở đầu file; ADR-0011 đang đề xuất |
| [appendix/g3_ky_thuat_v0_1/](appendix/g3_ky_thuat_v0_1/) | OpenAPI, từ điển dữ liệu, ERD, SQL, truy vết FR. Giữ nguyên bản, không sửa tay |
| [evidence/](evidence/) | Kết quả kiểm chứng thực tế |
| [source-docx/](source-docx/) | 8 tài liệu Word gốc, chỉ để đối chiếu |

## Tài liệu Word gốc

| File | Nội dung |
|---|---|
| `01_De_cuong_Y_tuong.docx` | Tầm nhìn sản phẩm, rộng hơn R0 |
| `02_Ke_hoach_Tong_the_v2_0.docx` | Kế hoạch G0–G8 |
| `03_G0_G1_Tong_ket_Hop_nhat_v1_1.docx` | Tổng hợp nội bộ, chưa có phỏng vấn |
| `04_G2_PRD_SRS_Hop_nhat_v1_1.docx` | Yêu cầu chính |
| `05_G2_Ra_soat_Nghiem_thu_v1_2.docx` | Nghiệm thu hồ sơ G2 |
| `06_G3_Thiet_ke_Hop_nhat_de_Ra_soat_v0_1.docx` | Thiết kế chính |
| `07_Ra_soat_Tong_the_G0_G3_v0_1.docx` | Rà soát tổng thể |
| `08_So_Xac_nhan_Dinh_Huy_v0_1.docx` | Sổ xác nhận gốc, chưa điền |

Gói đầy đủ cả tài liệu G3 01–08 nằm tại `D:\DOWNLOAD\TutorBridge_Toan_bo_Ho_so_G0_G3_Gui_Huy_v0_1`, chỉ có trên máy của Đính.
