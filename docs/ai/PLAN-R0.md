# Káº¿ hoáº¡ch triá»ƒn khai R0 Ä‘áº¿n nghiá»‡m thu

PhiÃªn báº£n: **v3 (sau vÃ²ng rÃ  3, chá» ÄÃ­nh duyá»‡t; má»¥c 10 thay cÃ¡c Æ°á»›c lÆ°á»£ng vÃ  chá»— mÃ¢u thuáº«n á»Ÿ má»¥c 3â€“5)**. Thay [PLAN-100H](PLAN-100H.md) khi ÄÃ­nh duyá»‡t. ChÆ°a giao viá»‡c má»›i cho Ä‘áº¿n lÃºc Ä‘Ã³. NÄƒm lÆ°á»£t giao trÆ°á»›c khi cÃ³ káº¿ hoáº¡ch (S1, S3, S4, S6, S7) cháº¡y ná»‘t trÃªn nhÃ¡nh riÃªng; chá»‰ gá»™p pháº§n khá»›p káº¿ hoáº¡ch nÃ y.

## 1. TiÃªu chÃ­ xong dá»± Ã¡n

1. 12 luá»“ng demo D01â€“D12 ([acceptance](acceptance/README.md)) cháº¡y trá»n trÃªn backend tháº­t, vá»›i mobile (Expo web; D01, D03, D07 cháº¡y thÃªm má»™t láº§n trÃªn Ä‘iá»‡n thoáº¡i qua Expo Go) vÃ  web quáº£n trá»‹.
2. PM cÃ³ biÃªn báº£n cho tá»«ng luá»“ng trong `docs/evidence/`, káº¿t luáº­n "Äáº¡t" hoáº·c "Äáº¡t cÃ³ Ä‘iá»u kiá»‡n". "Äáº¡t pháº§n Ä‘Ã£ cháº¡y" chá»‰ dÃ¹ng cho pháº§n AI (Q3) vÃ  cÃ¡c má»¥c Q4. KhÃ´ng cÃ²n lá»—i S1, S2.
3. CÃ³ báº£ng tráº¡ng thÃ¡i AT01â€“AT20: Ä‘áº¡t, khÃ´ng Ä‘áº¡t, hay chÆ°a nghiá»‡m thu kÃ¨m lÃ½ do.
4. ToÃ n bá»™ test tá»± Ä‘á»™ng Ä‘áº¡t trÃªn `dev`: backend `gradlew test`, frontend lint, typecheck, test, worker ruff, mypy, pytest.
5. áº¢nh mÃ n hÃ¬nh tá»«ng luá»“ng (chá»‰ dá»¯ liá»‡u giáº£, khÃ´ng cÃ³ mÃ£ xÃ¡c minh, TOTP, token) Ä‘Ã£ gá»­i ÄÃ­nh theo giai Ä‘oáº¡n.

Xong dá»± Ã¡n lÃ  xong Ä‘á»“ Ã¡n, **chÆ°a pháº£i** Ä‘á»§ Ä‘iá»u kiá»‡n phÃ¡t hÃ nh R0 theo má»¥c 11 cá»§a `08-nghiem-thu-backlog` (AT16, AT19 cáº§n mÃ´i trÆ°á»ng riÃªng).

AI cháº¡y tháº­t khi ÄÃ­nh Ä‘Æ°a khÃ³a. D02 á»Ÿ má»©c "Äáº¡t pháº§n Ä‘Ã£ cháº¡y" cho tá»›i khi cÃ³ Ä‘iá»ƒm S.

## 2. Hiá»‡n tráº¡ng Ä‘Ã£ kiá»ƒm (13/12/2026)

| Háº¡ng má»¥c | Sá»‘ liá»‡u | CÃ¡ch kiá»ƒm |
|---|---|---|
| Backend test trÃªn fork (W0-1) | **1048 ca, 101 bá»™, 0 há»ng, 0 bá» qua**, 7 phÃºt 36 giÃ¢y (`gradlew test`, `TEMP=C:\gtmp`, JDK 25, Docker) | `build/test-results/test` |
| Thao tÃ¡c cÃ´ng khai | 132; cÃ³ 54; **thiáº¿u 78** | So há»£p Ä‘á»“ng vá»›i controller, ká»ƒ cáº£ mapping dÃ¹ng háº±ng (PM sá»­a vÃ²ng 2: UC03 táº£i minh chá»©ng Ä‘Ã£ cÃ³) |
| Thao tÃ¡c ná»™i bá»™ worker | 5 trong há»£p Ä‘á»“ng, phÃ­a Spring chÆ°a cÃ³; chÆ°a cÃ³ filter chain `/internal/v1`, chÆ°a cÃ³ báº£ng `worker_tasks` | `SecurityConfig`, `internal-openapi.yaml:12-20` |
| Há»£p Ä‘á»“ng AI ná»™i bá»™ | PLAN_DRAFT: "context and result operations TBD" | `internal-openapi.yaml:14` |
| Báº£ng | 86 (V1â€“V24); cáº§n thÃªm `worker_tasks` (V25) | |
| `evaluation_events` | KhÃ´ng cÃ³ code nÃ o ghi | TÃ¬m trong backend |
| Outbox | Má»—i loáº¡i sá»± kiá»‡n chá»‰ má»™t handler | `OutboxDispatcher.java:39-40` |
| MÃ n thiáº¿u | Mobile 17, web 7; 11 mÃ n mobile chÆ°a cÃ³ Ä‘áº·c táº£ | |
| MÃ´i trÆ°á»ng | Docker cháº¡y; Gradle cáº§n `TEMP=C:\gtmp`; uv 0.11 (cáº§n 0.13.9); khÃ´ng cÃ³ Android; Ä‘Ã£ cÃ i `react-native-web` (chÆ°a commit) | |

