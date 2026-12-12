import type { components } from "@tutorbridge/api-client";
import { shortCode } from "@/shared/lib/short-code";
import type { StatusTone } from "@/shared/ui/status-label";

export { shortCode };

export type AdminAccountView = components["schemas"]["AdminAccountView"];
export type MinimalReceipt = components["schemas"]["MinimalReceipt"];
export type AccountRole = AdminAccountView["role"];
export type AccountStatus = AdminAccountView["status"];

export function accountRoleLabel(role: AccountRole): string {
  switch (role) {
    case "PARENT":
      return "Phụ huynh";
    case "TUTOR":
      return "Gia sư";
    case "STUDENT":
      return "Học sinh";
    case "ADMIN":
      return "Quản trị";
  }
}

export function accountStatusOf(status: AccountStatus): { label: string; tone: StatusTone } {
  switch (status) {
    case "ACTIVE":
      return { label: "Đang hoạt động", tone: "success" };
    case "UNVERIFIED":
      return { label: "Chưa xác minh email", tone: "warning" };
    case "LOCKED":
      return { label: "Đang bị khóa", tone: "danger" };
    case "DELETED":
      return { label: "Đã xóa", tone: "neutral" };
  }
}
