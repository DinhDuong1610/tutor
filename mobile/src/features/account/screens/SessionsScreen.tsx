// AUTH06 Bảo mật và quản lý phiên: xem phiên, thu hồi phiên, đăng xuất (UC01, FR-02, FR-39).
// Đổi mật khẩu ở ChangePasswordScreen.
import { formatDateTime } from "@tutorbridge/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import type { components } from "@tutorbridge/api-client";
import { useSession } from "@/shared/session/SessionProvider";
import { Button } from "@/shared/ui/Button";
import { CommandStatus } from "@/shared/ui/CommandStatus";
import { Notice } from "@/shared/ui/Notice";
import { PaperCard } from "@/shared/ui/PaperCard";
import { QueryScreen } from "@/shared/ui/QueryScreen";
import { SectionHeading } from "@/features/home/components/v2Primitives";
import { colors, radius, shadows, spacing, typography } from "@/shared/ui/theme";
import { OWN_SESSIONS_KEY, useLogout, useOwnSessions, useRevokeSession } from "../api";

type SessionMetadata = components["schemas"]["SessionMetadata"];

export function SessionsScreen({ onChangePassword, onBack }: { onChangePassword: () => void; onBack?: () => void }) {
  const sessions = useOwnSessions();

  return (
    // No `empty` on QueryScreen: it would replace the content and hide "Đổi mật khẩu".
    <QueryScreen title="Bảo mật và phiên" onBack={onBack} query={sessions}>
      {(data) => (
        <ScrollView contentContainerStyle={styles.list}>
          <SectionHeading number="01" label="TRẠNG THÁI TÀI KHOẢN" />
          <PaperCard>
            <Text style={styles.device}>Đang đăng nhập</Text>
            <Text style={styles.note}>Sau khi đổi, mọi thiết bị, kể cả máy này, sẽ bị đăng xuất.</Text>
            <Button variant="neutral" title="Đổi mật khẩu" onPress={onChangePassword} />
          </PaperCard>
          {/* v2 ruled heading (Figma 166:3029), without its "01": these sections are not a sequence (08-chong-ai-slop.md).
              "2 phiên" is left out: the list is paged, so the app does not know the total. */}
          <SectionHeading number="02" label="THIẾT BỊ ĐANG ĐĂNG NHẬP" />
          {data.pages.every((page) => page.items.every((item) => item.revoked)) ? (
            <Notice tone="info" message="Không có phiên đăng nhập nào." />
          ) : null}
          {data.pages
            .flatMap((page) => page.items)
            .filter((item) => !item.revoked)
            .map((item) => (item.current ? <CurrentSession key={item.id} session={item} /> : <OtherSession key={item.id} session={item} />))}
          {sessions.hasNextPage ? (
            <Button
              variant="secondary"
              title="Xem thêm phiên"
              busy={sessions.isFetchingNextPage}
              onPress={() => void sessions.fetchNextPage()}
            />
          ) : null}
        </ScrollView>
      )}
    </QueryScreen>
  );
}

/** Sessions issued before V9 have an empty label (TB-8); never show a blank name. */
function deviceName(session: SessionMetadata) {
  return session.deviceLabel.trim() === "" ? "Thiết bị không rõ" : session.deviceLabel;
}

function Details({ session }: { session: SessionMetadata }) {
  return (
    <>
      <Text style={styles.device}>{deviceName(session)}</Text>
      <Text style={styles.muted}>Hoạt động gần nhất: {formatDateTime(session.lastSeenAt)}</Text>
      <Text style={styles.muted}>Hết hạn: {formatDateTime(session.expiresAt)}</Text>
    </>
  );
}

/** This device. Signing out calls the API first, then forgets the session here. */
function CurrentSession({ session }: { session: SessionMetadata }) {
  const auth = useSession();
  const logout = useLogout();

  const { signOut } = auth;
  // Forget the session here only after the server confirms, so a lost request is not reported as done.
  useEffect(() => {
    if (logout.state === "confirmed") void signOut();
  }, [logout.state, signOut]);

  return (
    <View style={styles.card} accessibilityLabel={`${deviceName(session)}, thiết bị này`}>
      <Text style={[styles.badge, styles.badgeCurrent]}>Thiết bị này</Text>
      <Details session={session} />
      <CommandStatus command={logout} confirmedMessage="Đã đăng xuất." />
      {logout.state === "unknown" ? (
        // Anyone must be able to leave a shared device (handoff TB-10, Q12). Truthful: only this device.
        <Notice
          tone="info"
          message="Nếu không kết nối được, bạn vẫn có thể đăng xuất khỏi máy này. Phiên trên máy chủ sẽ tự hết hạn, hoặc thu hồi nó từ máy khác."
          action={<Button variant="secondary" title="Đăng xuất khỏi máy này" onPress={() => void signOut()} />}
        />
      ) : null}
      <Button title="Đăng xuất tài khoản" busy={logout.state === "sending"} onPress={() => void logout.submit(undefined)} />
    </View>
  );
}

/** Another device. Revoking asks for confirmation first (AUTH06), then refreshes the list. */
function OtherSession({ session }: { session: SessionMetadata }) {
  const queryClient = useQueryClient();
  const revoke = useRevokeSession();
  const [confirming, setConfirming] = useState(false);

  const refresh = () => queryClient.invalidateQueries({ queryKey: OWN_SESSIONS_KEY });

  async function confirmRevoke() {
    setConfirming(false);
    await revoke.submit(session.id);
    await refresh();
  }

  async function retryRevoke() {
    await revoke.retry();
    await refresh();
  }

  return (
    <View style={styles.card} accessibilityLabel={deviceName(session)}>
      {session.revoked ? <Text style={[styles.badge, styles.badgeRevoked]}>Đã thu hồi</Text> : null}
      <Details session={session} />
      <CommandStatus command={{ ...revoke, retry: retryRevoke }} confirmedMessage={`Đã đăng xuất ${deviceName(session)}.`} />
      {session.revoked || revoke.state === "confirmed" ? null : confirming ? (
        <Notice
          tone="warning"
          message={`Đăng xuất thiết bị này? Phiên trên "${deviceName(session)}" sẽ bị đăng xuất ngay. Thiết bị đó phải đăng nhập lại.`}
          action={
            <View style={styles.actions}>
              <Button title="Đăng xuất thiết bị" onPress={() => void confirmRevoke()} />
              <Button variant="secondary" title="Quay lại" onPress={() => setConfirming(false)} />
            </View>
          }
        />
      ) : (
        <Button
          variant="dangerOutline"
          title="Đăng xuất"
          busy={revoke.state === "sending"}
          onPress={() => setConfirming(true)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  list: { gap: spacing.md, paddingBottom: spacing.lg },
  // A paper card per device (v2 `DeviceSheet`, Figma 166:3035), so each keeps its own actions and outcome.
  card: {
    gap: spacing.xs,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    boxShadow: shadows.paper,
  },
  actions: { gap: spacing.sm },
  note: { ...typography.body, color: colors.text },
  // A pill with words, not colour alone (v2 "Thiết bị này", Figma 166:3044).
  badge: { ...typography.badge, alignSelf: "flex-start", paddingHorizontal: spacing.sm, paddingVertical: spacing.xs / 2, borderRadius: radius.full, overflow: "hidden" },
  // success on successSurface: 5.79:1; textMuted on surface: 5.44:1.
  badgeCurrent: { color: colors.success, backgroundColor: colors.successSurface },
  badgeRevoked: { color: colors.textMuted, backgroundColor: colors.surface },
  device: { ...typography.bodyStrong, color: colors.text },
  muted: { ...typography.caption, color: colors.textMuted },
});
