import Link from "next/link";

/** Public site layout for TutorBridge introduction and guide/policy pages. Never loads private learning records. */
export default function PublicLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <a
        href="#public-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-sm focus:font-medium focus:outline-2 focus:outline-offset-2 focus:outline-ring"
      >
        Chuyển tới nội dung chính
      </a>
      <header className="border-b bg-background">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-4">
          <div className="flex flex-wrap items-center gap-6">
            <Link href="/" className="text-lg font-semibold tracking-tight text-foreground">
              TutorBridge
            </Link>
            <nav aria-label="Trang công khai" className="flex flex-wrap items-center gap-5 text-sm">
              <Link href="/" className="font-medium text-foreground underline-offset-4 hover:text-primary hover:underline">
                Giới thiệu
              </Link>
              <Link
                href="/huong-dan"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Hướng dẫn và chính sách
              </Link>
            </nav>
          </div>
          <Link
            href="/admin/sign-in"
            className="rounded-md border px-3 py-1.5 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            Đăng nhập quản trị
          </Link>
        </div>
      </header>
      <main id="public-main" tabIndex={-1} className="flex-1">
        {children}
      </main>
      <footer className="border-t bg-muted/40">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
          <p>
            TutorBridge — Kết nối phụ huynh và gia sư theo quy trình xác minh và bảo vệ dữ liệu trong giai đoạn thí điểm.
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <Link href="/" className="underline-offset-4 hover:text-foreground hover:underline">
              Giới thiệu
            </Link>
            <Link href="/huong-dan" className="underline-offset-4 hover:text-foreground hover:underline">
              Hướng dẫn và chính sách
            </Link>
            <Link href="/admin/sign-in" className="underline-offset-4 hover:text-foreground hover:underline">
              Đăng nhập quản trị
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
