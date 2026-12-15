# CR-017 phụ lục B: danh sách chọn

**Trạng thái:** S0 soạn (16/12/2026), **chờ Đính duyệt câu chữ** (FK-23 câu 4). Mã (cột 1) là giá trị trong hợp đồng API; chỉ câu chữ hiển thị (cột 2, 3) đổi được mà không đổi hợp đồng.

## Mục tiêu học (`LearningGoal`) — PH04 chọn tối đa 3; GS02 chọn tối đa 5 mục mình dạy
| Mã | Nhãn | Mô tả ngắn |
|---|---|---|
| `FOUNDATION` | Lấy lại gốc | Ôn lại kiến thức nền còn hổng |
| `CONSOLIDATE` | Củng cố bài trên lớp | Theo kịp và chắc bài đang học |
| `ADVANCED` | Nâng cao | Bài khó hơn chương trình |
| `GIFTED_EXAM` | Ôn thi học sinh giỏi | Luyện đề thi học sinh giỏi |
| `GRADE10_ENTRANCE` | Ôn thi vào lớp 10 | Luyện đề và chiến lược thi |

## Bộ sách (`Curriculum`) — PH04 chọn một hoặc "Không rõ"; GS02 chọn tối đa 4
| Mã | Nhãn |
|---|---|
| `KET_NOI_TRI_THUC` | Kết nối tri thức với cuộc sống |
| `CHAN_TROI_SANG_TAO` | Chân trời sáng tạo |
| `CANH_DIEU` | Cánh Diều |
| `INTERNATIONAL` | Chương trình quốc tế |

## Phong cách dạy (`TeachingStyle`) — PH04 chọn tối đa 3 "con hợp với"; GS02 chọn tối đa 3
| Mã | Nhãn | Mô tả ngắn |
|---|---|---|
| `PATIENT_EXPLAINING` | Giảng chậm, kỹ | Giải thích từng bước, nhắc lại khi cần |
| `PRACTICE_FOCUSED` | Luyện nhiều bài tập | Học qua làm bài, chữa bài |
| `ENCOURAGING` | Khích lệ, nhẹ nhàng | Động viên, giữ hứng thú |
| `STRUCTURED_STRICT` | Kỷ luật, có kế hoạch | Mục tiêu rõ, kiểm tra đều |
| `INTERACTIVE` | Hỏi đáp, tương tác | Đặt câu hỏi để con tự nghĩ |

## Hình thức (`TeachingMode`)
| Mã | Nhãn |
|---|---|
| `ONLINE` | Học trực tuyến |
| `IN_PERSON` | Học trực tiếp |
| `BOTH` | Cả hai |

## Công cụ dạy trực tuyến (`OnlineTool`) — GS02
| Mã | Nhãn |
|---|---|
| `DRAWING_TABLET` | Bảng vẽ điện tử |
| `CAMERA` | Camera |
| `WHITEBOARD_APP` | Bảng trắng trực tuyến |
| `SCREEN_SHARING` | Chia sẻ màn hình |

## Nghề nghiệp (`TutorOccupation`) — GS02
| Mã | Nhãn |
|---|---|
| `UNIVERSITY_STUDENT` | Sinh viên |
| `SCHOOL_TEACHER` | Giáo viên đang dạy |
| `RETIRED_TEACHER` | Giáo viên đã nghỉ hưu |
| `OTHER` | Khác |

## Giới tính gia sư (`TutorGender`)
- GS02: "Giới tính (không hiện cho phụ huynh)" — Nữ / Nam / Không khai.
- PH04 (mặc định tắt): công tắc "Chỉ gợi ý gia sư nữ/nam" — Nữ / Nam. Gia sư "Không khai" không qua lọc khi phụ huynh bật.

## Câu nhắc ở PH04 (ô mục tiêu tự do)
"Mô tả việc học của con. Không ghi tên, trường, số điện thoại hay thông tin sức khỏe của con."
