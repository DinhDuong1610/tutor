// AUTH04 Yêu cầu khôi phục mật khẩu (UC01, FR-39)
import { LinkButton } from "@/shared/ui/LinkButton";
import { PaperCard } from "@/shared/ui/PaperCard";
import { useRequestRecovery } from "../api";
import { AuthLayout } from "../components/AuthLayout";
import { EmailRequestForm } from "../components/EmailRequestForm";

type Props = {
  onGoToSignIn: () => void;
};

// AUTH04 "Đã gửi": conditional, so it confirms no account either.
const SENT =
  "Kiểm tra email của bạn. Nếu email này có tài khoản, chúng tôi đã gửi liên kết đặt lại mật khẩu. Liên kết có hạn 15 phút. Không thấy email? Xem thư mục Spam, hoặc gửi lại sau ít phút.";

/** The answer is the same whether or not the email has an account (UC01), so it never confirms one. */
export function RecoveryScreen({ onGoToSignIn }: Props) {
  const recovery = useRequestRecovery();

  return (
    <AuthLayout title="Quên mật khẩu" onBack={onGoToSignIn} lead="Nhập email của tài khoản. Chúng tôi sẽ gửi liên kết đặt lại mật khẩu, có hạn 15 phút.">
      <PaperCard>
        <EmailRequestForm command={recovery} submitTitle="Gửi liên kết" confirmedMessage={SENT} />
      </PaperCard>
      <LinkButton title="Quay lại đăng nhập" onPress={onGoToSignIn} />
    </AuthLayout>
  );
}
