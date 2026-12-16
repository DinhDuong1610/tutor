# Bàn giao chung

Cập nhật: 13/12/2026, Claude (S0).

## 16/12/2026 tối: Đính duyệt CR-017 (FK-27, S0)
- M11 vòng 3 đã gộp: PH08 nút "Gửi đề nghị cho <tên>" và giá mỗi buổi ở tóm tắt đáy; PH07 giá trên nút. Jest offers+matching 131/131, typecheck mobile đạt; chưa chụp lại ảnh.
- Đính bỏ qua M10 (FK-28): B-v2 giữ mặc định, không kết luận AI tốt hơn. `dev` đã push tới `f0a18d6` (bỏ qua hook pre-push một lần theo lời Đính).

## 16/12/2026 chiều: CR-017 nghiệm thu đạt, chờ Đính duyệt (S0)
- Vòng 1: API đạt hết, giao diện 6/9. M11-fix (S6 mobile, S7 AD04, S4 script `-Wipe` dọn kho local) đã gộp `a4d673d`. Vòng 2: 9/9 màn ≥4/5, smoke 17/18, `-Wipe` + seed trên DB sạch đạt.
- Không chặn còn lại: nút PH08 chưa kèm tên gia sư và giá ở tóm tắt đáy; PH07 giá đặt dưới nút. M10 chờ Đính gán nhãn.

## 16/12/2026 trưa: CR-017 đủ gói, đang nghiệm thu (S0)
- Gộp M6 khoảng đệm (S3, V68, 357 test lớp liên quan), M12 xóa dữ liệu CR-017 (S5, V69, 187), M9 seed và smoke (S4, 14). Rà chuyên gia: không chặn; ghi chú ở DECISIONS 16/12.
- M6/M12 đổi số sang V68/V69 vì M13 đã gộp V67 (DECISIONS).
- Danh mục địa giới đầy đủ `backend/src/main/resources/divisions/vn2025-v520.csv` (34 tỉnh, 3.321 xã, MIT, tâm ước lượng), runtime mặc định (`TB_DIVISION_CATALOG`); test dùng `demo-1`. Seed và smoke dùng xã `00004` Ba Đình.
- Cổng backend trên `dev`: 1553 test, 1 lỗi do test catalog đếm số dòng cũ, đã sửa (`MatchingM1HttpTest` + `DemoSeedTest` chạy lại đạt).
- `verify.ps1 -Backend` có lần chạy xong test nhưng không thoát (treo sau 07:44); chạy thẳng `gradlew test` thì thoát bình thường.
- M10 `scripts/eval/cr017`: 40 gia sư, 15 nhu cầu dev, 30 test (tổng hợp, chờ Đính duyệt), nhãn trống; tập dev: cos co cụm 0,81–0,91, top-5 A và B trùng 93%. Đính gán nhãn rồi chạy `--split dev`, `--split test` một lần.

## 16/12/2026 sáng: CR-017 gợi ý gia sư bằng AI và địa điểm (S0)
- Đính chốt danh mục tiêu chí (FK-23) và duyệt kế hoạch [PLAN-MATCHING-AI.md](PLAN-MATCHING-AI.md) cùng 10 điểm theo đề xuất S0 (FK-24). CR-017 hiệu lực; INV-39 (khoảng đệm), INV-41 mở rộng; ADR-0013 (embedding `multilingual-e5-small` chạy bằng ONNX trên máy).
- M0 xong: hợp đồng công khai 151→154 thao tác, nội bộ 8→10 (`a8a993c`; trường phản hồi mới để không bắt buộc tới khi các gói điền); `ContractTest`, `InternalContractTest` đạt; typecheck đạt. Dải migration V56–V66 ở DECISIONS "Manager chọn"; gộp theo số tăng dần.
- Đợt 2 đang chạy (dispatch nền): M1 S3, M2 S5, M3 S1 (Codex); M7a S6 (Gemini, chỉ component và hook, chưa nối màn); M0-UI (frame Figma, chờ Đính duyệt). Phụ lục B danh sách chọn chờ Đính duyệt câu chữ.
- Docker Desktop đã được S0 bật lại để chạy Testcontainers.
- Tiếp theo: rà và gộp M1→M2→M3 theo số migration, chạy cổng; đợt 3 M4 (S2), M5 (S4), M8 (S7), M12 (S5); M7 khi frame được duyệt.