78 thao tÃ¡c thiáº¿u: S1 13 (TX07â€“TX09, Ä‘á»c TX15 há»c liá»‡u) + 5 ná»™i bá»™; S2 11 (TX10â€“TX14, `getPlanDraft`, `getPublication`) + ná»™i bá»™ AI má»›i + 2 quáº£n trá»‹ AI; S3 10 (TX17â€“TX20, UC04); S4 22 (TX21â€“TX29); S5 22 (UC14 14, UC16 4, UC02 4).

## 3. Quyáº¿t Ä‘á»‹nh kiáº¿n trÃºc chá»‘t trong káº¿ hoáº¡ch

| # | Váº¥n Ä‘á» | Quyáº¿t Ä‘á»‹nh | Nguá»“n rÃ  |
|---|---|---|---|
| K1 | API dÃ¹ng chung giá»¯a mÃ´-Ä‘un | S0 viáº¿t **interface** trÆ°á»›c á»Ÿ W0, chá»§ mÃ´-Ä‘un cÃ i Ä‘áº·t: `classes.api.ClassAccess` (quan há»‡ lá»›p, tráº¡ng thÃ¡i lá»›p vÃ  buá»•i, khÃ³a; S4 cÃ i), `materials.planning.api.PublishedPlans` (báº£n soáº¡n Ä‘Ã£ duyá»‡t/cÃ´ng bá»‘ vÃ  Ä‘Ã¡p Ã¡n riÃªng cho UC12; S2 cÃ i), `learning.api.ConfirmedLogs` (nháº­t kÃ½ Ä‘Ã£ xÃ¡c nháº­n cho bá»‘i cáº£nh soáº¡n; S4 cÃ i), `materials.access.api` kiá»ƒm quyá»n tá»‡p cho `readSupportOriginal` (S1 cÃ i) | KTS B4, PM N3 |
| K2 | Má»™t handler má»—i sá»± kiá»‡n | Sá»± kiá»‡n cÃ³ nhiá»u bÃªn nháº­n thÃ¬ Ä‘áº·t tÃªn theo bÃªn nháº­n: `class.ended.learning`, `class.ended.materials`. UC16 khÃ´ng dÃ¹ng outbox: `privacy` gá»i tháº³ng `api` xÃ³a cá»§a tá»«ng mÃ´-Ä‘un qua `privacy_store_tasks` (privacy Ä‘Æ°á»£c phá»¥ thuá»™c má»i mÃ´-Ä‘un). S5 thÃªm file má»›i `<module>/api/*Erasure.java` vÃ  cÃ i Ä‘áº·t trong `internal` | KTS B2 |
| K3 | `endClass` ghi "close open assignments" nhÆ°ng `classes` khÃ´ng gá»i `learning` | ÄÃ³ng bÃ i táº­p sau, qua `class.ended.learning` (S4 xá»­ lÃ½); `learning` kiá»ƒm tráº¡ng thÃ¡i lá»›p qua `ClassAccess` má»—i láº§n ghi. S0 sá»­a mÃ´ táº£ há»£p Ä‘á»“ng | KTS B3 |
| K4 | `evaluation_events` (báº£ng cá»§a `learning`) khÃ´ng ai ghi | `classes` (phá»…u ghÃ©p lá»›p, cáº£ code LÃ¡t 1) vÃ  `materials.planning` (soáº¡n, duyá»‡t) phÃ¡t sá»± kiá»‡n outbox `evaluation.*`; S4 viáº¿t handler ghi báº£ng | PM B2 |
| K5 | Quyá»n xem tá»•ng há»£p AD02 (Q7) | DÃ¹ng capability `AUDIT` cÃ³ sáºµn, khÃ´ng thÃªm migration. Thay cÃ¢u tráº£ lá»i Q7 cÅ© | PM B3 |
| K6 | AI ná»™i bá»™ | W0 thÃªm vÃ o `internal-openapi.yaml`: `ClaimedTask.planDraft` (provider vÃ  model láº¥y tá»« `ai_policies`), `getPlanDraftContext` (nguá»“n Ä‘Ã£ lá»c, kiá»ƒm epoch), `submitPlanDraft`; kind `EMBEDDING`, `maxItems` 3, `submitEmbedding`. CÃ´ng khai: `getAiPolicy`, `updateAiPolicy` (khÃ´ng nháº­n khÃ³a bÃ­ máº­t, cÃ³ audit) | KTS B5, S1 |
| K7 | Embedding cho Ä‘iá»ƒm S | HÃ ng Ä‘á»£i á»Ÿ `materials.worker`; khi claim láº¥y viá»‡c qua `classes.api`, ghi vector qua `classes.api`. Matching chá»‰ Ä‘á»c vector cÃ³ sáºµn, thiáº¿u thÃ¬ thá»© tá»± B cÃ³ nhÃ£n. LÃ m cuá»‘i, khi cÃ³ khÃ³a | KTS S1 |
| K8 | AD05 tÃ¬m tÃ i khoáº£n | KhÃ´ng thÃªm API; AD05 má»Ÿ tá»« AD07 vá»›i tÃ i khoáº£n trong vá»¥ viá»‡c | Manager vÃ²ng 1 |
| K9 | Dáº£i migration | S1 V25â€“V26 (`worker_tasks`), S2 V27â€“V29, S3 V30â€“V34, S4 V35â€“V39, S5 V40â€“V44, S0 V45+ | KTS B1 |
| K10 | Viá»‡c cháº¡y theo lá»‹ch | Má»—i viá»‡c thuá»™c lÃ¡t cá»§a chá»§, cÃ³ test Ä‘á»“ng há»“ giáº£: nháº¯c 72 giá» (S4-1), háº¿t háº¡n Ä‘á»•i lá»‹ch 48 giá» (S3-1), háº¿t háº¡n quyá»n há»— trá»£ 24 giá» (S5-2), quÃ©t lease/deadline/`TIMED_OUT` (S1-2 cho trÃ­ch xuáº¥t, S2-1 cho AI), Ä‘áº·t láº¡i `quota_counters` (S2-1), xá»­ lÃ½ `privacy_store_tasks` (S5-3). W2 báº­t `tutorbridge.worker.enabled=true` | KTS S4 |

