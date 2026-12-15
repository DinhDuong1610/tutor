# Brief các gói CR-017 (gợi ý gia sư bằng AI và địa điểm)

Kế hoạch: [PLAN-MATCHING-AI.md](../../PLAN-MATCHING-AI.md). CR: [CR-017](../../../decisions/cr/CR-017-goi-y-gia-su-ai-va-dia-diem.md), [tiêu chí](../../../decisions/cr/CR-017-tieu-chi-phu-hop.md), [danh sách chọn](../../../decisions/cr/CR-017-danh-sach-chon.md). Quyết định: FK-23, FK-24, ADR-0013.

Chung cho mọi gói:
- Đọc `AGENTS.md`, `docs/context/invariants.md` (INV-35..44, INV-39 mới, INV-48), `docs/context/conventions.md`, `docs/context/module-map.md`.
- Hợp đồng do S0 sửa; gói thấy thiếu thì ghi "Câu hỏi cho Manager" trong `docs/ai/streams/<luồng>.md`, làm tiếp phần không bị ảnh hưởng.
- Chỉ dùng số migration của gói (DECISIONS, bảng "Manager chọn"). Không sửa migration đã gộp.
- Trường phản hồi mới trong hợp đồng đang để không bắt buộc; gói nào làm thì điền đủ.
- Commit trên nhánh của luồng, ghi trạng thái vào `docs/ai/streams/<luồng>.md` mục Trạng thái kèm lệnh test và kết quả thật. Không push, không gộp.
- Gradle trên máy ít RAM: `TEMP=TMP=C:\gtmp`, `--offline --no-daemon --max-workers=1 '-Dorg.gradle.jvmargs=-Xmx512m -XX:MaxMetaspaceSize=256m'`, chỉ chạy lớp test liên quan + `ArchitectureTest`.