## 16/12/2026: dữ liệu demo như thật, chạy trên iPhone (S0)
- FK-22: S4-8 đã gộp `dev` (`61157ba`): nội dung seed tiếng Việt tự nhiên, bỏ `[DEMO]`; PH-A 2 con, GS-1 3 lớp, L1 luôn ≥2 buổi tương lai, bài soạn MANUAL đã công bố, thông báo đã/chưa đọc. Email giữ `*@demo.test`. Test seed 12/12; smoke trên DB sạch **17/17**.
- `TB_DEMO_PASSWORD` phải 15–128 ký tự (quy tắc UC01, `PasswordHasher`); Đính đã đổi mật khẩu mới trong `.env`.
- Smoke tạo dữ liệu `[DEMO SMOKE]`: muốn DB sạch cho người xem thì sau smoke chạy lại `down.ps1 -Wipe` + `up.ps1` + `seed.ps1`.
- iPhone (Expo Go, SDK 58): cổng 8081 trùng Apache `httpd` của Đính, dùng 8090. Lệnh trong `mobile/`: `EXPO_PUBLIC_API_URL=http://<IP Wi-Fi>:8080/api/v1 REACT_NATIVE_PACKAGER_HOSTNAME=<IP Wi-Fi> CI=1 npx expo start --lan --port 8090`; mở `exp://<IP Wi-Fi>:8090`. Không sửa `mobile/.env.local` của Đính (đang trỏ địa chỉ khác).

## 16/12/2026 rạng sáng: đủ 18 màn mobile P0 còn lại, cổng backend đạt (S0)
- Cổng backend đầy đủ: **1435 test, 0 lỗi** (2 bỏ qua), sau thay đổi CORS.
- 18 màn mobile P0 chưa từng chấm (AUTH01–06, PH07, PH09, PH10, GS03, GS07, CL03–06, COM02–04): vòng 1 11/18, U5 (S6) sửa 7 màn, vòng 2 **18/18** (`docs/ai/acceptance/report-2026-12-15-rest{,2}.md`). Mobile Jest 1016/1016.
- Quyết định S0: COM04 giữ nút xóa tài khoản khi còn lớp, kèm cảnh báo hệ quả (UC16 ngoại lệ).
- `shots.mjs` nhận `-` thay email để chụp màn chưa đăng nhập.
- Khoảng hở nhỏ (không chặn): chưa chụp tab "Tất cả" của CL03, AUTH01 khi đã chọn vai, phần cuối COM04 chi tiết (đã grep: không còn "embedding").
- Smoke không AI (`-NoWorker`, không `-AiMoneyCapVnd`) báo D04 AI hỏng "chưa có trần chi"; chạy đủ thì dùng `-AiMoneyCapVnd 50000` và bật worker.

## 15/12/2026 khuya: màn AI gia sư đạt 4/4 với AI thật (S0)
- U4-AI (S6) đã gộp `dev`: khối hạn mức lấy từ API, Notice "Do AI tạo nháp", dòng nguồn từng hoạt động, chủ đề bắt buộc. Mobile Jest 1007/1007.
- Nghiệm thu GS08, GS09, GS10 với AI thật: 2/4 → **4/4** (`docs/ai/acceptance/report-2026-12-15-ai{,2}.md`). Mỗi lượt smoke AI tốn ~410–460 VND.
- Chụp màn AI: `smoke.ps1 -AiMoneyCapVnd 50000 -LeaveAiEnabled` (bước D04 thủ công sẽ báo hỏng vì AI đang bật, đúng dự kiến), lấy `plan_versions` origin AI mới nhất, rồi `shots.mjs` các route `/tutor/classes/<L1>/plans/new`, `/tutor/plans/<id>/{draft,activities/1,review}`.
- Nhỏ chưa sửa (không chặn): tiêu đề "Chỉnh sửa hoạt động 1" so với đặc tả "Hoạt động 1"; chip và Notice AI ở GS09 lặp ý; chưa chụp phần cuộn của GS08 và màn sửa hoạt động.

