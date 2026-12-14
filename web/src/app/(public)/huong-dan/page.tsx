import Link from "next/link";
import { Notice } from "@/shared/ui/notice";

export const metadata = {
  title: "Hướng dẫn và chính sách | TutorBridge",
  description:
    "Hướng dẫn sử dụng dành cho phụ huynh, gia sư, phạm vi thí điểm, chính sách dữ liệu, lưu trữ và quy trình hỗ trợ trên TutorBridge.",
};

const TOC_ITEMS = [
  { href: "#phu-huynh", label: "Hướng dẫn cho phụ huynh" },
  { href: "#gia-su", label: "Hướng dẫn cho gia sư" },
  { href: "#pham-vi-thi-diem", label: "Phạm vi thí điểm" },
  { href: "#chinh-sach-du-lieu", label: "Chính sách dữ liệu và lưu trữ" },
  { href: "#ho-tro", label: "Hỗ trợ và liên hệ" },
] as const;

// BR08 (docs/baseline/02-quy-tac-nghiep-vu.md) and FK-15. These are internal baseline periods, to be reviewed before a real pilot.
const RETENTION_ROWS = [
  {
    category: "Nháp không hoạt động",
    purpose: "Nháp nhu cầu, hồ sơ hoặc kế hoạch chưa gửi.",
    duration: "Sau 30 ngày không hoạt động được nhắc trước, và xóa sau 7 ngày nữa nếu không giữ lại.",
  },
  {
    category: "Dữ liệu lớp, tệp và nội dung đã công bố",
    purpose: "Quản lý lịch học, tiến độ và học liệu của từng lớp được gán.",
    duration:
      "Khi lớp kết thúc, quyền đọc nội dung đã công bố giữ tối đa 90 ngày; dữ liệu được xóa hoặc ẩn danh sau 90 ngày từ khi kết thúc. Tài liệu gốc chỉ còn chủ sở hữu hoặc người được cấp quyền riêng.",
  },
  {
    category: "Nhật ký kiểm toán",
    purpose: "Bảo vệ an toàn hệ thống và giải quyết khiếu nại.",
    duration: "Tối thiểu 180 ngày, không chứa học liệu nguyên văn.",
  },
  {
    category: "Ngoại lệ giữ tối thiểu khi xóa",
    purpose: "Giữ phần dữ liệu tối thiểu còn căn cứ (ví dụ vụ việc đang xử lý) khi có yêu cầu xóa.",
    duration:
      "Mỗi lần giữ có ngày rà lại. Quá ngày rà lại thì không tự xóa: phần giữ vẫn còn cho tới khi người phụ trách quyền riêng tư giải phóng hoặc giữ tiếp có lý do.",
  },
  {
    category: "Bản sao lưu mã hóa",
    purpose: "Phục hồi sự cố hạ tầng, không dùng làm kho truy cập thông thường.",
    duration: "7 ngày; nếu khôi phục từ bản sao lưu phải áp lại nhật ký xóa trước khi mở dịch vụ.",
  },
] as const;

