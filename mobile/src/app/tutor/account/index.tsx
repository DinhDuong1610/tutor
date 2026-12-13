// Tài khoản of the tutor (#205): GS02, GS03 and AUTH06, as the parent's. The role area's layout already requires
// a TUTOR session.
import { useRouter } from "expo-router";
import { AccountMenuScreen } from "@/features/account/screens/AccountMenuScreen";

export default function TutorAccountRoute() {
  const router = useRouter();
  return (
    <AccountMenuScreen
      items={[
        { key: "profile", title: "Hồ sơ chuyên môn và học phí", icon: "edit", onPress: () => router.push("/tutor/profile") },
        { key: "evidence", title: "Minh chứng và kết quả xác minh", icon: "description_fill", onPress: () => router.push("/tutor/evidence") },
        { key: "security", title: "Bảo mật và phiên", icon: "verified_fill", onPress: () => router.push("/tutor/security") },
        { key: "support", title: "Yêu cầu hỗ trợ", icon: "info", onPress: () => router.push("/tutor/support") },
        { key: "privacy", title: "Quyền dữ liệu và yêu cầu xóa", icon: "description_fill", onPress: () => router.push("/tutor/privacy") },
      ]}
    />
  );
}