## 15/12/2026 đêm: quyết định FK-17..FK-21, AI thật, smoke 17/17 (S0)
- Đính chốt: FK-17 cắt xóa phạm vi STUDENT; FK-18 OpenRouter, model `anthropic/claude-sonnet-5.5`; FK-19 push `dev` + `feature/S#`; FK-20 gộp nhánh PM; FK-21 trần chi AI 50.000 VND.
- Gộp `dev`: S5-7 (chặn STUDENT, D10 xóa tài liệu riêng của smoke), S1-AI/AI2/AI3 (adapter OpenRouter, quy đổi VND theo `TB_AI_USD_VND_RATE`, `up.ps1` bật worker, smoke D04 AI thật).
- `.env` (gitignored, không in giá trị) đã có `OPENROUTER_API_KEY`, `TB_AI_USD_VND_RATE=26000`, `TB_INTERNAL_TOKEN` + `TB_INTERNAL_TOKEN_HASHES` (SHA-256 hex của token, phải khớp) + `TB_INTERNAL_URL`. Khóa OpenRouter từng được dán vào chat: khuyên Đính tạo khóa mới sau demo và đặt giới hạn chi trên OpenRouter. Vẫn khuyên đổi `TB_DEMO_PASSWORD`.
- Demo đầy đủ có AI: `down.ps1 -Wipe`, dời `backend/var`, nạp `.env`, `up.ps1 -NoWeb -NoExpo -BackendStartMinutes 20` (máy ít RAM, backend có lúc mất 12 phút), `seed.ps1`, `smoke.ps1 -AiMoneyCapVnd 50000`. Kết quả: **17/17**, D04 AI chi 447 VND, smoke tắt lại chính sách AI.
- Đã push origin: `dev` (một lần vượt hook theo Đính), 7 nhánh feature, nhánh PM. Các commit sau đó chưa push; push `dev` lần sau cần Đính cho vượt hook lại hoặc đổi hook.
- Còn: cổng backend đầy đủ (bị dừng vì thiếu RAM, chạy lại khi Đính cho), chụp/chấm màn AI trên mobile (PH/GS soạn nháp AI) khi có AI thật.

## 15/12/2026 tối: web quản trị đạt 9/9 (S0)
- CORS: khi đặt `cors-origins` (Expo web), admin origins được gộp vào để web quản trị đăng nhập được (`75ce38b`). Next dev không còn ghi tham số server action (từng lộ mật khẩu demo vào `tutor-runs/*.log`; đã xóa log; **khuyên Đính đổi `TB_DEMO_PASSWORD` rồi wipe + seed**).
- S7-7, S7-8 (web), S4-7 (`qt-ai@demo.test`, chỉ `CONFIGURE_AI`) đã gộp `dev`. Nghiệm thu web: 4/6 → 7/9 → 9/9, báo cáo `docs/ai/acceptance/report-2026-12-15-web{,2,3}.md`. Smoke 15/16 (D10 chờ phạm vi STUDENT).
- Chụp web: bật backend demo với `TUTORBRIDGE_SECURITY_ADMIN_ORIGINS=http://localhost:3000,http://localhost:3001`, web `TB_API_URL=http://127.0.0.1:8080/api/v1 TB_WEB_ORIGIN=http://localhost:3001 npx next dev -p 3001`, rồi `node scripts/demo/admin-shots.mjs <dir> qt-xx@demo.test NAME=/admin/...` (`TB_SHOT_FULL=1` để chụp cả trang). Vai: QT-KT overview/audit, QT-XM verifications, QT-QL accounts, QT-HT cases, QT-AI ai-policy, QT-RT privacy.
- Còn: cổng đầy đủ sau CORS (backend chỉ chạy nhóm platform.web + ArchitectureTest), các ca trạng thái phụ của web, quyết định của Đính (STUDENT/D10, nhà cung cấp AI, push, gộp nhánh PM).

## Đã làm
- Kế hoạch [PLAN-R0.md](PLAN-R0.md) qua 3 vòng rà, Đính duyệt phương án B (FK-14: cắt P1). Vòng 4 rà riêng hợp đồng: các quyết định ghi ở DECISIONS, mục "S0 vòng 4".
- Hợp đồng: public 150 thao tác, nội bộ 8 (`e66ab52`). Backend trả `accountId`, capability quản trị, `Session.makeupForId`. `resultState` chưa bắt buộc tới khi S3 làm bản chiếu.
- `/internal/v1` có chain riêng (token băm SHA-256, `TB_INTERNAL_TOKEN_HASHES`); CORS cho Expo web; bản web của lưu phiên và chọn tệp; cổng `SupportOriginals`, `RevocationImpact`; `scripts/demo/up.ps1`, `down.ps1` (`f6d334c`).
- `dev` = `chore/fork-baseline` + S3, S6, S7, S1 (S4 đã có trong nền). Đã sửa khi gộp: web gửi `audience` trên tin nhắn hỗ trợ; assertion AT04 tách buổi gốc và buổi học bù (theo ghi chú S3).