## 4. Luá»“ng viá»‡c vÃ  vÃ¹ng file

| Luá»“ng | Agent | VÃ¹ng file |
|---|---|---|
| S0 | Claude Manager | `contracts/`, `packages/api-client`, `platform/` (gá»“m `SecurityConfig`, chain ná»™i bá»™), `ArchitectureTest`, interface K1, `docs/ai/`, `scripts/`, gá»™p nhÃ¡nh |
| PM | Claude PM | `docs/ai/acceptance/`, `docs/evidence/` |
| S1 | Codex | `materials/source`, `materials/access`, `materials/worker`, `ai-worker/` pháº§n trÃ­ch xuáº¥t |
| S2 | Codex | `materials/planning`, pháº§n AI cá»§a `materials/worker`, `ai-worker/` pháº§n AI |
| S3 | Codex | `classes/` (cáº£ `classes/api/*` trá»« `ClassAccess*`) |
| S4 | Codex | `learning/`, `classes/api/ClassAccess*`, `classes/internal/ClassAccess*` |
| S5 | Codex | `privacy/`, pháº§n lá»i má»i cá»§a `identity/`, file má»›i `*/api/*Erasure*`, `*/internal/*Erasure*` |
| S8 | Codex | `*/internal/*Seed*.java`, `scripts/demo/` (trá»« `up.ps1` cá»§a S0), ká»‹ch báº£n táº£i AT16 |
| S6a | Gemini | `mobile/src/shared/**`, `features/{navigation,classes,notifications,materials,planning,schedule-changes,lesson-logs,assignments}`, má»i `_layout.tsx`, route `tutor/**`, `parent/classes/**` cÃ³ sáºµn |
| S6b | Gemini | `features/{progress,student,support,privacy,invitations}`, file route **má»›i**: `parent/classes/[classId]/progress.tsx`, `parent/support/**`, `tutor/support/**`, `student/**` (trá»« `_layout`), `(links)/invite*`. Lá»‘i vÃ o tá»« mÃ n cÃ³ sáºµn vÃ  component má»›i: ghi yÃªu cáº§u cho S6a |
| S7 | Gemini | `web/` |

Tá»‘i Ä‘a 3 Codex vÃ  2 Gemini cÃ¹ng lÃºc. Hai luá»“ng khÃ´ng sá»­a cÃ¹ng file.

## 5. GÃ³i viá»‡c vÃ  thá»© tá»±

### W0. Ná»n (giá» 0â€“8; S0 lÃ m; cháº·n giao lÃ¡t má»›i, khÃ´ng cháº·n 5 lÆ°á»£t Ä‘ang cháº¡y)
| MÃ£ | Viá»‡c | Xong khi |
|---|---|---|
| W0-1 | Cháº¡y toÃ n bá»™ backend test trÃªn `chore/fork-baseline` | CÃ³ sá»‘ tháº­t. Há»ng mÃ  quÃ¡ 2 giá» chÆ°a sá»­a xong thÃ¬ ghi ná»£, Ä‘i tiáº¿p |
| W0-2 | NÃ¢ng uv, cháº¡y test worker | ruff, mypy, pytest Ä‘áº¡t |
| W0-3 | Expo web cháº¡y, chá»¥p PH01 vÃ  GS01; commit gÃ³i web | CÃ³ áº£nh |
| W0-4 | Há»£p Ä‘á»“ng theo K3, K6; sinh láº¡i `api-client`; `InternalContractTest` vÃ  test há»£p Ä‘á»“ng Ä‘áº¡t | |
| W0-5 | Interface K1 (chá»‰ chá»¯ kÃ½ vÃ  Javadoc); chain `/internal/v1` vá»›i token bÄƒm SHA-256 vÃ  cáº¥u hÃ¬nh local | `ArchitectureTest` Ä‘áº¡t |
| W0-6 | `scripts/demo/up.ps1`: DB, `TEMP`, JDK, `bootRun` profile `local`, web vÃ  Expo web, Ä‘á»ƒ PM vÃ  Manager cháº¡y giá»‘ng nhau | |
| W0-7 | Táº¡o `dev` tá»« `chore/fork-baseline` sau W0-1..6; má»i worktree rebase | |
| W0-8 | `notification-codes.md`; ghi K1â€“K10 vÃ o DECISIONS; bÃ¡o ÄÃ­nh vá» D02 (G-5) | |
| W0-9 | Äáº·c táº£ ngáº¯n 11 mÃ n chÆ°a cÃ³ Ä‘áº·c táº£: Gemini viáº¿t, Manager duyá»‡t. **KhÃ´ng cháº·n Codex**, chá»‰ cháº·n S6a, S6b tá»« thá»© tá»± 3 | |

