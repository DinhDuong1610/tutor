# Bản đồ mô-đun

Theo [ADR-0001](../decisions/adr/0001-nguyen-khoi-chia-mo-dun.md). Chỉ mô-đun sở hữu mới được ghi và truy vấn trực tiếp các bảng của mình. Mô-đun khác đi qua API công khai của mô-đun đó.

Thiết kế gốc liệt kê mô-đun ở mức nhóm. Việc gán từng bảng dưới đây là suy ra từ F01–F06, gồm cả 3 bảng của V6, 3 bảng của V9, 1 bảng của V10 và 1 bảng của V11.

| Mô-đun | Package | Luồng | Tài liệu | Bảng |
|---|---|---|---|---|
| Identity & Profiles | `identity` | F01 | UC01–UC03 | 18 |
| Matching & Classes | `classes` | F02, F03 | UC04–UC08 | 19 |
| Materials & Planning | `materials` | F04 | UC10, UC11 | 23 |
| Learning | `learning` | F05 | UC09, UC12, UC13 | 12 |
| Support & Privacy | `privacy` | F06 | UC14, UC16 | 10 |
| Platform | `platform` | Dùng chung | UC15, FR-37 | 4 |

Tổng 99 bảng theo `SchemaMigrationTest` sau CR-017 (M1, M3, M5, M13).

## Bảng theo mô-đun
**identity:** `accounts`, `auth_sessions`, `account_credentials`, `auth_challenges`, `admin_assignments`, `admin_mfa_enrollments`, `students`, `student_links`, `student_invitations`, `student_link_events`, `tutor_profiles`, `tutor_verifications`, `tutor_evidence_uploads`, `terms_acceptances`, `auth_login_failures`, `auth_rate_counters`, `student_goal_versions`, `tutor_profile_evidence`

**classes:** `calendars`, `availability_windows`, `learning_needs`, `need_versions`, `matching_runs`, `matching_candidates`, `matching_candidate_sessions`, `class_offers`, `offer_sessions`, `classes`, `class_goal_versions`, `lesson_sessions`, `resource_bookings`, `schedule_change_requests`, `session_schedule_history`, `class_end_records`, `embedding_configs`, `tutor_profile_embeddings`, `need_version_embeddings`, `admin_divisions`, `tutor_calendar_confirmations`, `embedding_tasks`, `need_hidden_tutors`, `matching_events` (CR-017)

**materials:** `materials`, `material_versions`, `source_segments`, `material_grants`, `revocation_ledger`, `preparation_contexts`, `context_sources`, `context_logs`, `ai_policies`, `ai_jobs`, `ai_attempts`, `quota_counters`, `budget_ledgers`, `ai_reservations`, `worker_slots`, `lesson_plans`, `plan_versions`, `plan_activities`, `plan_dependencies`, `plan_citations`, `private_plan_answers`, `plan_publications`, `answer_releases`

**learning:** `lesson_log_versions`, `lesson_log_heads`, `attendance_decisions`, `confirmation_reminders`, `assignments`, `assignment_versions`, `assignment_private_answers`, `assignment_answer_releases`, `submission_attempts`, `submission_attachments`, `submission_review_versions`, `evaluation_events`

**privacy:** `support_cases`, `support_messages`, `support_case_events`, `support_grant_requests`, `support_access_grants`, `privacy_requests`, `privacy_store_tasks`, `privacy_minimal_holds`, `privacy_ledger_exports`, `deletion_ledger`, `privacy_creation_intents`, `privacy_request_sources`, `privacy_request_classes`

**platform:** `command_receipts`, `outbox_events`, `notifications`, `audit_events`

## Phụ thuộc cho phép
```text
privacy ──> materials, learning, classes, identity, platform
learning ─> materials, classes, identity, platform
materials > classes, identity, platform
classes ──> identity, platform
identity ─> platform
```

Mũi tên chỉ một chiều. Khi mô-đun thấp cần báo mô-đun cao, dùng sự kiện qua outbox, không gọi ngược. Ví dụ `classes` kết thúc lớp, `materials` và `learning` nhận sự kiện để chặn tạo mới.

## Bốn gói của `materials`
Đính chốt ngày 04/12/2026 (`docs/plan/lat-2-ke-hoach.md`, mục "Đã chốt") để hai người làm song song trong một mô-đun:

| Gói | Việc | Bảng |
|---|---|---|
| `materials.source` | TX07 tải, TX08 trích xuất, đọc học liệu | `materials`, `material_versions`, `source_segments` |
| `materials.access` | TX09 cấp, thu hồi, kiểm quyền khi đọc, proxy tệp gốc; API khóa nguồn và kiểm epoch trong giao dịch của bên gọi | `material_grants`, `revocation_ledger` |
| `materials.planning` | TX10 bối cảnh, TX12–TX15 bản soạn, duyệt, công bố | `preparation_contexts`, `context_sources`, `context_logs`, `lesson_plans`, `plan_versions`, `plan_activities`, `plan_dependencies`, `plan_citations`, `private_plan_answers`, `plan_publications`, `answer_releases` |
| `materials.worker` | `/internal/v1`, TX11 lease và fencing | Bảng hàng đợi tác vụ (chờ Đính chốt ở #327), `ai_policies`, `ai_jobs`, `ai_attempts`, `quota_counters`, `budget_ledgers`, `ai_reservations`, `worker_slots` |

- Mỗi gói có `api`, `internal`, `web` như một mô-đun. Bên ngoài một gói, kể cả gói anh em và mô-đun khác, chỉ dùng được `materials.<gói>.api`, không dùng gói con nào khác của nó; bốn gói không phụ thuộc vòng. `ArchitectureTest` kiểm các luật này (#330).
- Gói này không đọc hay ghi bảng của gói kia. ArchUnit không kiểm được SQL, nên người rà phải xem.
- Mô-đun khác cũng chỉ dùng `materials.<gói>.api`: `internal` và `web` ở mọi tầng của một mô-đun đều đóng với bên ngoài.
- Bảng của từng gói ở trên là đề xuất của #330 theo việc mỗi gói làm; gói `worker` chờ #327 chốt.

## Thành phần ngoài backend
| Thành phần | Trách nhiệm | Không được |
|---|---|---|
| `ai-worker/` | Trích xuất tệp, embedding, soạn nháp | Chạm DB, tự công bố |
| `mobile/` | Android cho phụ huynh, gia sư, học sinh P1 | Chứa khóa AI, tự quyết định quyền |
| `web/` | Quản trị, giới thiệu | Chứa học liệu riêng ở phần công khai |
| `packages/api-client` | API client sinh từ OpenAPI | Sửa tay code sinh ra |
| `packages/shared` | Code dùng chung không có React: Problem, `Idempotency-Key`, định dạng ngày giờ và tiền | Chứa React, gọi mạng, chứa bí mật |