## Lượt W1 đầu (13/12/2026)
- Gộp vào `dev`: S1-1 (TX15, worker), S4-2 (sự kiện đánh giá buổi, K1, K13, lịch sử nhật ký), S3-2 (TX19–TX20, UC04, bản chiếu `resultState`), S6 (CL03, CL01, CL04), S7 (AD10, AD05, AD06–AD07 đủ). S0 thêm `ClassAccess.lockClass`; profile local bật Flyway `out-of-order` (dải số FK-09).
- Cổng kiểm `dev`: backend 1133/1133; api-client 3, shared 22, mobile 731, web 218; worker ruff, mypy, pytest 71/71.
- Lưu ý máy này: file kiểu route `mobile/.expo/types/router.d.ts` cũ làm typecheck hỏng sau khi gộp route mới; xóa file đó rồi chạy lại.
- Đang tạm dừng chờ hồi token. Việc tiếp theo ở [TASKS.md](TASKS.md).

## Kết quả kiểm (13/12/2026)
- Nhánh nền `f6d334c`: backend 1084/1084.
- `dev` sau gộp: frontend lint, typecheck đạt; api-client 3, shared 22, mobile 695, web 183. Worker: ruff, mypy đạt, pytest 60/60. Backend: xem lượt cổng kiểm mới nhất trong `..\tutor-runs\dev-gate-backend2.log`.
- Expo web: màn đăng nhập hiện đúng, gọi được API từ trình duyệt.

## Còn lại
Xem "Việc của S0 đang chờ" trong [TASKS.md](TASKS.md).

## Vướng
- Chưa có nhà cung cấp AI và khóa.
- Nhánh PM chưa gộp vào nền (chờ Đính cho phép gộp nhánh của phiên PM).

## Lệnh
```powershell
powershell -File scripts\demo\up.ps1      # DB, backend :8080, web :3000, Expo web :8081
powershell -File scripts\demo\down.ps1
$env:TEMP='C:\gtmp'; $env:TMP='C:\gtmp'; backend\gradlew.bat -p backend test
npm ci; npm run lint; npm run typecheck; npm test
cd ai-worker; $env:UV_SYSTEM_CERTS=1; uv sync --locked; uv run pytest
```

## 13/12/2026 chiều: Codex hết credit
- Codex báo "Your workspace is out of credits" (S5 lúc 14:25, S2 dừng cùng lúc). Đính cần nạp credit thì các luồng backend mới chạy tiếp.
- Đã có trên `dev`: S1 (TX07, worker PDF/DOCX, TX09), S7 (AD08, AD05 tra cứu, AD09, AD02), các cổng `AdminCapabilities` và `AccountStatus`, `scripts/verify.ps1`, giới hạn bộ nhớ Gradle, các quyết định câu hỏi S1/S5.
- Còn dở, chưa gộp:
  - S2-1: file chưa commit trong worktree S2 (planning, AI policy, V27, V28). Chưa test.
  - S5-2: 2 commit `485b1dd`, `3d41da7`. Chưa gộp `52263c1` (`AccountStatus`) vào nhánh S5.
  - S4: sửa test `LessonLogPolicyTest` cho cô lập, đang chạy lúc ghi.
  - S6 (Gemini): giao 2 lần, cả 2 lần đứng 45 phút không làm gì (mã 125). Không có commit mới; 31 file vẫn chưa commit. Có thể Antigravity hết hạn mức hoặc bị treo.
- Test web AD01 `sign-in-form` chập chờn khi máy nặng tải (chạy riêng thì đạt 17/17): S7 làm cho ổn định ở lượt sau.

## 13/12/2026 tối: Codex hết credit lần 2
- Đã có trên `dev`:
  - S1: `SourceOwners`, `SourceSegments`.
  - S2-1: TX10–TX11.
  - S3: `AccountClasses`.
  - S4: S8-1 seed và S8-2 seed học liệu.
  - S6a: CL05, GS07–GS10, CL06.
  - S6b: COM02–COM04, PH10.
  - S0:
    - V45 điền `resultState` và đổi trường thành bắt buộc.
    - `ClassGoals.effective`.
    - `USE_AI` không còn ngầm cho chủ nguồn.
    - Sửa hợp đồng `readSupportOriginal`.