### W1. LÃ m song song (giá» 8â€“64)
Má»—i lÃ¡t cÃ³: test HTTP luá»“ng chÃ­nh; quyá»n (hai gia Ä‘Ã¬nh, ngÆ°á»i ngoÃ i lá»›p); 412; replay; **lá»›p Ä‘Ã£ káº¿t thÃºc** (BR08) vá»›i S1, S2, S4; cáº¡nh tranh náº¿u cÃ³ khÃ³a; thÃ´ng bÃ¡o (giao dá»‹ch thÃ nh cÃ´ng táº¡o Ä‘Ãºng má»™t, lá»—i khÃ´ng táº¡o); viá»‡c cháº¡y theo lá»‹ch cá»§a lÃ¡t cÃ³ test Ä‘á»“ng há»“ giáº£.

Codex, ba khe:

| Khe | LÃ¡t ná»‘i tiáº¿p |
|---|---|
| A | **S4-1** `ClassAccess` + UC09 TX21â€“TX23 + nháº¯c 72 giá» (Ä‘ang cháº¡y) â†’ **S4-2** UC13 pháº§n buá»•i + handler `evaluation.*` â†’ **S8-1** seed `identity`, `classes`, `learning` (vai PH-Aâ€¦L2, ká»ƒ cáº£ tráº¡ng thÃ¡i khÃ³ táº¡o qua API) â†’ **S4-3** UC12 TX24â€“TX28 + `class.ended.learning` (sau S2-2) â†’ **S4-4** UC13 pháº§n bÃ i táº­p â†’ **S8-2** seed `materials`, `privacy`, ká»‹ch báº£n táº£i AT16 |
| B | **S3-1** TX17â€“TX18 + háº¿t háº¡n 48 giá» (Ä‘ang cháº¡y) â†’ **S3-2** TX19, TX20 (`class.ended.*`), UC04 má»¥c tiÃªu, sá»± kiá»‡n `evaluation.*` cá»§a phá»…u â†’ **S5-1** UC14 vá»¥ viá»‡c, tin nháº¯n, phÃ¢n cÃ´ng, chuyá»ƒn tráº¡ng thÃ¡i â†’ **S5-2** UC14 quyá»n táº¡m 24 giá», khÃ³a tÃ i khoáº£n, kiá»ƒm toÃ¡n, `readSupportOriginal` (sau S1-3) â†’ **S5-3** UC16 + `*Erasure` (K2) + Ã¡p láº¡i danh sÃ¡ch xÃ³a sau khÃ´i phá»¥c (AC-UC16-04) â†’ **S5-4** UC02 lá»i má»i â†’ **S3-3** Ä‘iá»ƒm S (K7, khi cÃ³ khÃ³a) |
| C | **S1-1** TX07 + Ä‘á»c TX15 há»c liá»‡u â†’ **S1-2** V25 `worker_tasks`, 5 thao tÃ¡c ná»™i bá»™, TX08, quÃ©t lease â†’ **S1-3** TX09 cáº¥p, thu há»“i, API kiá»ƒm quyá»n tá»‡p â†’ **S2-1** K6: AI policy, TX10â€“TX11, `getPlanDraftContext`, `submitPlanDraft`, adapter nhÃ  cung cáº¥p trong worker, háº¡n má»©c (NFR14, AT17), payload khÃ´ng cÃ³ thÃ´ng tin cÃ¡ nhÃ¢n (NFR07, AT12), quÃ©t `TIMED_OUT`, Ä‘áº·t láº¡i háº¡n má»©c â†’ **S2-2** TX12â€“TX14, `getPlanDraft`, `getPublication`, `PublishedPlans`, `evaluation.*` soáº¡n/duyá»‡t, `class.ended.materials` |

Gemini, hai khe:

| Thá»© tá»± | Khe 1: S6a | Khe 2: S7 rá»“i S6b |
|---|---|---|
| 1 | GS06, GS07 (Ä‘ang cháº¡y) | S7 AD06, AD07 (Ä‘ang cháº¡y) |
| 2 | W0-9 Ä‘áº·c táº£ 11 mÃ n | S7 AD10, AD05 |
| 3 | CL03 | S7 AD08, AD09, AD02 |
| 4 | CL04, CL05 | S6b COM02, COM03, COM04 |
| 5 | GS08, GS09, GS10, CL06 | S6b PH10 |
| 6 | CL07, CL08 | S6b AUTH07, HS01 |
| 7 | Lá»‘i vÃ o cho mÃ n S6b, cÃ¢u chá»¯ COM01 cho mÃ£ má»›i | |

