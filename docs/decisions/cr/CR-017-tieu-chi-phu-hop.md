# CR-017 phụ lục A: danh mục tiêu chí phù hợp gia sư

**Trạng thái:** Đính chốt theo đề xuất S0 ngày 16/12/2026 (FK-23), gồm các câu 1–7 ở mục H. Có hiệu lực cùng CR-017 khi CR được duyệt.

Mục đích: liệt kê mọi tiêu chí có thể ảnh hưởng tới độ phù hợp giữa gia sư và học viên, rồi chốt tiêu chí nào dùng để **lọc cứng**, để **chấm điểm**, chỉ để **hiển thị**, hay **không dùng**. Kiến trúc AI (CR-017) chốt sau danh mục này.

Ký hiệu:
- **Loại:** `Cứng` = lọc (thiếu dữ liệu là không đạt, INV-35) · `Mềm` = vào điểm xếp hạng · `Hiện` = chỉ hiện cho phụ huynh, không vào điểm · `Không` = không dùng.
- **Có sẵn:** dữ liệu đã có trong DB hiện tại (V1–V55) hay chưa.
- **Tin cậy:** `XM` = có thể xác minh (quản trị duyệt minh chứng) · `TK` = tự khai · `HT` = hệ thống tự đo.
- **Đợt:** `G1`/`G2`… theo lộ trình CR-017 · `Sau` = cần CR riêng hoặc thiếu dữ liệu · `—` không làm.

## A. Học thuật và chuyên môn

| # | Tiêu chí | Phía | Có sẵn | Tin cậy | Đề xuất | Đợt |
|---|---|---|---|---|---|---|
| A1 | Môn học | Cả hai | Có (`subject`, R0 chỉ `MATH8_ALGEBRA`) | TK, đã duyệt hồ sơ | Cứng | Có rồi |
| A2 | Lớp/khối học viên | Cả hai | Học viên có `grade` 1–12; hồ sơ gia sư chưa có dải lớp | TK | Cứng (khi mở nhiều lớp) | Sau (D01) |
| A3 | Chương trình/bộ sách (Kết nối tri thức, Chân trời sáng tạo, Cánh diều, quốc tế) | Cả hai | Không | TK | Mềm | G2 |
| A4 | Chủ đề cần học, điểm yếu (vd. phân thức, hằng đẳng thức) | Nhu cầu | Trong chữ tự do `goal` | TK | Mềm, qua `s` (embedding) | G1 |
| A5 | Mục tiêu học (lấy gốc, củng cố, nâng cao, học sinh giỏi, thi vào 10); gộp luôn trình độ hiện tại, không dùng nhãn "yếu" | Nhu cầu | Trong chữ tự do | TK | Mềm: chọn từ danh sách (thành phần `m`) | G2 |
| A6 | (Gộp vào A5) | — | — | — | — | — |
| A7 | Mô tả chuyên môn của gia sư | Hồ sơ | Có (`description` ≥ 50 ký tự) | TK | Mềm, qua `s` | G1 |
| A8 | Số tháng kinh nghiệm liên quan | Hồ sơ | Có (`experience_months`) | TK | Mềm (`e` của BR03) | Có rồi |
| A9 | Kinh nghiệm theo mục tiêu/trình độ (đã dạy lấy gốc, luyện thi…) | Hồ sơ | Không | TK | Mềm | G2 |
| A10 | Bằng cấp, chuyên ngành (sư phạm Toán…) | Hồ sơ | Phạm vi xác minh dạng chữ (`verificationScopes`) | XM | Mềm, gộp với D2 thành `v` | G2 |
| A11 | Nghề nghiệp hiện tại (sinh viên, giáo viên đang dạy, đã nghỉ hưu) | Hồ sơ | Không | XM được | Hiện (cần sửa BR07) | G2 |
| A12 | Thành tích (giải học sinh giỏi, điểm thi) | Hồ sơ | Không | XM được | Hiện; chưa vào điểm vì khó chuẩn hóa | Sau |
| A13 | Kinh nghiệm với học sinh cần hỗ trợ đặc biệt | Cả hai | Không | TK | Không ở R0: dữ liệu sức khỏe trẻ em, cần thẩm định riêng | — |

