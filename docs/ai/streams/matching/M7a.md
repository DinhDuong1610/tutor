# M7a (S6, Gemini): nền mobile cho CR-017, chưa nối vào màn

Vùng: `mobile/src/shared/ui/`, `mobile/src/shared/` (hooks API), `mobile/src/features/matching/` chỉ phần mới (không sửa màn hiện có). Không sửa hợp đồng, backend, web.

Đọc: `mobile/AGENTS.md`, `docs/design/ui/v2/components.md` (component v2 hiện có), `docs/decisions/cr/CR-017-danh-sach-chon.md` (mã và nhãn), `contracts/openapi.yaml` các schema `TeachingMode`, `LearningGoal`, `Curriculum`, `TeachingStyle`, `OnlineTool`, `TutorOccupation`, `TutorGender`, `TeachingArea`, `DivisionCode`, `CandidateScores`, `DivisionLocation`, và thao tác `listAdminDivisions`, `hideTutorForNeed`, `confirmTutorAvailability`, lỗi 409 `EMBEDDING_PENDING` của `createMatchingRun` (`packages/api-client` đã sinh lại).

Làm:
1. `labels` tiếng Việt cho mọi mã ở trên, lấy đúng câu chữ trong phụ lục B (một tệp, có test mỗi mã có nhãn).
2. Component dùng lại được, theo token và component v2 hiện có (`ChoiceGroup`, `Checkbox`, `SegmentTabs`… dùng lại nếu hợp): chọn nhiều có giới hạn (`MultiChoiceChips`, max N), chọn hình thức dạy, `DivisionPicker` (chọn tỉnh rồi xã/phường, gọi `listAdminDivisions` có phân trang/tìm), `TeachingAreaInput` (bán kính 1–30 km hoặc danh sách), `ScoreBreakdown` (thanh thành phần s/e/a/d/m/v, ẩn `d` khi null, không hiện như phần trăm phù hợp). Mỗi component có test Jest và nhãn trợ năng.
3. Hook API: `useAdminDivisions`, `useHideTutorForNeed`, `useConfirmTutorAvailability`, và xử lý 409 `EMBEDDING_PENDING` cho lượt S: tự thử lại cùng `Idempotency-Key` theo `Retry-After`, quá 2 phút thì trả trạng thái để màn gợi ý chọn B. Test bằng mock theo cách dự án đang mock API.
4. Chưa nối vào PH04, PH05, PH06, PH07, PH08, GS02, GS04, GS05: chờ frame Figma được duyệt (M7).

Kiểm: `npm run lint --workspace @tutorbridge/mobile`, `npm run typecheck --workspace @tutorbridge/mobile`, `npx jest` các tệp mới (`--maxWorkers=1`). Commit trên `feature/S6-mobile`, ghi trạng thái vào `docs/ai/streams/S6.md`. Không push.