Æ¯á»›c lÆ°á»£ng: Codex 19 lÃ¡t Ã— 2â€“4 giá», cá»™ng 15% cho pháº§n ngoÃ i 78 thao tÃ¡c (ná»™i bá»™, handler, viá»‡c theo lá»‹ch) â‰ˆ 70 giá»-lÃ¡t / 3 khe â‰ˆ 24â€“30 giá» thá»±c, cá»™ng giao láº¡i vÃ  chá» háº¡n má»©c â‰ˆ 45 giá». Gemini 24 mÃ n + 11 Ä‘áº·c táº£ â‰ˆ 45 giá» / 2 khe â‰ˆ 25 giá». Má»—i lÆ°á»£t giao tá»‘i Ä‘a 6 giá», dá»«ng náº¿u 45 phÃºt khÃ´ng tiáº¿n triá»ƒn; háº¿t giá» thÃ¬ giao tiáº¿p tá»« commit cuá»‘i.

### W2. Ná»‘i vÃ  cháº¡y tháº­t (giá» 64â€“85)
1. `dev` Ä‘á»§ má»i lÃ¡t; `scripts/demo/up.ps1` dá»±ng mÃ´i trÆ°á»ng vá»›i seed vÃ  `tutorbridge.worker.enabled=true`.
2. Tá»«ng luá»“ng D01â€“D12: Manager cháº¡y tay trÃªn Expo web vÃ  web quáº£n trá»‹, sá»­a lá»—i ná»‘i (giao láº¡i Ä‘Ãºng luá»“ng), chá»¥p áº£nh gá»­i ÄÃ­nh.
3. D01, D03, D07 cháº¡y thÃªm trÃªn Ä‘iá»‡n thoáº¡i qua Expo Go (náº¿u ÄÃ­nh cÃ³).
4. CÃ³ khÃ³a AI: báº­t qua AD08, cháº¡y D04 tháº­t.

### W3. Nghiá»‡m thu (giá» 85â€“100)
1. PM nghiá»‡m thu D01â€“D12, láº­p báº£ng AT01â€“AT20.
2. Lá»—i S1, S2 sá»­a ngay; S3 giao sá»­a náº¿u cÃ²n giá».
3. AT14, AT16, AT19 (pháº§n Ä‘o RPO/RTO), AC-UC15-04: cháº¡y náº¿u cÃ²n giá», khÃ´ng thÃ¬ ghi "chÆ°a nghiá»‡m thu".
4. GÃ³i áº£nh, sá»‘ liá»‡u test vÃ  biÃªn báº£n cho bÃ¡o cÃ¡o.

## 6. Cá»•ng kiá»ƒm má»—i láº§n gá»™p (Manager)

1. Diff chá»‰ trong vÃ¹ng file cá»§a luá»“ng; khÃ´ng sá»­a há»£p Ä‘á»“ng, migration ngoÃ i dáº£i, test cÅ©.
2. ÄÃºng há»£p Ä‘á»“ng: Ä‘Æ°á»ng dáº«n, mÃ£ lá»—i, header.
3. Manager tá»± cháº¡y láº¡i: backend `gradlew test` toÃ n bá»™ (gá»“m `ArchitectureTest`, `InternalContractTest`); frontend lint, typecheck, test; worker náº¿u Ä‘á»¥ng.
4. CÃ³ cÃ¡c ca test báº¯t buá»™c cá»§a W1 (quyá»n, 412, replay, lá»›p Ä‘Ã£ káº¿t thÃºc, thÃ´ng bÃ¡o, viá»‡c theo lá»‹ch).
5. Giao diá»‡n: cÃ³ tráº¡ng thÃ¡i chá», rá»—ng, lá»—i; nhÃ£n trá»£ nÄƒng cho nÃºt vÃ  Ã´ nháº­p (AT14); so áº£nh vá»›i Figma.
6. KhÃ´ng bÃ­ máº­t, dá»¯ liá»‡u tráº» tháº­t, káº¿t quáº£ AI giáº£.
7. File luá»“ng cÃ³ tráº¡ng thÃ¡i tháº­t. Gá»™p vÃ o `dev`, rebase worktree khÃ¡c, giao lÃ¡t tiáº¿p.
8. LÃ¡t cÃ³ giao diá»‡n: chá»¥p mÃ n, gá»­i ÄÃ­nh kÃ¨m bÃ¡o cÃ¡o tiáº¿n Ä‘á»™.

## 7. Ãnh xáº¡ nghiá»‡m thu

| Luá»“ng | Backend | MÃ n | Phá»¥ thuá»™c luá»“ng khÃ¡c |
|---|---|---|---|
| D01 | cÃ³ | cÃ³ | â€” |
| D02 | cÃ³ (+ S3-3 Ä‘iá»ƒm S) | cÃ³ | â€” |
| D03 | S1-1..3 | GS06, GS07 | â€” |
| D04 | S2-1, S2-2 | GS08â€“GS10, CL06, AD08 | D03 |
| D05 | S3-1, S3-2 | CL03 | â€” |
| D06 | S4-1 | CL04, CL05 | â€” |
| D07 | S4-3 | CL07, CL08 | D04 |
| D08 | S4-2, S4-4, sá»± kiá»‡n tá»« S2, S3 | PH10, AD02 | D06, D07 |
| D09 | S5-1, S5-2 | COM02, COM03, AD05â€“AD07, AD10 | D03 (tá»‡p gá»‘c) |
| D10 | S5-3 | COM04, AD09 | D05 (káº¿t thÃºc lá»›p) |
| D11 | S5-4 | AUTH07, HS01 | D04, D07 |
| D12 | má»i luá»“ng | COM01 | táº¥t cáº£ |