## B. Hậu cần

| # | Tiêu chí | Phía | Có sẵn | Tin cậy | Đề xuất | Đợt |
|---|---|---|---|---|---|---|
| B1 | Hình thức (trực tuyến, trực tiếp, cả hai) | Cả hai | Không (R0 chỉ trực tuyến, BR01) | TK | Cứng | G2 |
| B2 | Tỉnh, xã/phường học viên | Nhu cầu | Không | TK | Cứng khi trực tiếp | G2 |
| B3 | Vùng dạy của gia sư (bán kính hoặc danh sách) | Hồ sơ | Không | TK | Cứng khi trực tiếp | G2 |
| B4 | Khoảng cách ước lượng theo tâm xã/phường (không GPS, không số nhà) | Hệ thống | Không | HT | Mềm (`d`) khi trực tiếp; hiện "khoảng N km (ước lượng)" (cần sửa BR07) | G2 |
| B5 | Khoảng đệm di chuyển giữa các buổi | Hồ sơ | Không | TK | Cứng khi xếp lịch | G3 |
| B6 | Lịch rảnh, thời lượng, số buổi/tuần, ngày bắt đầu | Cả hai | Có (lịch, BR04) | HT | Cứng (đủ lịch) + Mềm (`a`) | Có rồi |
| B7 | Ngân sách và học phí | Cả hai | Có (`budget_vnd_session`, `rate_vnd_60`, BR02) | TK | Cứng (giá ≤ ngân sách) | Có rồi |
| B8 | Độ khớp giá trong ngân sách (rẻ hơn nhiều hay sát trần) | Hệ thống | Có thể tính | HT | Không vào điểm: rẻ chưa chắc tốt hơn; chỉ hiện giá | — |
| B9 | Ngôn ngữ dạy (tiếng Việt, song ngữ) | Cả hai | Không | TK | Cứng khi phụ huynh chọn song ngữ | Sau (chỉ có nghĩa khi mở chương trình quốc tế) |
| B10 | Giới hạn số lớp gia sư tự đặt | Hồ sơ | Đếm được từ `classes` | TK | Cứng khi đạt giới hạn; không vào điểm (lịch đã phản ánh qua B6, tránh phạt gia sư đông học trò) | G2 |
| B11 | Đề nghị đang chờ giữ lịch gia sư | Hệ thống | Có (đề nghị chờ) | HT | Không lọc (INV-13: gợi ý và đề nghị chờ không giữ chỗ); chỉ hiện "đang có N đề nghị chờ" | Sau |
| B12 | Lịch ổn định: rảnh đến ngày nào, kỳ nghỉ thi/nghỉ hè | Hồ sơ | Không | TK | Cứng khi đã khai: phải phủ hết chu kỳ 28 ngày | G2 |
| B13 | Công cụ dạy trực tuyến (bảng vẽ, camera, phần mềm) | Hồ sơ | Không | TK | Hiện (cần sửa BR07) | G2 |

## C. Phong cách và con người

| # | Tiêu chí | Phía | Có sẵn | Tin cậy | Đề xuất | Đợt |
|---|---|---|---|---|---|---|
| C1 | Phong cách dạy (giảng kỹ, nhiều bài tập, khích lệ, nghiêm khắc) | Cả hai | Không | TK | Mềm: chọn từ danh sách, khớp với mong muốn phụ huynh | G2 |
| C2 | Đặc điểm học tập của học viên (mất tập trung, rụt rè…) | Nhu cầu | Trong chữ tự do | TK | Mềm qua `s`, **chỉ khi** PH04 nhắc không nhập thông tin sức khỏe và bộ lọc loại từ khóa sức khỏe trước khi gửi ra ngoài; không làm được thì không đưa vào `s` | G1 |
| C3 | Giới tính gia sư phụ huynh mong muốn | Nhu cầu | Không | TK (gia sư tự khai) | Cứng do phụ huynh tự bật, mặc định tắt, không vào điểm hay lý do (FK-23) | G2 |
| C4 | Tuổi, quê quán, dân tộc, tôn giáo, ngoại hình, ảnh | Hồ sơ | Không | — | Không: dễ phân biệt đối xử, không liên quan năng lực | — |

