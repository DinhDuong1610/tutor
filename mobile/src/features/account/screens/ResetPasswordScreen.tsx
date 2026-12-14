// AUTH05 Đặt lại mật khẩu (UC01, FR-39)
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { StyleSheet, Text } from "react-native";
import { useServerErrors } from "@/shared/form/serverErrors";
import { useSession } from "@/shared/session/SessionProvider";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { colors, typography } from "@/shared/ui/theme";
import { useResetPassword } from "../api";
import { AuthLayout } from "../components/AuthLayout";
import { AccountTextField } from "../components/fields";
import { isLinkToken, PASSWORD_MAX, PASSWORD_MIN, resetPasswordSchema, type ResetPasswordForm } from "../schemas";

type Props = {
  /** The token from the email link (`/reset-password?token=...`). */
  token: unknown;
  onGoToSignIn: () => void;
  onRequestNewLink: () => void;
};

export function ResetPasswordScreen({ token, onGoToSignIn, onRequestNewLink }: Props) {
  const validToken = isLinkToken(token) ? token : null;
  const form = useForm<ResetPasswordForm>({ resolver: zodResolver(resetPasswordSchema), defaultValues: { newPassword: "" } });
  const reset = useResetPassword(validToken ?? "");
  const otherErrors = useServerErrors(reset.error, form.setError, ["newPassword"]);
  const [retriedAfterUnknown, setRetriedAfterUnknown] = useState(false);
  const session = useSession();
  const signedIn = session.status === "signedIn";
  const { signOut } = session;

  // The reset revoked every session on the server. A link opened while signed in (Q8) must not
  // leave this device holding a dead token.
  useEffect(() => {
    if (reset.state === "confirmed" && signedIn) void signOut();
  }, [reset.state, signedIn, signOut]);

  function retryReset() {
    setRetriedAfterUnknown(true);
    return reset.retry();
  }

  const linkGone =
    reset.state === "failed" &&
    !retriedAfterUnknown &&
    (reset.error?.code === "LINK_EXPIRED" || reset.error?.code === "LINK_USED");

  if (reset.state === "confirmed") {
    return (
      <AuthLayout title="Đã đặt lại mật khẩu">
        <PaperCard>
          <Notice tone="success" message="Đã đổi mật khẩu. Mọi phiên đăng nhập cũ đã bị đăng xuất. Hãy đăng nhập lại bằng mật khẩu mới." />
          <Button title="Đăng nhập" onPress={onGoToSignIn} />
        </PaperCard>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Đặt lại mật khẩu" onBack={onGoToSignIn} lead={validToken ? "Đặt mật khẩu mới cho tài khoản của bạn." : undefined}>
      {validToken ? (
        <PaperCard>
          <AccountTextField
            control={form.control}
            name="newPassword"
            label="Mật khẩu mới"
            hint={`${PASSWORD_MIN}–${PASSWORD_MAX} ký tự.`}
            secureTextEntry
            autoCapitalize="none"
            autoComplete="new-password"
          />
          <Text style={styles.body}>Sau khi đổi, mọi thiết bị đang đăng nhập sẽ bị đăng xuất.</Text>
          {otherErrors.map((message) => (
            <Notice key={message} tone="danger" message={message} />
          ))}
          {linkGone ? (
            // AUTH05 shows one state for an expired and a used link.
            <Notice
              tone="danger"
              message="Liên kết không còn dùng được. Liên kết đặt lại mật khẩu chỉ dùng một lần và có hạn 15 phút. Hãy yêu cầu liên kết mới."
            />
          ) : (
            <CommandStatus command={{ ...reset, retry: retryReset }} confirmedMessage="" />
          )}
          {reset.state === "failed" && retriedAfterUnknown ? (
            // The first attempt may have changed the password before the connection dropped.
            <Text style={styles.body}>Lần gửi trước có thể đã đổi mật khẩu. Hãy thử đăng nhập bằng mật khẩu mới trước.</Text>
          ) : null}
          <Button
            title="Đặt mật khẩu mới"
            busy={reset.state === "sending"}
            onPress={form.handleSubmit((values) => reset.submit(values))}
          />
        </PaperCard>
      ) : (
        <Notice tone="danger" message="Liên kết đặt lại mật khẩu không hợp lệ. Hãy mở đúng liên kết trong email, hoặc yêu cầu liên kết mới." />
      )}
      {validToken === null || reset.state === "failed" ? (
        <Button variant="secondary" title="Yêu cầu liên kết mới" onPress={onRequestNewLink} />
      ) : null}
      <LinkButton title="Quay lại đăng nhập" onPress={onGoToSignIn} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.text },
});