export default function GuidePage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8 sm:py-12">
      <header className="flex flex-col gap-4 border-b pb-6">
        <h1 className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">Hướng dẫn và chính sách</h1>
        <p className="max-w-3xl text-base leading-relaxed text-muted-foreground">
          Tài liệu mô tả cách phụ huynh và gia sư tham gia nền tảng trên ứng dụng di động, giới hạn của giai đoạn thí
          điểm và cam kết xử lý dữ liệu tại TutorBridge.
        </p>
        <nav aria-label="Mục lục hướng dẫn" className="flex flex-wrap gap-2 pt-2">
          {TOC_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="rounded-md border bg-background px-3 py-1.5 text-sm font-medium text-primary transition-colors hover:bg-accent"
            >
              {item.label}
            </a>
          ))}
        </nav>
      </header>

      <section id="phu-huynh" aria-labelledby="parent-heading" className="flex flex-col gap-4 scroll-mt-6">
        <h2 id="parent-heading" className="text-2xl font-semibold tracking-tight">
          1. Hướng dẫn dành cho phụ huynh
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border bg-background p-5">
            <h3 className="mb-2 text-lg font-semibold">Tìm gia sư và học thử</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Tạo nhu cầu học tập với môn học, khối lớp và mục tiêu cụ thể trên ứng dụng di động. Hệ thống gợi ý các gia
              sư có hồ sơ đã qua xác minh để phụ huynh xem xét và xác nhận lớp học thử trước khi học chính thức.
            </p>
          </div>
          <div className="rounded-lg border bg-background p-5">
            <h3 className="mb-2 text-lg font-semibold">Theo dõi lớp học và bảo vệ quyền riêng tư</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Phụ huynh theo dõi lịch học, trạng thái buổi học và có thể gửi yêu cầu hỗ trợ hoặc yêu cầu thu hồi, xóa dữ
              liệu trực tiếp từ ứng dụng di động khi cần thiết.
            </p>
          </div>
        </div>
      </section>

      <section id="gia-su" aria-labelledby="tutor-heading" className="flex flex-col gap-4 scroll-mt-6">
        <h2 id="tutor-heading" className="text-2xl font-semibold tracking-tight">
          2. Hướng dẫn dành cho gia sư
        </h2>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border bg-background p-5">
            <h3 className="mb-2 text-lg font-semibold">Xác minh hồ sơ và nhận lớp</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Gia sư hoàn thiện hồ sơ năng lực và gửi xác minh trước khi xuất hiện trong danh sách gợi ý lớp mới. Tài
              khoản đang bị khóa vì sự cố hoặc vi phạm sẽ tạm dừng gợi ý và thu hồi các phiên đăng nhập cũ.
            </p>
          </div>
          <div className="rounded-lg border bg-background p-5">
            <h3 className="mb-2 text-lg font-semibold">Soạn học liệu và quyền kiểm soát tài liệu gốc</h3>
            <p className="text-sm leading-relaxed text-muted-foreground">
              Trợ lý AI (khi chính sách hệ thống đang bật) chỉ hỗ trợ soạn khung bài giảng, tuyệt đối không giải đề hay
              làm bài hộ học sinh; gia sư luôn có thể từ chối hoặc soạn thủ công. Tài liệu riêng tư được bảo vệ mặc định:
              nhân sự hỗ trợ chỉ được xem bản gốc trong tối đa 24 giờ khi chính chủ sở hữu chấp thuận cho từng vụ việc.
            </p>
          </div>
        </div>
      </section>

      <section id="pham-vi-thi-diem" aria-labelledby="pilot-heading" className="flex flex-col gap-4 scroll-mt-6">
        <h2 id="pilot-heading" className="text-2xl font-semibold tracking-tight">
          3. Phạm vi thí điểm
        </h2>
        <Notice
          tone="info"
          message="Phiên bản hiện tại thuộc giai đoạn thí điểm: tập trung vào xác minh gia sư, đối sánh nhu cầu học tập, theo dõi buổi học, soạn học liệu có kiểm soát và quản trị an toàn dữ liệu. Nền tảng chưa triển khai thanh toán trực tuyến trong ứng dụng và không công bố cam kết chỉ số dịch vụ hoặc thống kê thương mại chưa kiểm chứng."
        />
      </section>

      <section id="chinh-sach-du-lieu" aria-labelledby="policy-heading" className="flex flex-col gap-5 scroll-mt-6">
        <h2 id="policy-heading" className="text-2xl font-semibold tracking-tight">
          4. Chính sách dữ liệu, lưu trữ và xóa tài khoản
        </h2>

        <div className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold">Thu thập tối thiểu và phân quyền nội bộ</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Dữ liệu chỉ được thu thập theo đúng vai trò vận hành lớp học. Khu vực web quản trị không cung cấp danh sách
            tìm kiếm tự do toàn bộ tài khoản người dùng; nhân sự hỗ trợ chỉ tra cứu được thành viên thuộc lớp có vụ việc
            mở và không thể tự cấp quyền xem học liệu cho chính mình.
          </p>
        </div>

        <div className="overflow-x-auto rounded-lg border">
          <table className="w-full border-collapse text-left text-sm">
            <caption className="border-b bg-muted/40 px-4 py-2.5 text-left font-medium text-foreground">
              Thời hạn lưu trữ theo từng nhóm dữ liệu
            </caption>
            <thead>
              <tr className="border-b bg-muted/20">
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Nhóm dữ liệu
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Mục đích sử dụng
                </th>
                <th scope="col" className="px-4 py-2.5 font-semibold">
                  Thời hạn lưu trữ
                </th>
              </tr>
            </thead>
            <tbody>
              {RETENTION_ROWS.map((row) => (
                <tr key={row.category} className="border-b last:border-b-0">
                  <td className="px-4 py-3 font-medium text-foreground">{row.category}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.purpose}</td>
                  <td className="px-4 py-3 text-muted-foreground">{row.duration}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-2">
          <h3 className="text-lg font-semibold">Quy trình xóa dữ liệu và ngoại lệ giữ tối thiểu</h3>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Ngay khi hệ thống tiếp nhận yêu cầu thu hồi hoặc xóa tài khoản, quyền truy cập dữ liệu bị chặn ngay lập tức.
            Các kho lưu trữ liên quan tiến hành xóa hoặc chuyển sang trạng thái giữ tối thiểu có thời hạn rà soát rõ
            ràng khi còn tranh chấp cần xử lý. Nếu hệ thống phải khôi phục từ bản sao lưu kỹ thuật, nhật ký xóa sẽ được
            áp lại trước khi mở lại dịch vụ.
          </p>
        </div>

        <Notice
          tone="warning"
          message="Giới hạn xóa ngoài máy chủ: hệ thống sẽ thu hồi quyền truy cập và xóa bản lưu trên hạ tầng TutorBridge, nhưng không thể xóa từ xa các tệp hoặc bản sao mà bạn hoặc người có quyền hợp lệ đã tải về thiết bị cá nhân trước thời điểm thu hồi."
        />
      </section>

      <section id="ho-tro" aria-labelledby="support-heading" className="flex flex-col gap-4 rounded-xl border bg-muted/30 p-6 scroll-mt-6">
        <h2 id="support-heading" className="text-2xl font-semibold tracking-tight">
          5. Hỗ trợ và liên hệ
        </h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          Phụ huynh và gia sư gửi yêu cầu hỗ trợ lớp học, khiếu nại nội dung hoặc yêu cầu xóa dữ liệu ngay trong mục Hỗ
          trợ của ứng dụng di động để gắn đúng ngữ cảnh tài khoản và vụ việc. Cổng quản trị web dưới đây chỉ dành cho
          nhân sự vận hành được phân quyền.
        </p>
        <div className="flex flex-wrap items-center gap-4 pt-1 text-sm">
          <Link href="/" className="font-medium text-primary underline-offset-4 hover:underline">
            Quay lại trang giới thiệu
          </Link>
          <Link href="/admin/sign-in" className="font-medium text-primary underline-offset-4 hover:underline">
            Đăng nhập quản trị
          </Link>
        </div>
      </section>
    </div>
  );
}