## D. Tin cậy và chất lượng

| # | Tiêu chí | Phía | Có sẵn | Tin cậy | Đề xuất | Đợt |
|---|---|---|---|---|---|---|
| D1 | Danh tính, tài khoản đã xác minh | Hồ sơ | Có (UC03, `tutor_verifications`) | XM | Cứng (BR01: hồ sơ đã duyệt) | Có rồi |
| D2 | Phạm vi đã xác minh (bằng cấp, kinh nghiệm), gộp với A10 | Hồ sơ | Có dạng chữ | XM | Mềm (`v`), trọng số nhỏ ≤ 0,1 để không phạt gia sư mới | G2 |
| D3 | Tỉ lệ buổi được xác nhận, tỉ lệ gia sư hủy/đổi lịch | Hệ thống | Có (S4, sự kiện buổi) | HT | Mềm, co về trung bình, gia sư mới dùng trung bình | Sau (cần dữ liệu thật) |
| D4 | Giữ chân 28 ngày của các lớp cũ | Hệ thống | Có (S4-4, AUDIT) | HT | Như D3 | Sau |
| D5 | Thời gian và tỉ lệ phản hồi đề nghị | Hệ thống | Có (đề nghị) | HT | Hiện ("thường trả lời trong N giờ") khi có ≥ 5 đề nghị (cần sửa BR07); sau mới vào điểm | G2 hiện, Sau điểm |
| D6 | Đánh giá, nhận xét của phụ huynh | Hệ thống | Không (đánh giá công khai là R2) | TK | Không ở R0 | — |
| D7 | Tiến bộ của học viên cũ | Hệ thống | Một phần (nhật ký, kết quả) | HT | Không: không quy được nhân quả cho gia sư (INV-37) | — |
| D8 | Lịch còn được gia sư xác nhận gần đây | Hệ thống | Có (lịch) | HT | Cứng: loại gia sư không xác nhận/cập nhật lịch quá N ngày. Không dùng lần đăng nhập (theo dõi hành vi, thưởng người online nhiều) | G2 |
| D9 | Phiếu lý lịch tư pháp đã xác minh | Hồ sơ | Không | XM | Phụ huynh tự bật làm điều kiện cứng khi học trực tiếp; chỉ lưu cờ đã xác minh và ngày, không lưu bản giấy (FK-23) | G2 |

## E. Tương tác và lịch sử

| # | Tiêu chí | Đề xuất | Đợt |
|---|---|---|---|
| E1 | Phụ huynh đã từ chối/ẩn gia sư này | Cứng: không gợi ý lại trong cùng nhu cầu | G2 |
| E2 | Gia sư đã từ chối nhu cầu này | Cứng: không gợi ý lại | G2 |
| E3 | Gia sư từng dạy con khác của cùng phụ huynh | Hiện ("đã dạy bé X"); không vào điểm | G2 |
| E5 | Gia sư cũ của chính học viên này (lớp đã kết thúc) | Hiện ở mục riêng "Học tiếp với gia sư cũ" trên kết quả, không vào điểm | G2 |
| E4 | Lượt bấm/gửi đề nghị trong quá khứ | Chỉ ghi log để học xếp hạng sau | G1 ghi log, Sau dùng |

## F. Công bằng của hệ thống