- Chưa gộp hoặc còn dở:
  - S5: AD05 xong; S5-3 (UC16) dở, có file chưa commit trong worktree S5 (V51, test context).
  - S2-2 và kịch bản kiểm luồng demo (lane A): xem log trong `tutor-runs`.
  - S6a (Gemini): lối vào cho S6b, GS07, COM01, PH01, GS01.
- Gemini chỉ chạy được một hội thoại mỗi lúc: giao S6a và S6b lần lượt, không song song.
- Môi trường local cần `TB_ERASURE_LEDGER_KEY` trong `.env` khi S5 được gộp; thiếu khóa thì health báo DOWN.

## S0, 13/12/2026 tối: gộp S5/S6a/S4-smoke, giao S4-3, S5-3, S6-polish-2
- Gộp vào `dev`: `feature/S5-privacy` (S5-1, S5-2, AD05, một phần S5-3), `feature/S6-mobile` (a11y polish), `feature/S4-learning` (`scripts/demo/smoke.ps1`). `SchemaMigrationTest` lên 94 bảng, module-map thêm 3 bảng privacy.
- Gate `scripts/verify.ps1 -Backend`: VERIFY OK, backend 1379/0 lỗi, mobile 852, web 266 (+3+22 gói chung), worker 161.
- DECISIONS: hai dòng S5 về giữ tối thiểu UC16; dòng hết hạn hold **cần Đính xác nhận** (xóa dữ liệu, có cờ `tutorbridge.privacy.hold-lapse-purge`).
- Đang chạy: Codex S4-3 (`getClassProgress`, `getEvaluationMetrics`), Codex S5-3 (hold UC16), Gemini S6-polish-2 (cảnh báo React prop `acc…` trên Expo web). Brief ở cuối từng `docs/ai/streams/S#.md`.
- Ảnh tiến độ ở `docs/ai/progress/r0-13-12/` (chụp bằng `scripts/demo/shots.mjs`, chạy trong Git Bash cần `MSYS_NO_PATHCONV=1`).
- Tiếp theo: rà và gộp ba nhánh, seed privacy (S8-2), chạy lại `smoke.ps1`. Vẫn chờ Đính: nhà cung cấp/model AI và khóa trong `.env`, quyền push, OK gộp nhánh PM.

## S0, 14/12/2026: chuyển sang Claude Code CLI (bàn giao giữa chừng)
Phiên desktop dừng vì Đính đổi tài khoản. Tiếp tục bằng CLI: `claude --resume e4973c5a-8dc7-42aa-b3c0-23e4a9818568` trong `D:\IT\JOB\app\tutor`.

**Đã xong hôm nay (trên `dev`):**
- Đã gộp S5-4 (FK-15, giải phóng hold, migration V55), S6 (cảnh báo prop SVG trên web), S7 (nút giải phóng hold), S4-3 (`getClassProgress`, `getEvaluationMetrics`, cổng `ClassSchedule`), S1 (seed nguồn PDF).
- Gate gần nhất VERIFY OK: backend 1410, mobile 855, web 271, worker 161, đều đạt (trước khi gộp S1; chưa chạy lại sau S1).
- `scripts/ai/dispatch.ps1`: thêm bộ canh cho Codex. Xong rồi mà không thoát thì dừng sau 2 phút; không có output 45 phút thì cũng dừng.
- Sửa `smoke.ps1`. Smoke hiện đạt 14/16; hỏng D09 `/admin/audit` (S5-5 đang làm) và D10 scope STUDENT (chờ Đính).
- PM nghiệm thu khắt khe, có hai báo cáo:
  - `docs/ai/acceptance/report-2026-12-14-functional.md`: khoảng 66% bản P0.
  - `docs/ai/acceptance/report-2026-12-14-ui.md`: 1/21 màn khớp Figma.
- Đính duyệt FK-16: dựng lại giao diện mobile theo Figma v2. Kế hoạch ở `docs/ai/PLAN-UI-V2.md`.
- Đã ghi vào DECISIONS: FK-15 (hold không tự hết hạn), FK-16, và số đo AUDIT (B = ALL).