## 8. Rá»§i ro vÃ  cáº¯t giáº£m

| Rá»§i ro | Dáº¥u hiá»‡u | PhÆ°Æ¡ng Ã¡n |
|---|---|---|
| Codex cháº­m | Giá» 40 chÆ°a xong S4-1, S3-2, S1-3, S5-1 | **Manager Ä‘á» xuáº¥t, ÄÃ­nh duyá»‡t** cáº¯t P1: UC12 (D07, pháº§n bÃ i táº­p cá»§a D08), HS01, AUTH07, UC02 (D11). Cáº¯t P1 pháº£i Ä‘á»•i tÃªn láº§n phÃ¡t hÃ nh (má»¥c 11.1) |
| Háº¿t háº¡n má»©c gÃ³i | LÆ°á»£t dá»«ng khÃ´ng cÃ³ commit | Giao tiáº¿p tá»« commit cuá»‘i; Claude nháº­n lÃ¡t nhá» |
| KhÃ´ng cÃ³ khÃ³a AI | Giá» 64 chÆ°a cÃ³ khÃ³a | D04 vÃ  D02 "Äáº¡t pháº§n Ä‘Ã£ cháº¡y" |
| Xung Ä‘á»™t khi gá»™p | Hai luá»“ng Ä‘á»¥ng file chung | Chá»‰ S0 sá»­a file chung; interface K1 cÃ³ trÆ°á»›c |
| Gemini lá»‡ch thiáº¿t káº¿ | áº¢nh khÃ¡c Figma | So áº£nh trÆ°á»›c khi gá»™p |

## 9. Viá»‡c cáº§n ÄÃ­nh

| Viá»‡c | Khi nÃ o |
|---|---|
| Duyá»‡t káº¿ hoáº¡ch nÃ y vÃ  chá»n cÃ¡ch A, B hay C á»Ÿ má»¥c 10.5 | TrÆ°á»›c khi giao lÃ¡t má»›i |
| Chá»n nhÃ  cung cáº¥p AI, Ä‘áº·t khÃ³a vÃ o `.env` | TrÆ°á»›c giá» 64 |
| NÃ¢ng uv (`winget upgrade astral-sh.uv`) náº¿u S0 khÃ´ng tá»± cÃ i Ä‘Æ°á»£c | W0 |
| CÃ³ Ä‘iá»‡n thoáº¡i Android cÃ i Expo Go cho D01, D03, D07 khÃ´ng | TrÆ°á»›c W2 |
| Duyá»‡t cáº¯t P1 náº¿u Ä‘áº¿n má»‘c giá» 40 bá»‹ trá»… | Khi xáº£y ra |
| Cho phÃ©p push lÃªn `origin` | Khi muá»‘n |

## 10. Äiá»u chá»‰nh sau vÃ²ng 3 (thay chá»— mÃ¢u thuáº«n á»Ÿ má»¥c 3â€“5)

### 10.1 Sá»­a quyáº¿t Ä‘á»‹nh
- **K1 sá»­a:** `materials` khÃ´ng Ä‘Æ°á»£c phá»¥ thuá»™c `learning` (`ModuleBoundaries.java:21`). Bá» `learning.api.ConfirmedLogs`. Bá»‘i cáº£nh soáº¡n bÃ i dÃ¹ng sá»± kiá»‡n `lesson-log.confirmed.materials` (S4 phÃ¡t, S2 giá»¯ báº£n chiáº¿u tá»‘i thiá»ƒu trong `context_logs`).
- **K7 sá»­a:** Ä‘iá»ƒm S khÃ´ng tá»± chuyá»ƒn sang thá»© tá»± B; phá»¥ huynh chá»§ Ä‘á»™ng chá»n danh sÃ¡ch khÃ´ng dÃ¹ng AI (INV-38).
- **K10 thÃªm:** háº¿t háº¡n lá»i má»i há»c sinh (S5-4).
- **K11 má»›i:** HS01 cáº§n má»Ÿ quyá»n STUDENT á»Ÿ `ClassService.java:147` vÃ  `StudentProfiles.java:162`: S3 sá»­a pháº§n `classes`, S5 sá»­a pháº§n `identity`, trong lÃ¡t S5-4.
- **K12 má»›i:** UC16 xÃ³a ná»™i dung Ä‘Ã£ duyá»‡t bá»‹ trigger cháº·n (V2:65): S5-3 cáº§n migration trong dáº£i V40â€“V44 cho Ä‘Æ°á»ng xÃ³a cÃ³ kiá»ƒm soÃ¡t, rÃ  ká»¹ trÆ°á»›c khi gá»™p.