| # | Tiêu chí | Đề xuất | Đợt |
|---|---|---|---|
| F1 | Gia sư mới chưa có dữ liệu chất lượng | Dùng giá trị trung bình, không phạt | G2 |
| F2 | Phân bố lượt hiển thị giữa các gia sư | Đo và báo cáo từ log E4; chưa điều chỉnh xếp hạng | G1 |
| F3 | Tính xác định | Cùng dữ liệu, cùng thứ tự (INV-36) | Mọi đợt |

## G. Ràng buộc kèm theo
- **BR07 phải sửa** nếu giữ các mục "Hiện": BR07 chỉ cho hiện tên hiển thị, chuyên môn, giá và lịch chung trước khi chốt lớp. Các mục A11, B4, B13, D5, E3, E5 cần được liệt kê thêm vào BR07 trong CR-017. Ảnh và các mục C4 vẫn không hiện.
- **Dữ liệu sức khỏe trẻ em:** không thu ở bất kỳ trường nào (A13). Chữ tự do (A4, C2) có câu nhắc ở PH04 và bộ lọc từ khóa sức khỏe trước khi gửi ra ngoài, cùng bộ lọc tên/liên hệ của INV-48.
- **Vị trí:** chỉ mã xã/phường, không GPS, không số nhà trước khi chốt lớp.
- **Pháp lý (nhận định, chưa đối chiếu văn bản):** dữ liệu trẻ em và vị trí cần phụ huynh đồng ý theo Nghị định 13/2023 hoặc Luật Bảo vệ dữ liệu cá nhân 2025 nếu đã thay thế; lý lịch tư pháp và giới tính cần hỏi tư vấn trước khi chạy thật.

## H. Câu hỏi cần Đính chốt
1. **Mở rộng môn và lớp (A1, A2):** giữ R0 chỉ Toán 8 (D01) và chỉ thêm tiêu chí, hay mở nhiều môn/lớp? Mở rộng là thay đổi phạm vi lớn: dữ liệu môn/lớp trên hồ sơ, seed, màn hình, nghiệm thu.
2. **Giới tính gia sư (C3):** (a) không dùng; (b) phụ huynh tự bật làm điều kiện cứng, mặc định tắt, dùng giới tính gia sư tự khai, không bao giờ vào điểm hay lý do gợi ý; (c) chỉ hiện. S0 nghiêng về (b).
3. **Lý lịch tư pháp (D9):** có thêm loại xác minh này cho học trực tiếp không?
4. **Danh sách chọn** cho A3, A5, A9, C1: S0 soạn danh sách đầu, Đính duyệt câu chữ.
5. **Tiêu chí chất lượng D3, D4:** đồng ý để "Sau" (chỉ dùng khi có dữ liệu thật) không?
6. **D8:** gia sư không xác nhận lịch quá bao nhiêu ngày thì ẩn (đề xuất 30)?
7. **Sửa BR07** để hiện thêm các mục ở mục G.
8. Có tiêu chí nào còn thiếu không?

## I. Cách đưa tiêu chí mềm vào điểm (S0 đề xuất, chốt ở bước kiến trúc)
- **Thành phần riêng**, không nhét trường chọn vào `s`: embedding không bắt chính xác các trường chọn từ danh sách; điểm theo quy tắc chính xác và giải thích được hơn (INV-37).
- Thành phần dự kiến: `s` ngữ nghĩa (A4, A7, C2), `e` kinh nghiệm (A8), `a` lịch (B6), `d` khoảng cách (B4, chỉ trực tiếp), `m` khớp mục tiêu, bộ sách, phong cách (A3, A5, A9, C1), `v` mức xác minh (A10, D2, trọng số ≤ 0,1).
- Phụ huynh không chọn tiêu chí nào trong `m` thì `m = 0,5` cho mọi ứng viên, như cách BR03 tính `a`.
- Chưa có dữ liệu thật để chọn trọng số: ghi là giả thuyết, lưu phiên bản (INV-36), kiểm bằng bộ đánh giá; không chế dữ liệu đánh giá.
