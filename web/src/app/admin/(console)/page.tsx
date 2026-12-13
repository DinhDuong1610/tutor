import { redirect } from "next/navigation";
import { Suspense } from "react";
import { defaultAdminHomePath } from "@/shared/session/console-nav";
import { getAdminSessionView } from "@/shared/session/verify";

export const metadata = { title: "Quản trị | TutorBridge" };

// Lands on the first console queue allowed for the signed-in admin's capabilities.
export default function AdminHomePage() {
  return (
    <Suspense
      fallback={
        <p role="status" className="px-4 py-8 text-muted-foreground">
          Đang tải…
        </p>
      }
    >
      <AdminHomeRedirect />
    </Suspense>
  );
}

async function AdminHomeRedirect() {
  const session = await getAdminSessionView();
  return redirect(defaultAdminHomePath(session));
}