### 10.2 W0-4 thÃ nh "Ä‘á»£t vÃ¡ há»£p Ä‘á»“ng" (S0, Æ°á»›c 8â€“10 giá», cháº·n W1)
Há»£p Ä‘á»“ng lÃ  nguá»“n Ä‘Ãºng duy nháº¥t, nÃªn má»i chá»— thiáº¿u mÃ  hai vÃ²ng rÃ  tÃ¬m ra Ä‘Æ°á»£c vÃ¡ má»™t láº§n trÆ°á»›c khi giao lÃ¡t, cÃ¹ng sinh láº¡i `api-client`:
| NhÃ³m | ThÃªm hoáº·c sá»­a |
|---|---|
| PhiÃªn | `accountId` trong `SessionCredential`, `AdminSessionView`; `capabilities[]` trong `AdminSessionView` |
| Lá»›p, lá»‹ch | list/get `ClassGoalVersion`; `Session.resultState`, `makeupForId`; lá»‹ch trá»‘ng chung cho CL03; mÃ´ táº£ `endClass` theo K3; quyá»n STUDENT Ä‘á»c lá»›p (K11) |
| Nháº­t kÃ½ | Ä‘á»c nhÃ¡p hiá»‡n hÃ nh; list phiÃªn báº£n theo buá»•i; Ä‘á»c `AttendanceDecision` |
| Há»c liá»‡u, soáº¡n | `lowTextPages` trong `submitExtraction`; `getContext`; list `ai-jobs`, `plan-versions` theo buá»•i; bÃ i bá»‹ áº£nh hÆ°á»Ÿng khi thu há»“i; `PlanDraft.contextId`; tÃªn há»c liá»‡u trong `citations`; mÃ£ lá»—i tráº§n 20 báº£n; K6 Ä‘á»§ payload, lá»—i, fencing |
| BÃ i táº­p | táº£i vÃ  Ä‘á»c áº£nh ná»™p; list `ReviewVersion`; `getAssignmentVersion` khÃ´ng Ä‘Ã¡p Ã¡n |
| Há»— trá»£ | `SupportCase.assigneeId`, `relatedClassId`, `severity`, `updatedAt`; `audience` cho tin nháº¯n; lá»c `state`, `assigneeId`, hÃ ng chá» chÆ°a phÃ¢n cÃ´ng; list, get, tá»« chá»‘i, há»§y yÃªu cáº§u quyá»n táº¡m; list quyá»n táº¡m theo vá»¥ viá»‡c; danh sÃ¡ch nhÃ¢n sá»± SUPPORT; GET tÃ i khoáº£n vÃ  `unlock` cho AD05; lá»c vÃ  thÃªm `reason`, `objectVersion` cho kiá»ƒm toÃ¡n |
| RiÃªng tÆ° | `PrivacyRequest.scope`, `subjectId`, `requesterId`; list `PrivacyHold`; lá»c; thá»­ láº¡i kho lá»—i, Ä‘Ã³ng vá»¥ |
| Lá»i má»i | list/get lá»i má»i vÃ  liÃªn káº¿t |
| ÄÃ¡nh giÃ¡ | tham sá»‘ `from`, `to`, `asOf`, `cohortDays`, `funnelMode`, `metric` cho `getEvaluationMetrics`; nhiá»u chá»‰ sá»‘ trong `AggregateMetrics`; phÃ¢n trang `Progress.sourceSessionIds` |
| AI quáº£n trá»‹ | `getAiPolicy`, `updateAiPolicy` |

Má»—i thay Ä‘á»•i bÃ¡m UC vÃ  BR; chá»— nÃ o Ä‘á»•i pháº¡m vi sáº£n pháº©m thÃ¬ há»i ÄÃ­nh. Sau Ä‘á»£t vÃ¡: PM vÃ  má»™t kiáº¿n trÃºc sÆ° rÃ  láº¡i diff há»£p Ä‘á»“ng (vÃ²ng 4, ngáº¯n).

### 10.3 W0 bá»• sung
- **W0-3 má»Ÿ rá»™ng:** vÃ¡ Expo web: `storage.ts` dÃ¹ng bá»™ lÆ°u web khi khÃ´ng cÃ³ `expo-secure-store`; CORS local cho Expo web trong `SecurityConfig`; `EXPO_PUBLIC_API_URL`; `pickFile` trÃªn web.
- **W0-9 má»Ÿ rá»™ng:** Ä‘áº·c táº£ 7 trang AD vÃ  WEB01â€“WEB02; sá»­a `GS08.md` (AI báº­t Ä‘Æ°á»£c), `GS09.md` (mÃ n sá»­a hoáº¡t Ä‘á»™ng).
- **S6-prep (Gemini, 3 giá», trÆ°á»›c S6b):** `Checkbox`, `SegmentTabs`, `student/_layout.tsx`, `app/index.tsx` cho STUDENT, `RoleTabBar` cÃ³ STUDENT.

### 10.4 Chá»§ file mobile sá»­a
- S6a thÃªm: `features/{home,tutor-home}`, `parent/account/index.tsx`, `tutor/account/index.tsx`, `app/index.tsx`, CL01, CL02 (má»Ÿ CL03â€“CL08, GS08), PH01, GS01, COM01.
- S6b thÃªm: `features/{students,account}` (PH02 P1, AUTH07), route má»›i `parent/privacy/**`, `tutor/privacy/**`, `tutor/support/**` (S6a khÃ´ng táº¡o file dÆ°á»›i cÃ¡c thÆ° má»¥c nÃ y).

### 10.5 Æ¯á»›c lÆ°á»£ng tháº­t vÃ  há»‡ quáº£
| Pháº§n | Æ¯á»›c lÆ°á»£ng cá»§a ngÆ°á»i lÃ m | Khe | Giá» thá»±c |
|---|---|---|---|
| Backend, AI (Codex) | 165â€“235 giá»-lÃ¡t (chia â‰¤6 giá»: 36â€“40 lÃ¡t) | 3 | 55â€“80 |
| Mobile S6a | ~55 | 1 | 55 |
| Mobile S6b + web S7 | ~51 | 1 | 51 |
| W0 (gá»“m vÃ¡ há»£p Ä‘á»“ng) | | S0 | 12â€“16 |
| W2 + W3 | | | 25â€“35 |