**Đang chạy lúc dừng (sẽ chết khi đóng app, cần kiểm lại):**
- Codex S4-4: chỉ số MATCH_FUNNEL B=ALL, giữ chân 28 ngày. Brief ở cuối `docs/ai/streams/S4.md`. Log mới nhất `..\tutor-runs\S4-codex-*.log`.
- Codex S5-5: `listAuditEvents`, `retryPrivacyStores`. Brief ở cuối `docs/ai/streams/S5.md`.
- Subagent soạn đặc tả Figma v2: cần ra `docs/design/ui/v2/components.md`, `docs/design/ui/v2/screens.md` và cập nhật `docs/design/ui/README.md`. Nếu chưa có file thì chạy lại (cần Figma MCP; file Figma `uuEo9SH3LxWcFbbHHFFBgl`, trang `87:2`, danh sách node trong `report-2026-12-14-ui.md`).
- Demo: backend `:8080`, Expo `:8081`, web admin `:3001`. Dừng bằng `scripts/demo/down.ps1`; tiến trình web 3001 chạy riêng bằng `npx next dev -p 3001`. Không đụng cổng 3000 (dự án khác của Đính).

**Việc tiếp theo, theo thứ tự:**
1. Kiểm worktree S4 và S5: có commit mới thì rà rồi gộp. Chưa xong thì giao lại cùng brief.
2. Khi đã có đặc tả v2, giao U1 song song theo `docs/ai/PLAN-UI-V2.md`:
   - U1a cho Gemini: `dispatch.ps1 -Agent antigravity -Stream S6`.
   - U1b cho Codex: `-Stream S6b`.

   Sau đó gộp, chạy gate rồi đến U2, U3.
3. Chạy gate sau khi gộp S1, S4-4, S5-5: `powershell -File scripts/verify.ps1 -Backend`.
4. Chờ Đính quyết: xóa hồ sơ con (scope STUDENT) giữ hay cắt; nhà cung cấp AI; quyền push; gộp nhánh PM.

**Lưu ý môi trường:**
- `TB_ERASURE_LEDGER_KEY` trong `.env` phải là base64 của 32 byte (đã sửa).
- Seed và smoke chạy trong Git Bash: `set -a; . <(tr -d '\r' < .env); set +a`.
- Khi chạy `shots.mjs` cần `MSYS_NO_PATHCONV=1`.
- Thư mục object store cũ đã chuyển sang `..\tutor-runs\backend-var-old*`.

## S0 (CLI), 14/12/2026 08:20: U1 đang chạy
- Đã gộp S5-6 `listAuditEvents` (`cdd4965`). Codex treo sau khi xong nên đã dừng tay; lượt đó không có script canh.
- Đặc tả Figma v2: `docs/design/ui/v2/components.md`, `docs/design/ui/v2/screens.md`, ảnh trong `v2/img/`, đã commit `2bfef7e`. Token v2 thêm vào `theme.ts` cùng bảng `02-nen-thiet-ke.md`.
- Gate sau khi gộp: VERIFY OK. Backend 1425, mobile 855, web 271, worker 161.
- Đang chạy:
  - Gemini U1a, S6, hội thoại `4a4ae53c`.
  - Codex U1b, S6b, log `..\tutor-runs\S6b-codex-20261214-081852.log`.
  - Brief ở cuối `S6.md` và `S6b.md`.
- Việc tiếp theo:
  1. Rà U1a và U1b, gộp, chạy gate.
  2. Giao U2a (Gemini) và U2b (Codex) theo `PLAN-UI-V2.md`.
  3. U3: chạy `down.ps1` rồi `up.ps1` có nạp `.env` để demo lên code mới (đặt `TUTORBRIDGE_SECURITY_ADMINORIGINS` gồm `:3001`). Sau đó seed thêm nhu cầu đang mở, smoke (dự kiến 15/16, chỉ còn D10 STUDENT), rồi PM chấm lại giao diện.

## S0 (CLI), 14/12/2026 ~10:00: TẠM DỪNG theo yêu cầu Đính (máy nặng)
Đính bảo nghỉ, khi nào bảo "tiếp tục" mới làm tiếp. Không có task nền nào đang chạy. Demo, Gradle daemon và web :3001 đã tắt để giải phóng RAM.

**Đã vào `dev`:**
- U1a (Gemini) và U1b (Codex): component v2 dùng chung. Test `shared/ui` và `navigation` trên `dev`: 149/149.
- Token v2 trong `theme.ts`.
- S5-6 `listAuditEvents`.
- Gate gần nhất trên `dev` (trước khi gộp U1): VERIFY OK, backend 1425.

