import { Suspense } from "react";
import { AdminConsoleNav } from "@/shared/session/console-nav";
import { verifyAdminSession } from "@/shared/session/verify";

// Admin console shell. Every page under it needs a live admin session, checked against the API.
export default function AdminConsoleLayout({ children }: LayoutProps<"/admin">) {
  return (
    <div className="min-h-dvh">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:border focus:bg-background focus:px-3 focus:py-2 focus:text-sm focus:font-medium focus:text-primary"
      >
        Chuyển đến nội dung chính
      </a>
      <header className="border-b bg-muted">
        <nav aria-label="Quản trị" className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-2 px-4 py-3">
          <span className="font-semibold">Quản trị TutorBridge</span>
          <Suspense fallback={null}>
            <AdminConsoleNav />
          </Suspense>
        </nav>
      </header>
      <main id="admin-main" tabIndex={-1} className="mx-auto max-w-6xl">
        <Suspense
          fallback={
            <p role="status" className="px-4 py-12 text-muted-foreground">
              Đang kiểm tra phiên đăng nhập…
            </p>
          }
        >
          <RequireAdminSession>{children}</RequireAdminSession>
        </Suspense>
      </main>
    </div>
  );
}

async function RequireAdminSession({ children }: { children: React.ReactNode }) {
  await verifyAdminSession();
  return children;
}