ÄÆ°á»ng gÄƒng â‰ˆ 16 + 70 + 30 â‰ˆ **110â€“130 giá»** vá»›i pháº¡m vi Ä‘áº§y Ä‘á»§, vÆ°á»£t 100 giá». Ba cÃ¡ch:
| CÃ¡ch | Ná»™i dung | Káº¿t quáº£ dá»± kiáº¿n |
|---|---|---|
| A | Giá»¯ Ä‘á»§ R0, kÃ©o dÃ i | â‰ˆ 120â€“130 giá» |
| B | Giá»¯ 100 giá», cáº¯t P1: UC12 (D07, pháº§n bÃ i táº­p cá»§a D08), UC02 (D11, HS01, AUTH07, PH02 P1), Ä‘iá»ƒm S | Backend giáº£m â‰ˆ 45â€“60 giá»-lÃ¡t, mobile â‰ˆ 25 giá»-lÃ¡t; vá»«a 100 giá», 10/12 luá»“ng demo |
| C | Giá»¯ Ä‘á»§ R0, thÃªm khe: 1â€“2 phiÃªn Claude lÃ m lÃ¡t backend (tá»‘n háº¡n má»©c Claude cá»§a ÄÃ­nh), Codex lÃªn 4 khe náº¿u háº¡n má»©c Plus cho phÃ©p | â‰ˆ 95â€“105 giá», rá»§i ro háº¡n má»©c |

**Manager Ä‘á» xuáº¥t C, giá»¯ B lÃ m phÆ°Æ¡ng Ã¡n dá»± phÃ²ng á»Ÿ má»‘c giá» 40.** Cáº§n ÄÃ­nh chá»n (má»¥c 9).

## Nháº­t kÃ½ rÃ 

| VÃ²ng | NgÆ°á»i rÃ  | NgÃ y | Káº¿t quáº£ |
|---|---|---|---|
| 1 | Manager | 13/12/2026 | ThÃªm G13 (UC16 cháº¡m má»i mÃ´-Ä‘un), G14 (Ä‘iá»ƒm S thuá»™c `classes`), Æ°á»›c lÆ°á»£ng, giá»›i háº¡n má»—i lÆ°á»£t |
| 2a | Kiáº¿n trÃºc sÆ° Ä‘á»™c láº­p (subagent) | 13/12/2026 | 5 cháº·n: chain ná»™i bá»™ vÃ  `worker_tasks` khÃ´ng ai lÃ m; má»™t handler má»—i sá»± kiá»‡n; `endClass` ngÆ°á»£c phá»¥ thuá»™c; UC12 phá»¥ thuá»™c S2; há»£p Ä‘á»“ng AI thiáº¿u context. 5 nÃªn sá»­a: embedding, chá»§ Ä‘iá»u hÆ°á»›ng mobile, hai chá»§ `classes/api`, viá»‡c theo lá»‹ch, lÃ¡t quÃ¡ lá»›n. ÄÃ£ Ä‘Æ°a vÃ o K1â€“K10, má»¥c 4, 5 |
| 2b | PM (`docs/ai/acceptance/plan-review-round2.md`, nhÃ¡nh PM `bb26a51`) | 13/12/2026 | 5 cháº·n: UC03 Ä‘Ã£ cÃ³ (Ä‘áº¿m láº¡i 78); `evaluation_events` khÃ´ng ai ghi; thiáº¿u quyá»n cho Q7; P0 xáº¿p sau P1; cáº¯t P1 cáº§n ÄÃ­nh. 9 nÃªn sá»­a, 6 gá»£i Ã½. ÄÃ£ Ä‘Æ°a vÃ o má»¥c 1, 3 (K4, K5), 5, 6, 7, 8, 9 |
| 3a | Codex (`docs/ai/reviews/plan-r3-codex.md`) | 13/12/2026 | K1 `ConfirmedLogs` sai chiá»u phá»¥ thuá»™c; nhiá»u thiáº¿u há»¥t há»£p Ä‘á»“ng (UC12, UC02, UC14, UC16, chá»‰ sá»‘); `lowTextPages`; trigger cháº·n xÃ³a; Æ°á»›c 165â€“235 giá»-lÃ¡t. ÄÃ£ Ä‘Æ°a vÃ o má»¥c 10 |
| 3b | Gemini (`docs/ai/reviews/plan-r3-gemini.md`) | 13/12/2026 | Thiáº¿u há»¥t há»£p Ä‘á»“ng phÃ­a mÃ n (phiÃªn thiáº¿u `accountId`, lá»‹ch, nháº­t kÃ½, soáº¡n, há»— trá»£, quáº£n trá»‹); Expo web há»ng `expo-secure-store`, CORS; vÃ¹ng file mobile chÆ°a cÃ³ chá»§; thiáº¿u Ä‘áº·c táº£ web; Æ°á»›c 106â€“115 giá»-lÃ¡t. ÄÃ£ Ä‘Æ°a vÃ o má»¥c 10 |
| Duyá»‡t | ÄÃ­nh | | |
