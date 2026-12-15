// AUTH01 Đăng ký và chọn vai trò (UC01, FR-01)
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { StyleSheet, Text } from "react-native";
import { useServerErrors } from "@/shared/form/serverErrors";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { LinkButton } from "@/shared/ui/LinkButton";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { Icon } from "@/shared/ui/Icon";
import { colors, typography } from "@/shared/ui/theme";
import { useRegister } from "../api";
import { AuthLayout } from "../components/AuthLayout";
import { AccountTextField, CheckboxField, RadioField } from "../components/fields";
import {
  PASSWORD_MAX,
  PASSWORD_MIN,
  registrationSchema,
  type RegistrationForm,
  type RegistrationFormInput,
} from "../schemas";

type Props = {
  /** The terms version the user agrees to. Source still TBD (handoff TB-10, Q2); without it nothing is sent. */
  termsVersion: string | undefined;
  onGoToSignIn: () => void;
  /** AUTH02 without a token: ask for a new verification link. */
  onResendVerification: () => void;
};

const ROLES = [
  { value: "PARENT", label: "Phụ huynh", description: "Tìm gia sư", icon: "person" },
  { value: "TUTOR", label: "Gia sư", description: "Nhận lớp dạy", icon: "description_fill" },
] as const;

export function RegisterScreen({ termsVersion, onGoToSignIn, onResendVerification }: Props) {
  const form = useForm<RegistrationFormInput, unknown, RegistrationForm>({
    resolver: zodResolver(registrationSchema),
    defaultValues: { email: "", displayName: "", password: "", role: undefined, termsAccepted: false as true },
  });
  const register = useRegister(termsVersion ?? "");
  const role = useWatch({ control: form.control, name: "role" });
  const otherErrors = useServerErrors(register.error, form.setError, ["email", "displayName", "password", "role"]);

  if (register.state === "confirmed" && register.result) {
    // The same answer whether or not the email already had an account (AC-UC01-01), so it confirms neither.
    // The server's sentence stays instead of AUTH01's "Đã gửi email xác minh tới địa chỉ bạn vừa nhập.":
    // a taken email gets no email, so that sentence would be untrue there (#142, for Đính).
    return (
      <AuthLayout title="Kiểm tra hộp thư email" lead="Chỉ còn 1 bước nhỏ để kích hoạt tài khoản của bạn.">
        <PaperCard>
          <Icon name="mark_email_unread" size={78} color={colors.primary} />
          <Notice tone="success" message={register.result.message} />
          <Text style={styles.body}>Liên kết có hạn 30 phút.</Text>
          <Button title="Gửi lại email xác minh" onPress={onResendVerification} />
        </PaperCard>
        <LinkButton title="Đến trang đăng nhập" onPress={onGoToSignIn} />
      </AuthLayout>
    );
  }

  return (
    <AuthLayout title="Tạo tài khoản mới" lead="Chọn vai trò phù hợp để bắt đầu cùng TutorBridge.">
      <RadioField
        control={form.control}
        name="role"
        label="Chỉ phụ huynh và gia sư tự đăng ký. Bạn là:"
        options={ROLES}
        layout="tiles"
      />
      {!role ? <Text style={styles.body}>Bạn chưa chọn vai trò.</Text> : null}
      <PaperCard>
        <AccountTextField
          control={form.control}
          name="email"
          label="Email đăng nhập"
          autoCapitalize="none"
          autoComplete="email"
          keyboardType="email-address"
          inputMode="email"
          hint="Nhận liên kết xác minh có hạn 30 phút."
        />
        <AccountTextField
          control={form.control}
          name="displayName"
          label="Tên hiển thị"
          hint="Gia sư và phụ huynh khác thấy tên này."
          autoComplete="name"
        />
        <AccountTextField
          control={form.control}
          name="password"
          label={`Mật khẩu (${PASSWORD_MIN}–${PASSWORD_MAX} ký tự)`}
          hint={`${PASSWORD_MIN}–${PASSWORD_MAX} ký tự.`}
          secureTextEntry
          autoCapitalize="none"
          autoComplete="new-password"
        />
        <CheckboxField
          control={form.control}
          name="termsAccepted"
          label="Tôi đồng ý với Điều khoản sử dụng."
        />
      </PaperCard>
      {termsVersion ? null : <Notice tone="danger" message="Ứng dụng chưa cấu hình phiên bản điều khoản." />}
      {otherErrors.map((message) => (
        <Notice key={message} tone="danger" message={message} />
      ))}
      <CommandStatus command={register} confirmedMessage="Đã gửi đăng ký." />
      <Button
        title="Tạo tài khoản"
        busy={register.state === "sending"}
        disabled={!termsVersion}
        onPress={form.handleSubmit((values) => register.submit(values))}
      />
      <LinkButton title="Tôi đã có tài khoản" onPress={onGoToSignIn} />
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  body: { ...typography.body, color: colors.text },
});
