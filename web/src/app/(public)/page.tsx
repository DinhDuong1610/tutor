import { BookOpen, Lock, ShieldCheck, Users } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/shared/ui/button";
import { Notice } from "@/shared/ui/notice";

export const metadata = {
  title: "Giới thiệu | TutorBridge",
  description:
    "TutorBridge kết nối phụ huynh và gia sư đã xác minh hồ sơ với quy trình học thử, theo dõi buổi học và kiểm soát quyền riêng tư minh bạch.",
};

const WORKFLOW_STEPS = [
  {
    step: "Bước 1",
    title: "Đăng nhu cầu học tập rõ ràng",
    description:
      "Phụ huynh tạo nhu cầu theo môn học, trình độ và khung thời gian mong muốn ngay trên ứng dụng di động.",
    Icon: Users,
  },
  {
    step: "Bước 2",
    title: "Đối sánh gia sư đã xác minh",
    description:
      "Hệ thống chỉ gợi ý gia sư có hồ sơ đã qua thẩm định danh tính và bằng cấp hợp lệ trước khi nhận lớp.",
    Icon: ShieldCheck,
  },
  {
    step: "Bước 3",
    title: "Theo dõi lớp học và học liệu an toàn",
    description:
      "Lịch học, học liệu và trao đổi hỗ trợ được tách biệt theo từng lớp, giúp phụ huynh và gia sư bám sát tiến độ.",
    Icon: BookOpen,
  },
] as const;

const SAFETY_PRINCIPLES = [
  "Không hỗ trợ làm bài hộ, giải đề trực tiếp hay gian lận học tập; công cụ AI chỉ hỗ trợ gia sư soạn khung bài giảng khi chính sách đang bật và không thay thế người dạy.",
  "Không công khai danh sách học sinh, hồ sơ gia sư, nội dung lớp học hoặc tài liệu giảng dạy ra cổng web công khai.",
  "Học liệu riêng của gia sư không bị nhân sự hỗ trợ đọc mặc định; mọi quyền xem tài liệu gốc chỉ phát sinh khi chủ sở hữu chấp thuận theo từng vụ việc và tối đa 24 giờ.",
  "Mọi thao tác quản trị liên quan đến xác minh, xử lý vi phạm và yêu cầu xóa dữ liệu đều được ghi nhận trong nhật ký kiểm toán.",
] as const;

export default function HomePage() {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-10 px-4 py-8 sm:py-12">
      <section aria-labelledby="hero-heading" className="flex flex-col gap-6 rounded-xl border bg-card p-6 sm:p-8">
        <div className="flex max-w-3xl flex-col gap-4">
          <p className="text-sm font-medium text-primary">Nền tảng kết nối gia sư — Giai đoạn thí điểm</p>
          <h1 id="hero-heading" className="text-3xl font-semibold tracking-tight text-foreground sm:text-4xl">
            Kết nối phụ huynh và gia sư minh bạch, có kiểm chứng
          </h1>
          <p className="text-base leading-relaxed text-muted-foreground">
            TutorBridge hỗ trợ phụ huynh tìm gia sư phù hợp theo nhu cầu học tập cụ thể, đồng thời giúp gia sư quản lý
            lớp học, buổi dạy và học liệu trên một quy trình thống nhất, tôn trọng quyền riêng tư.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Link href="/huong-dan" className={buttonVariants({ size: "lg" })}>
            Xem hướng dẫn và chính sách
          </Link>
          <a href="#cach-hoat-dong" className={buttonVariants({ variant: "outline", size: "lg" })}>
            Tìm hiểu cách hoạt động
          </a>
        </div>

        <Notice
          tone="info"
          message="Trang giới thiệu công khai chỉ cung cấp thông tin nền tảng và chính sách sử dụng; toàn bộ dữ liệu học sinh, gia sư, lớp học và học liệu chỉ được truy cập trong phiên đăng nhập hợp lệ."
        />
      </section>

      <section id="cach-hoat-dong" aria-labelledby="workflow-heading" className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 id="workflow-heading" className="text-2xl font-semibold tracking-tight">
            Cách hoạt động trong giai đoạn thí điểm
          </h2>
          <p className="max-w-3xl text-muted-foreground">
            Quy trình tập trung vào tính rõ ràng từ lúc phụ huynh đặt nhu cầu tới khi hình thành lớp học chính thức.
          </p>
        </div>

        <div className="grid gap-4 md:grid-cols-3">
          {WORKFLOW_STEPS.map(({ step, title, description, Icon }) => (
            <article key={step} className="flex flex-col gap-3 rounded-lg border bg-background p-5">
              <div className="flex items-center gap-2 text-sm font-medium text-primary">
                <Icon aria-hidden="true" className="size-4 shrink-0" />
                <span>{step}</span>
              </div>
              <h3 className="text-lg font-semibold text-foreground">{title}</h3>
              <p className="text-sm leading-relaxed text-muted-foreground">{description}</p>
            </article>
          ))}
        </div>
      </section>

      <section aria-labelledby="safety-heading" className="flex flex-col gap-5 rounded-xl border bg-muted/30 p-6">
        <div className="flex items-center gap-2">
          <Lock aria-hidden="true" className="size-5 text-primary" />
          <h2 id="safety-heading" className="text-2xl font-semibold tracking-tight">
            Nguyên tắc an toàn và quyền riêng tư
          </h2>
        </div>
        <ul className="grid gap-3 sm:grid-cols-2">
          {SAFETY_PRINCIPLES.map((item) => (
            <li key={item} className="rounded-lg border bg-background p-4 text-sm leading-relaxed text-foreground">
              {item}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="roles-heading" className="grid gap-4 md:grid-cols-2">
        <article className="flex flex-col gap-3 rounded-lg border bg-background p-6">
          <h2 id="roles-heading" className="text-xl font-semibold">
            Phụ huynh và gia sư sử dụng trên ứng dụng di động
          </h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Phụ huynh và gia sư thực hiện đăng ký nhu cầu, thẩm định hồ sơ, xác nhận lịch học, soạn học liệu và gửi yêu
            cầu hỗ trợ trực tiếp trên ứng dụng di động TutorBridge.
          </p>
          <div className="pt-1">
            <Link href="/huong-dan" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Đọc hướng dẫn cho phụ huynh và gia sư
            </Link>
          </div>
        </article>

        <article className="flex flex-col gap-3 rounded-lg border bg-background p-6">
          <h2 className="text-xl font-semibold">Cổng web quản trị dành cho vận hành</h2>
          <p className="text-sm leading-relaxed text-muted-foreground">
            Khu vực quản trị trên web chỉ phục vụ nhân sự được cấp quyền để thẩm định hồ sơ gia sư, xử lý vụ việc hỗ trợ,
            giám sát chính sách AI, xử lý yêu cầu quyền riêng tư và xem nhật ký kiểm toán.
          </p>
          <div className="pt-1">
            <Link href="/admin/sign-in" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
              Chuyển tới đăng nhập quản trị
            </Link>
          </div>
        </article>
      </section>
    </div>
  );
}