**Chưa gộp, làm tiếp theo thứ tự:**
1. **U2b, nhánh `feature/S6b-mobile-b`** (15 màn gia sư và lớp học, route `/tutor/classes`, token `illus*`). Lint và typecheck đạt. Jest toàn mobile **929/935, 6 ca hỏng ngoài vùng Codex**:
   - `ClassSessionsScreen` 2 ca: `FolderTabs` cần `minHeight: 48` trên `styles.tab` (S0 sửa trong `shared/ui/FolderTabs.tsx`).
   - `needs/navigation.test.tsx` 1 ca, `account/navigation.test.tsx` 1 ca, `src/navigation.test.tsx` 2 ca: đang chờ tiêu đề cũ. Kiểm lại tiêu đề mới đúng `screens.md` rồi sửa kỳ vọng; không xóa ca.
   - S0 nối tab "Lớp học" trong `RoleTabBar` (`features/navigation`) tới `/tutor/classes`.
   - Câu hỏi về route tiến trình phía gia sư `tutor/classes/[classId]/progress.tsx`: S0 quyết.

   Xem cuối `docs/ai/streams/S6b.md`.
2. **U2a, nhánh `feature/S6-mobile`:**
   - Đã commit PH01 + COM01 (`1f69b24`).
   - Gemini treo (STALLED 45 phút, exit 125) khi đang làm PH02. Còn **7 file chưa commit** trong `tutor-wt/S6` (`features/students/*`, `app/parent/account/students/index.tsx`). Kiểm, chạy test rồi commit hoặc bỏ, sau đó giao lại U2a phần còn lại: PH02–PH09, GS05, PH10, COM02–04, AUTH.
3. **S2-3** (GET plan-version trả 409): Codex bị dừng vì thiếu RAM, còn 2 file sửa dở trong `tutor-wt/S2`. Giao lại khi đủ RAM. Mobile đã ánh xạ 409 thành câu nghiệp vụ.
4. Gate đầy đủ sau khi gộp U2.
5. U3: bật lại demo bằng `.env` và `TUTORBRIDGE_SECURITY_ADMINORIGINS` gồm `:3001`; seed thêm nhu cầu đang mở; smoke (kỳ vọng 15/16); PM chấm lại giao diện so với Figma.

**Lưu ý máy:** RAM 15,7 GB, thường chỉ còn 0,3–2,7 GB trống (Chrome, tanphuongnam, Jest).
- Chạy Jest với `--maxWorkers=2`.
- Không chạy cùng lúc gate backend với hai agent.

**Chờ Đính:** xóa hồ sơ con (scope STUDENT), nhà cung cấp AI, quyền push, gộp nhánh PM.

## S0 (CLI), 14/12/2026: tiếp tục sau tạm dừng
- U2b đã gộp `dev` (`f6145b9`). S0 sửa gate trong `059b6c0`: `FolderTabs` thêm minHeight 48; 4 test điều hướng đổi sang tiêu đề v2 ("Tổng quan giảng dạy", "Lớp học"); tab "Lớp học" gia sư trỏ `/tutor/classes`, vẫn chọn khi ở GS04 `/tutor/calendar`; ca CL02 đếm tiêu đề lớp theo số tăng thêm khi mở sheet. Mobile: lint, typecheck OK, Jest 935/935.
- Route tiến độ gia sư `tutor/classes/[classId]/progress.tsx` đã có sẵn, không cần quyết thêm.
- U2a: nhánh S6 đã gộp `dev`; Codex (không phải Gemini) đang làm tiếp từ 7 file PH02 dở, brief ở `docs/ai/streams/S6.md` mục "Tiếp U2a".
- Chạy tuần tự để đỡ RAM: sau U2a mới giao lại S2-3, rồi gate đầy đủ, rồi U3.

## S0 (CLI), 14/12/2026 chiều: hai lượt nền bị dừng vì thiếu RAM
- Đã gộp `dev`: S7-6 (web WEB01–02, AD02–AD10 theo đặc tả, S0 sửa bảng lưu trữ WEB02 theo BR08), S2-3 (test tái hiện 409; quyết định danh sách bản soạn trong DECISIONS).
- Claude Code dừng lượt Codex U2a và lượt Antigravity S2-4 vì máy thiếu RAM. Không tự chạy lại.
- U2a (`tutor-wt/S6`): đã commit PH02, PH03–PH05, PH06–PH09, GS05. Còn 39 file chưa commit (AUTH, COM02–04 hỗ trợ/quyền riêng tư, PH10 tiến độ, `FormTextField`, `QueryScreen`), chưa kiểm. Lượt sau: kiểm và làm tiếp từ đó.
- S2-4 (`tutor-wt/S2`): mới có brief, chưa có thay đổi code.

## S0 (CLI), 14/12/2026 tối: U2a gộp `dev`
- U2a xong (Codex): PH02–PH10, GS05, COM02–COM04, AUTH01–AUTH06. S0 sửa 5 bộ test đợi tiêu đề cũ ("Chào mừng trở lại", "Tổng quan học tập", nhãn lớp không có id) trong `7bc581d`. Mobile Jest 940/940 (`--maxWorkers=1`), lint, typecheck OK.
- Còn: S2-4 (danh sách bản soạn bỏ bản lệch epoch), gate đầy đủ, U3 (demo sạch, smoke, PM chấm lại theo Figma).

## S0 (CLI), 15/12/2026 ~02:30: gate đạt, U3 vòng 1, giao U2c
- Gate đầy đủ trên `dev`: backend 1429 test (chạy với `JAVA_TOOL_OPTIONS=-Duser.timezone=UTC`, đã đưa vào `verify.ps1`), mobile 940, web 288, worker 161.
- Demo sạch (`down -Wipe`, seed, smoke): 15/16, D10 hỏng chờ Đính về scope STUDENT. Lưu ý: `seed.ps1` để lại Gradle daemon giữ pipe output, lệnh nền trông như treo dù seed đã xong.
- PM chấm lại (`docs/ai/acceptance/report-2026-12-15-ui.md`, ảnh `ui-2026-12-15/`): 0/11 màn đạt (3 lệch nặng PH02, PH04, CL01; 8 cần sửa). Quyết định ở DECISIONS 15/12 "U3 vòng 1".
- Đang chạy: Codex U2c trên `tutor-wt/S6` (brief cuối `docs/ai/streams/S6.md`). Demo đã tắt để đỡ RAM (dữ liệu còn). Sau U2c: gộp, bật lại demo (không -Wipe), chụp lại, PM chấm vòng 2. Seed còn thiếu nhu cầu đang mở, đề nghị chờ, buổi sắp tới cho ảnh: giao S4 sau.

## S0 (CLI), 15/12/2026: U2d gộp
- U2d gộp `dev`. Full Jest mobile 976/977 khi chạy cùng Gradle S4-6; ca hỏng `TutorHomeScreen.test.tsx` chạy riêng đạt 23/23 (nghi quá thời gian khi máy tải nặng). Theo dõi ở gate sau.
- Ảnh nghiệm thu chụp sau seed, trước smoke (DECISIONS 15/12 vòng 2).

## S0 (CLI), 15/12/2026: U3 mobile đạt 15/15
- Năm vòng nghiệm thu UI (báo cáo `docs/ai/acceptance/report-2026-12-15{,b,c,d,e}-ui.md`): 0/11 → 6/14 → 9/15 → 11/15 → 15/15. Ảnh vòng cuối `ui-2026-12-15e/`.
- Smoke 15/16 trên DB sạch (D10 chờ Đính scope STUDENT). Smoke D02/D05 đã dời khung vào buổi tối theo seed mới (`2e8709f`). Seed: mọi gia sư rảnh 18:00–21:00, buổi 18:00–19:30 giờ Việt Nam.
- Quy trình vòng nghiệm thu: `down.ps1 -Wipe`, up (env + `JAVA_TOOL_OPTIONS=-Duser.timezone=UTC`), seed, chụp `shots.mjs`, rồi smoke. Ghi output ra file để Gradle daemon không giữ pipe.
- Đang chạy: Codex U2g (đánh bóng chung, không chặn nghiệm thu).
- Còn: web admin AD02–AD10 chụp và chấm trên `:3001` (S7); ảnh PH04 cuộn xuống mục 03–04; câu hỏi chờ Đính (scope STUDENT, nhà cung cấp AI, push, gộp nhánh PM).
- U2g gộp `dev` (mobile 1004/1004). S0 sửa test CL02 U2f đọc tên gia sư trước khi hồ sơ tải xong (`findByText`). `TutorHomeScreen.test.tsx` từng hỏng 2 lần trong full run nhưng chạy riêng luôn đạt; chưa bắt được thông báo lỗi, theo dõi tiếp (log `tutor-runs/jest-*.log`).
